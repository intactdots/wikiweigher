const SPECIAL = { simple: 'Simple English', 'be-tarask': 'Беларуская (тарашкевіца)', gsw: 'Alemannisch' };

function safe(locale, code) {
  try {
    return new Intl.DisplayNames([locale], { type: 'language' }).of(code) || code;
  } catch {
    return code;
  }
}

function capital(name, locale) {
  const first = String.fromCodePoint(name.codePointAt(0));
  try {
    return first.toLocaleUpperCase(locale) + name.slice(first.length);
  } catch {
    return name;
  }
}

export function nativeName(code) {
  return SPECIAL[code] || capital(safe(code, code), code);
}

export function localName(code, locale, given) {
  if (code === 'be-tarask') return `${localName('be', locale)} (Taraškievica)`;
  if (given) return capital(given, locale);
  if (code === 'simple') return SPECIAL.simple;
  const name = safe(locale, code);
  return name === code ? nativeName(code) : capital(name, locale);
}
