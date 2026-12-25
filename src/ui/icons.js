const svg = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true">${p}</svg>`;

export const ICONS = {
  logo: '<svg viewBox="0 0 100 100" width="18" height="18" aria-hidden="true"><defs><linearGradient id="cx-lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a4fd6"/><stop offset="1" stop-color="#2f86e8"/></linearGradient></defs><rect width="100" height="100" rx="22" fill="url(#cx-lg)"/><circle cx="41" cy="57" r="35" fill="none" stroke="#fff" stroke-width="4"/><polyline points="25.4,43.35 33.2,70.65 41,52.45 48.8,70.65 56.6,43.35" fill="none" stroke="#fff" stroke-width="8" stroke-linejoin="miter" stroke-linecap="butt"/><rect x="20.9" y="41.35" width="9" height="4" rx="1.2" fill="#fff"/><rect x="52.1" y="41.35" width="9" height="4" rx="1.2" fill="#fff"/><circle cx="77" cy="16.5" r="2.4" fill="#fff"/><circle cx="72.2" cy="24.75" r="2.4" fill="#fff"/><circle cx="81.8" cy="24.75" r="2.4" fill="#fff"/></svg>',
  check: svg('<path d="M5 12.500l4.500 4.500L19 7.500"/>'),
  minus: svg('<path d="M5 12h14"/>'),
  x: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  external: svg('<path d="M14 5h5v5M19 5l-8 8M19 13v6H5V5h6"/>'),
  chevronUp: svg('<path d="M6 15l6-6 6 6"/>'),
  translate: svg('<path d="M4 5h7M8 4v1c0 4-2 7-5 9M5 9c0 3 3 5 6 6M13 20l4-9 4 9M14.5 17h5"/>'),
  bookmark: svg('<path d="M6 3h12v18l-6-4-6 4V3z"/>'),
  info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v.01"/>'),
  warn: svg('<path d="M12 4.5 2.5 20h19L12 4.5z"/><path d="M12 10v4M12 17.2v.01"/>')
};
