const E164_PATTERN = /^\+[1-9]\d{7,14}$/;

/**
 * Accepts common Indian input formats and returns E.164:
 * 9876543210 -> +919876543210, 919876543210 -> +919876543210.
 */
export function normalizePhoneNumber(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  if (trimmed.startsWith("+")) {
    return `+${trimmed.slice(1).replace(/\D/g, "")}`;
  }

  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  return digits.length > 0 ? `+${digits}` : "";
}

export function isValidE164(phoneNumber: string): boolean {
  return E164_PATTERN.test(phoneNumber);
}
