export function normalizeMac(mac) {
  return String(mac || '').replace(/[^0-9a-f]/gi, '').toUpperCase();
}

// HomeKit names must start and end with a letter or number and must not
// contain symbols such as "+". Hebrew letters are fine.
export function sanitizeName(name, fallback = 'App') {
  let n = String(name ?? '')
    .replace(/\+/g, ' Plus ')
    .replace(/[״"]/g, '')
    .replace(/[^\p{L}\p{N} '.,\-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  n = n.replace(/^[^\p{L}\p{N}]+/u, '').replace(/[^\p{L}\p{N}]+$/u, '');
  return n || fallback;
}

export function delay(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// true when the TV address can be used in a ws:// URL (IPv4, IPv6 or a host name)
export function validTvAddress(ip) {
  const host = String(ip ?? '').trim();
  if (!host || /[\s/\\?#@]/.test(host)) {
    return false;
  }
  try {
    const url = new URL(`ws://${host.includes(':') && !host.startsWith('[') ? `[${host}]` : host}:3000`);
    return Boolean(url.hostname);
  } catch {
    return false;
  }
}

// HomeKit allows at most 100 services on one accessory, and HAP-NodeJS adds
// one itself (Protocol Information), so the plugin may add up to 99
export const MAX_SERVICES = 99;
