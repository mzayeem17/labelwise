// Masks secrets and identifiers before any text leaves the user's account (e.g. to the AI).
// Order matters: specific patterns first, the generic long-number rule last.

const RULES: Array<[RegExp, string | ((m: string, ...g: string[]) => string)]> = [
  // IBAN: 2 letters, 2 digits, then 11–30 alphanumerics, optionally in groups of 4
  [/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,4})?\b/g, '[IBAN]'],
  // Indian PAN: ABCDE1234F
  [/\b[A-Z]{5}\d{4}[A-Z]\b/g, '[ID]'],
  // UPI IDs: name@bankhandle (a handle has no dot, unlike an email domain)
  [/[\w.-]{2,}@[a-z]{2,}(?![\w-]|\.[\w-])/gi, '[UPI]'],
  // OTPs: a 4–8 digit code shortly after a code word, in English or Hindi
  [/((?:otp|one[- ]time|passcode|password|code|pin|ओटीपी|कोड)[^\d\n]{0,25})\d{4,8}\b/giu, (_m, lead) => `${lead}[CODE]`],
  // Card, account, phone, Aadhaar, SSN and other long numbers: 9+ digits with spaces, dashes,
  // dots or brackets between them. Dates (8 digits) and amounts with commas survive.
  [/\+?\d[\d ().-]{7,}\d/g, (m) => (m.replace(/\D/g, '').length >= 9 ? '[NUMBER]' : m)],
  // Any 6-digit code left on its own (OTPs without a code word)
  [/\b\d{6}\b/g, '[CODE]'],
];

export function redact(text: string): string {
  return RULES.reduce((t, [re, to]) => t.replace(re, to as never), text);
}
