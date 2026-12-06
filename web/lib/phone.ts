/** Normalizes to E.164, defaulting to North America (+1). Returns null if it can't. */
export function normalizePhone(input: string): string | null {
  const trimmed = input.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+") && digits.length >= 8 && digits.length <= 15) return `+${digits}`;
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return null;
}

/** Seed/demo numbers: never actually texted. */
export function isFakePhone(phone: string): boolean {
  return phone.startsWith("+1555");
}
