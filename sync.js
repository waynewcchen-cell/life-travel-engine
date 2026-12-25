const PROBE_TIMEOUT_MS = 2000;

async function fetchWithTimeout(url, timeoutMs = PROBE_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      cache: 'no-store'
    });
    if (!response.ok) {
      return null;
    }
    return await response.json();
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function probeNas(nasUrl, userId = 'wayne') {
  const baseUrl = (nasUrl || 'http://100.67.210.65:8765').replace(/\/+$/, '');
  const checkedAt = new Date().toISOString();

  try {
    const [pingRes, latestRes, rulesRes, profileRes, packsRes] = await Promise.allSettled([
      fetchWithTimeout(`${baseUrl}/test/ping.json`, PROBE_TIMEOUT_MS),
      fetchWithTimeout(`${baseUrl}/status/latest.json`, PROBE_TIMEOUT_MS),
      fetchWithTimeout(`${baseUrl}/family-rules.json`, PROBE_TIMEOUT_MS),
      fetchWithTimeout(`${baseUrl}/profile-${encodeURIComponent(userId)}.json`, PROBE_TIMEOUT_MS),
      fetchWithTimeout(`${baseUrl}/packs/index.json`, PROBE_TIMEOUT_MS)
    ]);

    const pingOk = pingRes.status === 'fulfilled';
    const latest = latestRes.status === 'fulfilled' ? latestRes.value : null;
    const familyRules = rulesRes.status === 'fulfilled' ? rulesRes.value : null;
    const profile = profileRes.status === 'fulfilled' ? profileRes.value : null;
    const packsIndex = packsRes.status === 'fulfilled' ? packsRes.value : null;

    if (!pingOk && !latest && !familyRules && !profile && !packsIndex) {
      return {
        online: false,
        pingOk: false,
        latest: null,
        familyRules: null,
        profile: null,
        packsIndex: null,
        checkedAt
      };
    }

    return {
      online: true,
      pingOk,
      latest,
      familyRules,
      profile,
      packsIndex,
      checkedAt
    };
  } catch {
    return {
      online: false,
      pingOk: false,
      latest: null,
      familyRules: null,
      profile: null,
      packsIndex: null,
      checkedAt
    };
  }
}
