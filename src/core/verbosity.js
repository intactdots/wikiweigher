const FACTORS = {
  ab: 0.76, ace: 1.05, ady: 0.76, af: 0.97, alt: 0.83, am: 0.72, ami: 0.84, ar: 0.78, ast: 1.1, ay: 0.54, az: 0.86,
  azb: 0.76, ban: 0.93, bcl: 1.16, be: 0.93, bg: 1.02, bh: 1.01, bi: 1.39, bjn: 0.93, blk: 1.67, bm: 0.95, bn: 0.8,
  bo: 0.89, br: 1.06, bs: 0.89, bug: 0.95, ca: 1.04, ceb: 1.11, ch: 1.09, chr: 0.96, ckb: 0.97, co: 1.14, crh: 0.79,
  cs: 0.87, cy: 0.99, da: 0.95, dag: 1.29, de: 0.94, dga: 1.56, dv: 1.06, dz: 0.88, ee: 1.28, el: 1.1, eo: 0.89,
  es: 1.1, et: 0.8, eu: 0.79, fa: 1.09, ff: 0.78, fi: 0.72, fj: 1.14, fo: 0.91, fon: 1.43, fr: 1.13, frp: 1.18,
  fur: 1.13, fy: 1.11, ga: 1.15, gag: 0.81, gan: 0.86, gd: 1.15, gl: 1.04, gn: 0.82, gsw: 1.09, gu: 0.89, guc: 0.63,
  gv: 1.14, ha: 1.09, hak: 0.87, haw: 1.38, he: 0.72, hi: 1.19, hr: 0.86, hsb: 0.86, ht: 1.14, hu: 0.88, hy: 0.81,
  ia: 1.1, id: 0.94, ig: 1.2, ilo: 1.09, io: 0.88, is: 0.92, it: 1.04, ja: 1.31, jam: 1.63, jv: 1.07, ka: 0.79,
  kaa: 0.89, kab: 1.04, kbd: 0.81, kbp: 0.77, kg: 1.14, kk: 0.83, km: 1.17, kn: 0.61, knc: 0.74, ko: 0.67,
  koi: 0.76, ku: 0.97, ky: 0.9, la: 0.78, lad: 1.08, lb: 1.1, lg: 0.79, lij: 1.06, lld: 1.1, ln: 1.08, lo: 1.19,
  lt: 0.84, lv: 0.83, mad: 0.88, mag: 0.99, mai: 0.82, mg: 0.9, mi: 1.37, min: 0.96, mk: 1.01, ml: 0.47, mn: 0.88,
  mnw: 1.35, mos: 1.53, mr: 0.92, ms: 0.93, mt: 0.87, mwl: 1.12, my: 1.67, nah: 1.34, nan: 0.86, nb: 0.94,
  nds: 1.32, ne: 0.84, nl: 1.11, nn: 1, nr: 0.58, nso: 1.35, nv: 0.85, ny: 0.9, oc: 1.11, om: 0.81, os: 0.65,
  pa: 1.3, pam: 1.08, pap: 1.1, pcd: 1.16, pcm: 1.95, pl: 0.89, pnb: 1.44, ppl: 1.04, ps: 1.32, pt: 1.05, qu: 0.54,
  rki: 1.67, rm: 1.06, rn: 0.75, ro: 1.06, ru: 0.92, rup: 0.87, rw: 0.7, sa: 0.55, sah: 0.8, sc: 1.19, sco: 1.02,
  se: 0.81, sg: 1.33, sh: 0.88, shn: 1.7, si: 0.88, sk: 0.88, skr: 1.18, sl: 0.89, sm: 1.61, smn: 0.76, sn: 0.77,
  so: 0.94, sq: 1.07, sr: 0.88, ss: 0.97, st: 1.24, su: 1.02, sv: 0.9, sw: 0.79, ta: 0.69, te: 0.66, tet: 0.88,
  tg: 0.98, th: 1.04, ti: 0.8, tk: 0.83, tl: 1.07, tly: 0.9, tn: 1.29, to: 1.71, tpi: 1.09, tr: 0.77, ts: 1.34,
  tt: 0.83, tw: 1.24, ty: 1.57, tyv: 0.8, ug: 0.88, uk: 0.9, ur: 1.26, uz: 0.91, ve: 1.31, vec: 1.2, vep: 0.77,
  vi: 1.44, wa: 1.11, war: 1.08, wo: 1.05, wuu: 0.89, xh: 0.66, yi: 1.02, yo: 1.42, yue: 0.87, za: 0.85, zgh: 0.92,
  zh: 0.87, zu: 0.6
};

export function verbosity(lang) {
  return FACTORS[lang] || FACTORS[lang.split('-')[0]] || 1;
}

export function calibratedDepth(lang, words) {
  return words / verbosity(lang);
}
