/** The browser's language, used for decimal separators (falls back to English). */
export const locale: string =
  typeof navigator !== 'undefined' && typeof navigator.language === 'string' && navigator.language
    ? navigator.language
    : 'en'
