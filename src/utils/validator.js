function validateAndNormalizeUrl(inputUrl, currentHost = '') {
  if (typeof inputUrl !== 'string') return null;
  let formatted = inputUrl.trim();
  
  // Batasi panjang maksimal URL (2048 karakter standar browser)
  if (!formatted || formatted.length > 2048) return null;

  if (!/^https?:\/\//i.test(formatted)) {
    formatted = 'https://' + formatted;
  }

  try {
    const parsed = new URL(formatted);

    // Hanya izinkan HTTP dan HTTPS
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;

    // Hilangkan kurung siku jika hostname berupa IPv6
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');

    // Blokir localhost, domain lokal, & IPv6 loopback/privat
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host === '::1' ||
      host.startsWith('fe80:') ||
      host.startsWith('fc00:') ||
      host.startsWith('fd00:')
    ) {
      return null;
    }

    // Cegah self-redirect loop jika domain tujuan sama dengan domain shortener sendiri
    if (currentHost && host === currentHost.split(':')[0].toLowerCase()) {
      return null;
    }

    // Blokir rentang IPv4 privat & loopback
    const privateIpRegex = /^(127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0|172\.(1[6-9]|2[0-9]|3[0-1])\.)/;
    if (privateIpRegex.test(host)) return null;

    // Pastikan hostname memiliki minimal satu titik dan tidak diakhiri titik tunggal
    if (!host.includes('.') || host.endsWith('.')) return null;

    return parsed.href;
  } catch {
    return null;
  }
}

module.exports = { validateAndNormalizeUrl };
