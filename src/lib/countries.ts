import isoCountries from 'i18n-iso-countries';

const names = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });

export function isCountryCode(value: string) {
  return /^[A-Z]{2}$/.test(value) && isoCountries.isValid(value)
    && Object.hasOwn(isoCountries.getAlpha2Codes(), value);
}

export function countryName(code: string) {
  return names.of(code) ?? code;
}

export function mapCountryCode(id: string | number | undefined) {
  return id === undefined ? undefined : isoCountries.numericToAlpha2(String(id).padStart(3, '0'));
}
