export const ACCENTS = {
  blue: '#0078d4',
  indigo: '#635bff',
  violet: '#7c5cff',
  teal: '#12a594',
  green: '#1f9a3c',
  amber: '#e5920a',
  rose: '#e5484d'
};

export function accentHex(name) {
  return ACCENTS[name] || ACCENTS.blue;
}

export function accentInk(name) {
  const [r, g, b] = accentHex(name).match(/[0-9a-f]{2}/gi).map(h => {
    const v = parseInt(h, 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) >= 3.5 ? '#ffffff' : '#14161b';
}
