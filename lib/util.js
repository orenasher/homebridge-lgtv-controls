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
