/**
 * يصلح نصاً عربياً تالفاً عندما تُفسَّر بايتات UTF-8 كـ Latin-1 (Ù…Ø¯ÙŠØ± → مدير).
 * لا يغيّر النص إذا كان فيه أحرف عربية صحيحة أصلاً.
 */
export function fixUtf8Mojibake(input) {
  if (input == null || typeof input !== 'string') return input ?? '';
  const text = input.trim();
  if (!text) return input;

  if (/[\u0600-\u06FF]/.test(text)) return input;

  const looksMojibake =
    /[ØÙÃÂ]/.test(text) ||
    (/[\u00C0-\u00FF]/.test(text) && !/[\u0600-\u06FF]/.test(text));
  if (!looksMojibake) return input;

  try {
    const bytes = Uint8Array.from([...text].map((ch) => ch.charCodeAt(0) & 0xff));
    if (typeof TextDecoder !== 'undefined') {
      const decoded = new TextDecoder('utf-8').decode(bytes);
      if (/[\u0600-\u06FF]/.test(decoded)) return decoded;
    }
    // fallback للبيئات التي لا تدعم TextDecoder بشكل كامل
    const decoded = decodeURIComponent(escape(text));
    if (/[\u0600-\u06FF]/.test(decoded)) return decoded;
    return decoded;
  } catch {
    return input;
  }
}

/** حقول الملف الشخصي بعد تصحيح الترميز */
export function normalizeProfileFields(fields = {}) {
  const phone = fields.mobile ?? fields.phone ?? '';
  return {
    ...fields,
    name: fixUtf8Mojibake(fields.name || ''),
    mobile: String(phone || '').trim(),
    phone: String(phone || '').trim(),
  };
}
