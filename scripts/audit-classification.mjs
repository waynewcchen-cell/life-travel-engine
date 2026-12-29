#!/usr/bin/env node
/**
 * scripts/audit-classification.mjs
 * 全區間分類與配圖 SSOT 稽核腳本（可於本地與 GitHub Actions CI 執行，違規即回傳 exit code 1 阻斷部署）
 *
 * 檢查項目：
 * 1. 規則覆蓋率與 fallback 比例統計（含跨月展開之完整週期事件）
 * 2. 互斥類別誤判檢查（物流 / 接送機 / 航班 / 醫療 / 校園 CCA / 居家家教）
 * 3. 圖片資產存在性、sw.js STATIC_ASSETS 一致性、dynamic-media-cache 25 張上限與零 setInterval 檢查
 * 4. 輸出 docs/audit-report.json 與 docs/AUDIT_REPORT.md
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  classifyAndResolve,
  CLASSIFICATION_RULES,
  AIRPORT_TRANSFER_RE,
  COURIER_LOGISTICS_RE,
  HOME_VENUE_RE,
  TUTORING_RE,
  SAS_CCA_KEYWORD_RE,
  MEDICAL_DENTAL_RE
} from '../core/classification-rules.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function readJsonIfExists(relPath) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) return null;
  return JSON.parse(fs.readFileSync(full, 'utf8'));
}

function collectEvents() {
  const events = [];
  const snap = readJsonIfExists('data/trip-snapshot.json');
  if (snap && Array.isArray(snap.events)) {
    snap.events.forEach((e) => events.push({ ...e, _source: 'data/trip-snapshot.json' }));
  }
  const packsDir = path.join(ROOT, 'packs');
  if (fs.existsSync(packsDir)) {
    for (const f of fs.readdirSync(packsDir)) {
      if (!f.endsWith('.json') || f === 'index.json') continue;
      const arr = readJsonIfExists(`packs/${f}`);
      if (Array.isArray(arr)) {
        arr.forEach((e) => events.push({
          ...e,
          date: e.date || (e.startAt ? String(e.startAt).slice(0, 10) : ''),
          time: e.time || (e.startAt ? String(e.startAt).slice(11, 16) : ''),
          _source: `packs/${f}`
        }));
      }
    }
  }
  const calSnap = readJsonIfExists('data/audit-calendar-snapshot.json');
  if (calSnap && Array.isArray(calSnap.events)) {
    calSnap.events.forEach((e) => events.push({ ...e, _source: 'data/audit-calendar-snapshot.json' }));
  }
  return events;
}

function auditAssetsAndSw() {
  const violations = [];
  const swPath = path.join(ROOT, 'sw.js');
  const swSrc = fs.readFileSync(swPath, 'utf8');

  // 1. Check DYNAMIC_MEDIA_LIMIT === 25
  const limM = swSrc.match(/DYNAMIC_MEDIA_LIMIT\s*=\s*(\d+)/);
  if (!limM || Number(limM[1]) !== 25) {
    violations.push({ type: 'SW_CACHE_LIMIT', detail: `Expected DYNAMIC_MEDIA_LIMIT = 25, got ${limM ? limM[1] : 'missing'}` });
  }

  // 2. Check all STATIC_ASSETS exist on disk
  const assetMatches = [...swSrc.matchAll(/'(\.\/[^']+)'/g)].map((m) => m[1]);
  const missingAssets = [];
  for (const rel of assetMatches) {
    if (rel === './') continue;
    const cleanRel = rel.replace(/^\.\//, '').split('?')[0];
    if (!fs.existsSync(path.join(ROOT, cleanRel))) {
      missingAssets.push(rel);
      violations.push({ type: 'SW_MISSING_ASSET', detail: `sw.js STATIC_ASSETS references missing file: ${rel}` });
    }
  }

  // 3. Check all media keys in CLASSIFICATION_RULES exist in img/library/
  const ruleAssetsChecked = new Set();
  for (const r of CLASSIFICATION_RULES) {
    for (const key of (r.fallbackChain || [])) {
      ruleAssetsChecked.add(key);
      const p = path.join(ROOT, 'img', 'library', key);
      if (!fs.existsSync(p)) {
        violations.push({ type: 'RULE_MISSING_ASSET', detail: `Rule ${r.id} references missing library asset: img/library/${key}` });
      }
    }
  }

  // 4. Zero setInterval check across root & core JS
  const jsFiles = [
    ...fs.readdirSync(ROOT).filter((f) => f.endsWith('.js')).map((f) => path.join(ROOT, f)),
    ...fs.readdirSync(path.join(ROOT, 'core')).filter((f) => f.endsWith('.js')).map((f) => path.join(ROOT, 'core', f))
  ];
  for (const jf of jsFiles) {
    const content = fs.readFileSync(jf, 'utf8');
    if (/\bsetInterval\s*\(/.test(content)) {
      violations.push({ type: 'FORBIDDEN_SET_INTERVAL', detail: `setInterval() found in ${path.relative(ROOT, jf)}` });
    }
  }

  return {
    swStaticCount: assetMatches.length,
    missingAssets,
    ruleAssetsChecked: ruleAssetsChecked.size,
    violations
  };
}

function runAudit() {
  const events = collectEvents();
  const ruleCounts = {};
  const categoryCounts = {};
  const violations = [];
  let fallbackCount = 0;
  let needsReviewCount = 0;
  let untaggedCount = 0;

  for (const ev of events) {
    const res = classifyAndResolve(ev, { calType: ev.scope === 'private' ? 'personal' : 'family' });
    const ruleId = res.decisionTrace.matchedRuleId;
    ruleCounts[ruleId] = (ruleCounts[ruleId] || 0) + 1;
    categoryCounts[res.category] = (categoryCounts[res.category] || 0) + 1;
    if (res.isFallback) fallbackCount += 1;
    if (res.needsReview) needsReviewCount += 1;
    if (!ev.lteCategory && !ev.category) untaggedCount += 1;

    const text = `${ev.title || ev.summary || ''} ${ev.location || ''} ${ev.note || ev.description || ''}`;
    const titleLoc = `${ev.title || ev.summary || ''} ${ev.location || ''}`;

    // Invariant 1: Courier / Logistics MUST NEVER classify as flight
    if (COURIER_LOGISTICS_RE.test(text) && res.category === 'flight') {
      violations.push({ type: 'MUTEX_COURIER_FLIGHT', title: ev.title, date: ev.date, got: res.category, ruleId });
    }
    // Invariant 2: Airport Transfer MUST NEVER classify as flight
    if (AIRPORT_TRANSFER_RE.test(titleLoc) && res.category === 'flight') {
      violations.push({ type: 'MUTEX_TRANSFER_FLIGHT', title: ev.title, date: ev.date, got: res.category, ruleId });
    }
    // Invariant 3: @home or tutoring MUST NEVER receive SAS campus building image
    if ((HOME_VENUE_RE.test(text) || TUTORING_RE.test(text)) && res.mediaKey === 'school-sas-campus.webp') {
      violations.push({ type: 'MUTEX_HOME_CAMPUS', title: ev.title, date: ev.date, got: res.mediaKey, ruleId });
    }
    // Invariant 4: Weekday 15:00-17:30 Linus SAS CCA (non-@home, non-tutoring) MUST receive school-sas-campus.webp
    if (SAS_CCA_KEYWORD_RE.test(text) && /\b(?:linus|sas)\b/i.test(text) && !HOME_VENUE_RE.test(text) && !TUTORING_RE.test(text)) {
      if (res.mediaKey !== 'school-sas-campus.webp') {
        violations.push({ type: 'CCA_WRONG_IMAGE', title: ev.title, date: ev.date, got: res.mediaKey, expected: 'school-sas-campus.webp', ruleId });
      }
    }
    // Invariant 5: Medical/Dental MUST NOT classify as flight or ground_transfer
    if (MEDICAL_DENTAL_RE.test(titleLoc) && (res.category === 'flight' || res.category === 'ground_transfer')) {
      violations.push({ type: 'MUTEX_MEDICAL', title: ev.title, date: ev.date, got: res.category, ruleId });
    }
    // Invariant 6: Resolved asset file MUST exist on disk
    const assetDiskPath = path.join(ROOT, res.image.replace(/^\.\//, ''));
    if (!fs.existsSync(assetDiskPath)) {
      violations.push({ type: 'RESOLVED_ASSET_MISSING', title: ev.title, date: ev.date, image: res.image, ruleId });
    }
  }

  const assetAudit = auditAssetsAndSw();
  const allViolations = [...violations, ...assetAudit.violations];
  const total = events.length;
  const fallbackRate = total ? Number(((fallbackCount / total) * 100).toFixed(2)) : 0;

  const report = {
    generatedAt: new Date().toISOString(),
    totalEventsAudited: total,
    fallbackCount,
    fallbackRatePct: fallbackRate,
    needsReviewCount,
    untaggedCount,
    violationCount: allViolations.length,
    status: allViolations.length === 0 ? 'PASS' : 'FAIL',
    ruleCounts,
    categoryCounts,
    swStaticAssetCount: assetAudit.swStaticCount,
    ruleAssetsChecked: assetAudit.ruleAssetsChecked,
    violations: allViolations
  };

  fs.writeFileSync(path.join(ROOT, 'docs/audit-report.json'), JSON.stringify(report, null, 2), 'utf8');

  const md = [
    '# Life Travel Engine — 全區間分類與配圖稽核報告',
    '',
    `- **稽核時間**：${report.generatedAt}`,
    `- **稽核狀態**：${report.status === 'PASS' ? '✅ PASS（零違規）' : `❌ FAIL（${report.violationCount} 筆違規）`}`,
    `- **全區間事件總數**：${report.totalEventsAudited} 筆`,
    `- **Fallback 筆數／比例**：${report.fallbackCount} 筆（${report.fallbackRatePct}%）`,
    `- **SW 預快取資源檢核**：${report.swStaticAssetCount} 項（缺檔：${assetAudit.missingAssets.length}）`,
    `- **SSOT 規則圖庫資產檢核**：${report.ruleAssetsChecked} 項`,
    '',
    '## 規則命中分布（decisionTrace）',
    '| Rule ID | 命中筆數 |',
    '| :--- | ---: |',
    ...Object.entries(ruleCounts).sort((a, b) => b[1] - a[1]).map(([k, v]) => `| \`${k}\` | ${v} |`),
    '',
    '## 違規明細',
    allViolations.length === 0
      ? '無違規（0 筆）。'
      : allViolations.map((v, i) => `${i + 1}. **[${v.type}]** ${JSON.stringify(v)}`).join('\n')
  ].join('\n');

  fs.writeFileSync(path.join(ROOT, 'docs/AUDIT_REPORT.md'), md, 'utf8');

  console.log(JSON.stringify({ status: report.status, total, fallbackRatePct: fallbackRate, violationCount: allViolations.length }, null, 2));
  if (allViolations.length > 0) {
    process.exit(1);
  }
}

runAudit();
