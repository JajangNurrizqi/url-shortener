const MAX_URL_LENGTH = 2048;
const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);
const PRIVATE_IPV4_REGEX = /^(127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0|172\.(1[6-9]|2[0-9]|3[0-1])\.)/;
const BLOCKED_IPV6_PREFIXES = ['fe80:', 'fc00:', 'fd00:'];

function isBlockedHost(host, currentHost = '') {
  if (!host || !host.includes('.') || host.endsWith('.')) return true;
  if (host === 'localhost' || host.endsWith('.local') || host === '::1') return true;
  if (BLOCKED_IPV6_PREFIXES.some((prefix) => host.startsWith(prefix))) return true;
  if (PRIVATE_IPV4_REGEX.test(host)) return true;

  if (currentHost) {
    const normalizedCurrent = currentHost.split(':')[0].toLowerCase();
    if (host === normalizedCurrent) return true;
  }

  return false;
}

function validateAndNormalizeUrl(inputUrl, currentHost = '') {
  if (typeof inputUrl !== 'string') return null;

  let formatted = inputUrl.trim();
  if (!formatted || formatted.length > MAX_URL_LENGTH) return null;

  if (!/^https?:\/\//i.test(formatted)) {
    formatted = `https://${formatted}`;
  }

  try {
    const parsed = new URL(formatted);
    if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) return null;

    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (isBlockedHost(host, currentHost)) return null;

    return parsed.href;
  } catch {
    return null;
  }
}

module.exports = { validateAndNormalizeUrl };
