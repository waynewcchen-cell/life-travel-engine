/**
 * core/fx-widget.js
 * 多幣別即時雙向速算（已移入工具箱 → 旅費與分攤頂部）
 */

export const FX_RATES_TO_TWD = {
  TWD: { flag: '🇹🇼', name: '台幣', rate: 1 },
  JPY: { flag: '🇯🇵', name: '日圓', rate: 0.215 },
  USD: { flag: '🇺🇸', name: '美金', rate: 32.5 },
  SGD: { flag: '🇸🇬', name: '新幣', rate: 24.1 },
  EUR: { flag: '🇪🇺', name: '歐元', rate: 34.8 },
  KRW: { flag: '🇰🇷', name: '韓元', rate: 0.0235 },
  MYR: { flag: '🇲🇾', name: '馬幣', rate: 7.25 },
  HKD: { flag: '🇭🇰', name: '港幣', rate: 4.18 },
  AUD: { flag: '🇦🇺', name: '澳幣', rate: 20.6 },
  GBP: { flag: '🇬🇧', name: '英鎊', rate: 41.2 }
};

const FX_STORE_KEY = 'life_fx_currencies_v1';
const FX_BASE_KEY = 'life_fx_base_twd_v1';

function loadFxList() {
  try {
    const saved = JSON.parse(localStorage.getItem(FX_STORE_KEY) || 'null');
    if (Array.isArray(saved) && saved.length) return saved;
  } catch (_) {}
  return ['TWD', 'JPY', 'USD', 'SGD'];
}

function getSavedBaseTwd() {
  const n = parseFloat(localStorage.getItem(FX_BASE_KEY) || '1000');
  return Number.isFinite(n) && n >= 0 ? n : 1000;
}

export function mountFxWidget(containerEl) {
  if (!containerEl) return;
  let fxList = loadFxList();

  const render = () => {
    const baseTwd = getSavedBaseTwd();
    const extraCodes = Object.keys(FX_RATES_TO_TWD).filter((c) => !fxList.includes(c));
    containerEl.innerHTML = `
      <div class="fx-multi-list">
        ${fxList.map((code) => {
          const info = FX_RATES_TO_TWD[code] || { flag: '💱', rate: 1 };
          const val = baseTwd / info.rate;
          const formatted = ['JPY', 'KRW', 'TWD'].includes(code) ? Math.round(val) : Number(val.toFixed(2));
          const canDel = !['TWD', 'JPY', 'USD', 'SGD'].includes(code);
          return `
            <div class="fx-multi-row" data-fx-code="${code}">
              <span class="fx-code">${info.flag} ${code}</span>
              <input class="fx-val-input" type="text" inputmode="decimal" autocomplete="off" data-fx-input="${code}" value="${formatted}" aria-label="${code} 金額" />
              ${canDel ? `<button type="button" class="fx-del-btn" data-fx-del="${code}" title="移除">✕</button>` : '<span></span>'}
            </div>`;
        }).join('')}
      </div>
      ${extraCodes.length ? `
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;align-items:center">
          <span class="muted" style="font-size:11.5px;font-weight:700">＋ 加入幣別：</span>
          ${extraCodes.map((c) => `<button type="button" class="sr-btn fx-add-pill" data-fx-add="${c}">${FX_RATES_TO_TWD[c].flag} ${c}</button>`).join('')}
        </div>
      ` : ''}
    `;

    containerEl.querySelectorAll('[data-fx-input]').forEach((inp) => {
      inp.addEventListener('focus', () => {
        inp.dataset.prevVal = inp.value;
        inp.value = '';
      });
      inp.addEventListener('blur', () => {
        if (!inp.value.trim() && inp.dataset.prevVal !== undefined) inp.value = inp.dataset.prevVal;
      });
      inp.addEventListener('input', () => {
        const code = inp.dataset.fxInput;
        const cleaned = inp.value.replace(/[^0-9.]/g, '');
        const raw = parseFloat(cleaned);
        if (!Number.isFinite(raw)) return;
        const twd = raw * (FX_RATES_TO_TWD[code]?.rate || 1);
        try { localStorage.setItem(FX_BASE_KEY, String(twd)); } catch (_) {}
        containerEl.querySelectorAll('[data-fx-input]').forEach((other) => {
          if (other === inp) return;
          const oCode = other.dataset.fxInput;
          const v = twd / (FX_RATES_TO_TWD[oCode]?.rate || 1);
          other.value = ['JPY', 'KRW', 'TWD'].includes(oCode) ? Math.round(v) : Number(v.toFixed(2));
        });
      });
    });

    containerEl.querySelectorAll('[data-fx-del]').forEach((b) => {
      b.addEventListener('click', () => {
        fxList = fxList.filter((x) => x !== b.dataset.fxDel);
        try { localStorage.setItem(FX_STORE_KEY, JSON.stringify(fxList)); } catch (_) {}
        render();
      });
    });
    containerEl.querySelectorAll('[data-fx-add]').forEach((b) => {
      b.addEventListener('click', () => {
        const code = b.dataset.fxAdd;
        if (code && !fxList.includes(code)) {
          fxList.push(code);
          try { localStorage.setItem(FX_STORE_KEY, JSON.stringify(fxList)); } catch (_) {}
          render();
        }
      });
    });
  };

  render();
}
