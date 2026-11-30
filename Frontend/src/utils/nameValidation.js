export const FULL_NAME_MAX_LENGTH = 100;
export const FULL_NAME_REGEX = /^\p{L}+(?: \p{L}+)*$/u;

export const normalizeFullName = (value) =>
  String(value || '')
    .trim()
    .normalize('NFC')
    .replace(/ {2,}/g, ' ');

export const validateFullName = (value) => {
  const normalized = normalizeFullName(value);
  if (!normalized) {
    return 'Vui lòng nhập họ và tên.';
  }
  if (normalized.length > FULL_NAME_MAX_LENGTH) {
    return `Họ và tên không được vượt quá ${FULL_NAME_MAX_LENGTH} ký tự.`;
  }
  if (!FULL_NAME_REGEX.test(normalized)) {
    return 'Họ tên không được chứa số hoặc ký tự đặc biệt.';
  }
  return '';
};
