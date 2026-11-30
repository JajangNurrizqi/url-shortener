function validateAndNormalizeUrl(inputUrl) {
  if (typeof inputUrl !== 'string') return null;
  let formatted = inputUrl.trim();
  
  // Batasi panjang maksimal URL (2048 karakter standar browser)
  if (!formatted || formatted.length > 2048) return null;

  if (!/^https?:\/\//i.test(formatted)) {
    formatted = 'https://' + formatted;
  }

  try {
    const parsed = new URL(formatted);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;

    const host = parsed.hostname.toLowerCase();

    // Blokir localhost & domain lokal
    if (host === 'localhost' || host.endsWith('.local') || host === '::1') return null;

    // Blokir rentang IPv4 privat & loopback (127.x, 10.x, 172.16-31.x, 192.168.x, 169.254.x, 0.0.0.0)
    const privateIpRegex = /^(127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0|172\.(1[6-9]|2[0-9]|3[0-1])\.)/;
    if (privateIpRegex.test(host)) return null;

    // Pastikan hostname memiliki minimal satu titik (contoh: google.com)
    if (!host.includes('.')) return null;

    return parsed.href;
  } catch {
    return null;
  }
}

module.exports = { validateAndNormalizeUrl };
