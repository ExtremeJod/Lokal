/**
 * Sanitizes plain user-supplied text input (names, notes, accommodation strings)
 * by removing control characters, trimming whitespace, and capping length.
 * React already escapes text nodes in JSX, and we never use dangerouslySetInnerHTML.
 */
export function sanitizeUserText(input: string, maxLength = 80): string {
  return input
    .replace(/[\r\n\t]+/g, ' ')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

/**
 * Validates that an image URL or external link uses only safe protocols
 * (same-origin relative path, https:, or http:).
 */
export function isSafeUrl(url: string | undefined): boolean {
  if (!url) return false;
  if (url.startsWith('/') && !url.startsWith('//')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function safeId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
