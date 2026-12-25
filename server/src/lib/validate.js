export const isPlainString = (value) => typeof value === 'string';
export const isNonEmptyString = (value) => typeof value === 'string' && value.trim().length > 0;
export const isEmail = (value) => typeof value === 'string'
  && value.length <= 254
  && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
export const isPositiveInt = (value) => Number.isInteger(value) && value > 0;
export const cleanText = (value) => value.replace(/\s+/g, ' ').trim();
