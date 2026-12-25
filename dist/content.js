(() => {
  var HOSTS = { no: "nb", als: "gsw", "bat-smg": "sgs", "fiu-vro": "vro", "roa-rup": "rup", "zh-classical": "lzh", "zh-min-nan": "nan", "zh-yue": "yue" };
  function hostOf(lang) {
    return (Object.keys(HOSTS).find((h) => HOSTS[h] === lang) || lang) + ".wikipedia.org";
  }
  function currentLang(loc) {
    const label = (loc.hostname || "").split(".")[0];
    if (!label || label === "www" || label === "wikipedia") return null;
    return HOSTS[label] || label;
  }
  function currentTitle(loc, doc) {
    const canon = doc.querySelector('link[rel="canonical"]')?.getAttribute("href");
    let path = loc.pathname;
    try {
      if (canon) path = new URL(canon, loc.origin).pathname;
    } catch {
    }
    const m = path.match(/^\/(?:wiki|zh(?:-[a-z]+)?)\/(.+)$/);
    if (!m) return null;
    return decodeURIComponent(m[1]).replace(/_/g, " ");
  }
  function isMainPage(loc, doc) {
    const logo = doc.querySelector(".mw-logo-link, a.mw-logo, #p-logo a");
    const href = logo?.getAttribute("href");
    if (!href) return false;
    try {
      return decodeURIComponent(new URL(href, loc.origin).pathname) === decodeURIComponent(loc.pathname);
    } catch {
      return false;
    }
  }
  function getContext(loc, doc) {
    const lang = currentLang(loc);
    if (!lang) return null;
    if (!doc.body || !doc.body.classList.contains("ns-0")) return null;
    if (isMainPage(loc, doc)) return null;
    const title = currentTitle(loc, doc);
    if (!title) return null;
    return { lang, title };
  }

  var RUNS_KEY = "wikiweigherRuns";
  var MAX_RUNS = 20;
  var MAX_REQUESTS = 90;
  var run = null;
  function begin(meta, now = Date.now()) {
    run = { id: now + "-" + Math.random().toString(36).slice(2, 7), t: now, ...meta, steps: [], requests: [] };
    return run;
  }
  function step(name) {
    if (run && run.steps.length < 40) run.steps.push([name, Date.now() - run.t]);
  }
  function kindOf(u) {
    if (u.hostname.endsWith("wikidata.org")) return "badges";
    const p = u.searchParams;
    if (p.get("action") === "parse") return "text";
    return p.get("prop") === "info" ? "size" : p.get("prop") || "other";
  }
  function request(url) {
    if (!run) return () => {
    };
    let u;
    try {
      u = new URL(url);
    } catch {
      return () => {
      };
    }
    const entry = { kind: kindOf(u), wiki: u.hostname.split(".")[0], at: Date.now() - run.t, ms: null, tries: [] };
    if (run.requests.length < MAX_REQUESTS) run.requests.push(entry);
    const { t: t2 } = run;
    return (outcome) => {
      entry.tries.push(outcome);
      entry.ms = Date.now() - t2 - entry.at;
    };
  }
  async function save(fields, store3) {
    if (!run || !store3) return;
    Object.assign(run, fields);
    const mine = run;
    try {
      const old = (await store3.get(RUNS_KEY))?.[RUNS_KEY];
      const rest = (Array.isArray(old) ? old : []).filter((r) => r && r.id !== mine.id);
      await store3.set({ [RUNS_KEY]: [...rest, mine].slice(-MAX_RUNS) });
    } catch {
    }
  }

  var NODE = typeof window === "undefined";
  var VERSION = NODE ? process.env.npm_package_version || "1.0.0" : globalThis.chrome?.runtime?.getManifest?.().version || "1.0.0";
  var UA = `Wikiweigher/${VERSION} (https://github.com/intactdots/wikiweigher; Wikipedia language ranker)`;
  var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function fetchJson(url, tries = 4, timeoutMs = 15e3) {
    const done = request(url);
    for (let t2 = 0; t2 < tries; t2++) {
      try {
        const ctrl = new AbortController();
        const to = setTimeout(() => ctrl.abort(), timeoutMs);
        const opts = { signal: ctrl.signal, credentials: "omit" };
        if (NODE) opts.headers = { "User-Agent": UA };
        const res = await fetch(url, opts);
        clearTimeout(to);
        if (res.status === 429) {
          done("429");
          await sleep(1e3 * Math.min(15, Number(res.headers.get("retry-after")) || t2 + 1));
          continue;
        }
        if (!res.ok) throw new Error("http " + res.status);
        const body = await res.json();
        if (body && body.error) throw new Error("api " + (body.error.code || "error"));
        done("ok");
        return body;
      } catch (e) {
        done(e?.name === "AbortError" ? "timeout" : /^(http|api) /.test(e?.message) ? e.message : "network");
        if (t2 === tries - 1) return null;
        await sleep(500 * (t2 + 1));
      }
    }
    return null;
  }
  async function pool(items, n, fn) {
    const out = [];
    let i = 0;
    const workers = Array.from({ length: Math.max(1, Math.min(n, items.length)) }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await fn(items[idx], idx);
      }
    });
    await Promise.all(workers);
    return out;
  }

  function langlinksUrl(lang, title, uiLang) {
    return `https://${hostOf(lang)}/w/api.php?action=query&prop=langlinks&llprop=url|langname|autonym&llinlanguagecode=${uiLang}&meta=languageinfo&liprop=name|autonym&licode=${lang}&uselang=${uiLang}&lllimit=500&redirects=1&converttitles=1&format=json&maxlag=5&origin=*&titles=${encodeURIComponent(title)}`;
  }
  async function getLanguages(lang, title, deps = {}) {
    const fetchJson2 = deps.fetchJson || fetchJson;
    const j = await fetchJson2(langlinksUrl(lang, title, deps.uiLang || "en"));
    if (!j) return null;
    const pages = j?.query?.pages || {};
    const page = Object.values(pages)[0];
    const own = j?.query?.languageinfo?.[lang];
    const out = [{ lang, title: page?.title || title, site: hostOf(lang), name: own?.name, own: own?.autonym }];
    for (const ll of page?.langlinks || []) {
      let site = hostOf(ll.lang);
      if (ll.url) {
        try {
          const host = new URL(ll.url).host;
          if (host.endsWith(".wikipedia.org")) site = host;
        } catch {
        }
      }
      out.push({ lang: ll.lang, title: ll["*"], site, name: ll.langname, own: ll.autonym });
    }
    return out;
  }

  var DROP = "ol.references, .reflist, .references, .refbegin, .infobox, table, .navbox, .sidebar, .thumb, figure, figcaption, .hatnote, .mw-editsection, sup.reference, style, .noprint, .metadata, .mw-empty-elt, .gallery, .quotebox";
  function paragraphs(root, drop) {
    const clone2 = root.cloneNode(true);
    clone2.querySelectorAll(drop).forEach((n) => n.remove());
    const out = [];
    clone2.querySelectorAll("p").forEach((p) => {
      const t2 = p.textContent.replace(/\s+/g, " ").trim();
      if (t2) out.push(t2);
    });
    return out.join(" ");
  }
  function extractProse(doc) {
    const root = doc.querySelector(".mw-parser-output") || doc.body;
    if (!root) return "";
    return paragraphs(root, DROP) || paragraphs(root, DROP.replace(" table,", ""));
  }
  function countRefs(doc) {
    const root = doc.querySelector(".mw-parser-output") || doc.body || doc;
    let n = root.querySelectorAll("ol.references > li").length;
    if (!n) n = root.querySelectorAll(".reflist li").length;
    if (!n) n = root.querySelectorAll(".references li").length;
    return n;
  }
  function structure(doc) {
    const root = doc.querySelector(".mw-parser-output") || doc.body || doc;
    return {
      sections: root.querySelectorAll("h2, h3").length,
      images: root.querySelectorAll("img").length,
      tables: root.querySelectorAll("table").length
    };
  }

  var CJK_FACTOR = 0.5;
  var UNSPACED_FACTOR = 0.2;
  var CJK = new RegExp("[\\u3400-\\u4DBF\\u4E00-\\u9FFF\\uF900-\\uFAFF\\u3040-\\u30FF]", "g");
  var TIBETAN = new RegExp("[\\u0F00\\u0F20-\\u0F33\\u0F40-\\u0FBC]+", "g");
  var TIBETAN_MARKS = new RegExp("[\\u0F00-\\u0FFF]+", "g");
  var UNSPACED = new RegExp("[\\u0E00-\\u0EFF\\u1000-\\u109F\\u1780-\\u17FF]", "g");
  var ETHIOPIC_MARKS = new RegExp("[\\u1361-\\u1368]+", "g");
  function countWords(text) {
    if (!text) return 0;
    const cjk = (text.match(CJK) || []).length;
    const syllables = (text.match(TIBETAN) || []).length;
    const unspaced = (text.match(UNSPACED) || []).length;
    const spaced = text.replace(CJK, " ").replace(TIBETAN_MARKS, " ").replace(UNSPACED, " ").replace(ETHIOPIC_MARKS, " ");
    return (spaced.match(/\S+/g) || []).length + Math.round((cjk + syllables) * CJK_FACTOR + unspaced * UNSPACED_FACTOR);
  }

  function parseHtmlUrl(site, title) {
    return `https://${site}/w/api.php?action=parse&prop=text&redirects=1&format=json&maxlag=5&origin=*&page=${encodeURIComponent(title)}`;
  }
  function infoUrl(site, title) {
    return `https://${site}/w/api.php?action=query&prop=info&redirects=1&format=json&maxlag=5&origin=*&titles=${encodeURIComponent(title)}`;
  }
  function defaultParse(html) {
    return new DOMParser().parseFromString(html, "text/html");
  }
  async function getQuickSize(site, title, deps = {}) {
    const fetchJson2 = deps.fetchJson || fetchJson;
    const j = await fetchJson2(infoUrl(site, title), 2);
    const page = Object.values(j?.query?.pages || {})[0];
    return page?.length || 0;
  }
  async function getExact(site, title, deps = {}) {
    const fetchJson2 = deps.fetchJson || fetchJson;
    const parse = deps.parse || defaultParse;
    const j = await fetchJson2(parseHtmlUrl(site, title), 4, 25e3);
    const html = j?.parse?.text?.["*"];
    if (!html) return null;
    const doc = parse(html);
    const s = structure(doc);
    return { words: countWords(extractProse(doc)), refs: countRefs(doc), sections: s.sections, images: s.images, tables: s.tables };
  }

  function norm(vals) {
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    return (v2) => hi === lo ? 0.5 : (v2 - lo) / (hi - lo);
  }
  var QUALITY = { featured: 0.05, good: 0.025 };
  function score(langs, opts = {}) {
    const weight = opts.weight ?? 0.5;
    const margin = opts.margin ?? 0.1;
    const current = opts.currentLang;
    const D = (l) => l.depth ?? l.words;
    const S = (l) => (l.sections || 0) + 0.5 * (l.images || 0);
    const nd = norm(langs.map(D));
    const nr = norm(langs.map((l) => l.refs));
    const ns = norm(langs.map(S));
    const ranked = langs.map((l) => {
      const base = weight * nd(D(l)) + (1 - weight) * nr(l.refs);
      const structureBonus = 0.05 * ns(S(l));
      return { ...l, score: (base + structureBonus) * (1 + (QUALITY[l.badge] || 0)) };
    }).sort((a, b) => b.score - a.score);
    const best = ranked[0];
    const bestSourced = [...ranked].sort((a, b) => b.refs - a.refs)[0];
    const cur = ranked.find((l) => l.lang === current);
    let type = "stay";
    let gain = 0;
    let drivers = { depth: 0, refs: 0, quality: 0 };
    if (cur && best.lang !== current) {
      const depthGain = (D(best) - D(cur)) / Math.max(D(cur), 1);
      const refsGain = (best.refs - cur.refs) / Math.max(cur.refs, 1);
      const qualGain = (QUALITY[best.badge] || 0) - (QUALITY[cur.badge] || 0);
      gain = weight * depthGain + (1 - weight) * refsGain + qualGain;
      drivers = { depth: weight * depthGain, refs: (1 - weight) * refsGain, quality: qualGain };
      if (gain >= margin) type = "switch";
    }
    return {
      ranked,
      best,
      bestSourced,
      verdict: { type, target: best.lang, deltaPct: Math.round(gain * 100), drivers }
    };
  }

  var FACTORS = {
    ab: 0.76,
    ace: 1.05,
    ady: 0.76,
    af: 0.97,
    alt: 0.83,
    am: 0.72,
    ami: 0.84,
    ar: 0.78,
    ast: 1.1,
    ay: 0.54,
    az: 0.86,
    azb: 0.76,
    ban: 0.93,
    bcl: 1.16,
    be: 0.93,
    bg: 1.02,
    bh: 1.01,
    bi: 1.39,
    bjn: 0.93,
    blk: 1.67,
    bm: 0.95,
    bn: 0.8,
    bo: 0.89,
    br: 1.06,
    bs: 0.89,
    bug: 0.95,
    ca: 1.04,
    ceb: 1.11,
    ch: 1.09,
    chr: 0.96,
    ckb: 0.97,
    co: 1.14,
    crh: 0.79,
    cs: 0.87,
    cy: 0.99,
    da: 0.95,
    dag: 1.29,
    de: 0.94,
    dga: 1.56,
    dv: 1.06,
    dz: 0.88,
    ee: 1.28,
    el: 1.1,
    eo: 0.89,
    es: 1.1,
    et: 0.8,
    eu: 0.79,
    fa: 1.09,
    ff: 0.78,
    fi: 0.72,
    fj: 1.14,
    fo: 0.91,
    fon: 1.43,
    fr: 1.13,
    frp: 1.18,
    fur: 1.13,
    fy: 1.11,
    ga: 1.15,
    gag: 0.81,
    gan: 0.86,
    gd: 1.15,
    gl: 1.04,
    gn: 0.82,
    gsw: 1.09,
    gu: 0.89,
    guc: 0.63,
    gv: 1.14,
    ha: 1.09,
    hak: 0.87,
    haw: 1.38,
    he: 0.72,
    hi: 1.19,
    hr: 0.86,
    hsb: 0.86,
    ht: 1.14,
    hu: 0.88,
    hy: 0.81,
    ia: 1.1,
    id: 0.94,
    ig: 1.2,
    ilo: 1.09,
    io: 0.88,
    is: 0.92,
    it: 1.04,
    ja: 1.31,
    jam: 1.63,
    jv: 1.07,
    ka: 0.79,
    kaa: 0.89,
    kab: 1.04,
    kbd: 0.81,
    kbp: 0.77,
    kg: 1.14,
    kk: 0.83,
    km: 1.17,
    kn: 0.61,
    knc: 0.74,
    ko: 0.67,
    koi: 0.76,
    ku: 0.97,
    ky: 0.9,
    la: 0.78,
    lad: 1.08,
    lb: 1.1,
    lg: 0.79,
    lij: 1.06,
    lld: 1.1,
    ln: 1.08,
    lo: 1.19,
    lt: 0.84,
    lv: 0.83,
    mad: 0.88,
    mag: 0.99,
    mai: 0.82,
    mg: 0.9,
    mi: 1.37,
    min: 0.96,
    mk: 1.01,
    ml: 0.47,
    mn: 0.88,
    mnw: 1.35,
    mos: 1.53,
    mr: 0.92,
    ms: 0.93,
    mt: 0.87,
    mwl: 1.12,
    my: 1.67,
    nah: 1.34,
    nan: 0.86,
    nb: 0.94,
    nds: 1.32,
    ne: 0.84,
    nl: 1.11,
    nn: 1,
    nr: 0.58,
    nso: 1.35,
    nv: 0.85,
    ny: 0.9,
    oc: 1.11,
    om: 0.81,
    os: 0.65,
    pa: 1.3,
    pam: 1.08,
    pap: 1.1,
    pcd: 1.16,
    pcm: 1.95,
    pl: 0.89,
    pnb: 1.44,
    ppl: 1.04,
    ps: 1.32,
    pt: 1.05,
    qu: 0.54,
    rki: 1.67,
    rm: 1.06,
    rn: 0.75,
    ro: 1.06,
    ru: 0.92,
    rup: 0.87,
    rw: 0.7,
    sa: 0.55,
    sah: 0.8,
    sc: 1.19,
    sco: 1.02,
    se: 0.81,
    sg: 1.33,
    sh: 0.88,
    shn: 1.7,
    si: 0.88,
    sk: 0.88,
    skr: 1.18,
    sl: 0.89,
    sm: 1.61,
    smn: 0.76,
    sn: 0.77,
    so: 0.94,
    sq: 1.07,
    sr: 0.88,
    ss: 0.97,
    st: 1.24,
    su: 1.02,
    sv: 0.9,
    sw: 0.79,
    ta: 0.69,
    te: 0.66,
    tet: 0.88,
    tg: 0.98,
    th: 1.04,
    ti: 0.8,
    tk: 0.83,
    tl: 1.07,
    tly: 0.9,
    tn: 1.29,
    to: 1.71,
    tpi: 1.09,
    tr: 0.77,
    ts: 1.34,
    tt: 0.83,
    tw: 1.24,
    ty: 1.57,
    tyv: 0.8,
    ug: 0.88,
    uk: 0.9,
    ur: 1.26,
    uz: 0.91,
    ve: 1.31,
    vec: 1.2,
    vep: 0.77,
    vi: 1.44,
    wa: 1.11,
    war: 1.08,
    wo: 1.05,
    wuu: 0.89,
    xh: 0.66,
    yi: 1.02,
    yo: 1.42,
    yue: 0.87,
    za: 0.85,
    zgh: 0.92,
    zh: 0.87,
    zu: 0.6
  };
  function verbosity(lang) {
    return FACTORS[lang] || FACTORS[lang.split("-")[0]] || 1;
  }
  function calibratedDepth(lang, words) {
    return words / verbosity(lang);
  }

  function buildModel(state) {
    const cap2 = Math.max(1, state.settings.analyze || 12);
    const analyzed = [];
    const estimated = [];
    for (const l of state.langs) {
      const ex = state.exact[l.lang];
      if (ex) analyzed.push({ lang: l.lang, words: Math.round(calibratedDepth(l.lang, ex.words)), refs: ex.refs, depth: calibratedDepth(l.lang, ex.words), sections: ex.sections, images: ex.images, badge: l.badge });
      else estimated.push({ lang: l.lang, size: state.sizes[l.lang] || 0 });
    }
    let ranked = [];
    let best = null;
    let bestSourced = null;
    let verdict = { type: "stay", target: state.current, deltaPct: 0 };
    if (analyzed.length >= 1) {
      const s = score(analyzed, { weight: state.settings.weight, currentLang: state.current });
      best = s.best;
      bestSourced = s.bestSourced;
      verdict = s.verdict;
      ranked = s.ranked.map((r) => ({ ...r, estimated: false }));
    } else if (estimated.length >= 1) {
      const s = score(estimated.map((e) => ({ lang: e.lang, words: e.size, refs: 0 })), { weight: 1, currentLang: state.current });
      best = s.best;
      verdict = s.verdict;
      ranked = s.ranked.map((r) => ({ lang: r.lang, words: null, refs: null, size: r.words, score: r.score, estimated: true }));
    }
    ranked = ranked.slice(0, cap2);
    return {
      state: state.state,
      error: state.error || null,
      current: state.current,
      ranked,
      best,
      bestSourced,
      verdict,
      settings: state.settings,
      minimized: state.minimized,
      total: state.total,
      shown: (state.langs || []).length,
      uiLang: state.uiLang,
      names: Object.fromEntries(state.langs.map((l) => [l.lang, l]))
    };
  }

  var ACCENTS = {
    blue: "#0078d4",
    indigo: "#635bff",
    violet: "#7c5cff",
    teal: "#12a594",
    green: "#1f9a3c",
    amber: "#e5920a",
    rose: "#e5484d"
  };
  function accentHex(name) {
    return ACCENTS[name] || ACCENTS.blue;
  }
  function accentInk(name) {
    const [r, g, b] = accentHex(name).match(/[0-9a-f]{2}/gi).map((h) => {
      const v2 = parseInt(h, 16) / 255;
      return v2 <= 0.04045 ? v2 / 12.92 : ((v2 + 0.055) / 1.055) ** 2.4;
    });
    return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) >= 3.5 ? "#ffffff" : "#14161b";
  }

  var CARD_LANGS = ["en", "de", "fr", "es", "it", "pt", "nl", "sv", "ru", "uk", "pl", "tr", "id", "vi", "ja", "zh", "ko", "ar", "fa", "hi"];
  var SCHEMA = {
    weight: { type: "number", def: 0.5, min: 0, max: 1 },
    analyze: { type: "enum", def: 12, values: [6, 12, 24] },
    theme: { type: "enum", def: "auto", values: ["auto", "light", "dark"] },
    accent: { type: "enum", def: "blue", values: Object.keys(ACCENTS) },
    cardLang: { type: "enum", def: "auto", values: ["auto", ...CARD_LANGS] },
    enabled: { type: "boolean", def: true },
    languagesIRead: { type: "codes", def: [], max: 20 }
  };
  var CODE = /^[a-z]{2,3}$/;
  function clone(v2) {
    if (Array.isArray(v2)) return v2.slice();
    if (v2 && typeof v2 === "object") return { ...v2 };
    return v2;
  }
  function codes(value, max) {
    if (!Array.isArray(value)) return null;
    const out = [];
    for (const raw of value) {
      if (typeof raw !== "string") continue;
      const code = raw.trim().toLowerCase().split("-")[0].replace(/^no$/, "nb");
      if (CODE.test(code) && !out.includes(code)) out.push(code);
    }
    return out.slice(0, max);
  }
  function point(value) {
    if (!value || typeof value !== "object") return null;
    const top = Number(value.top);
    const left = Number(value.left);
    if (!Number.isFinite(top) || !Number.isFinite(left)) return null;
    const out = { top: Math.max(0, top), left: Math.max(0, left) };
    if (Number(value.w) > 0) out.w = Number(value.w);
    return out;
  }
  function coerce(def, value) {
    const fallback = clone(def.def);
    switch (def.type) {
      case "number":
        if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
        return Math.min(def.max, Math.max(def.min, value));
      case "enum":
        return def.values.includes(value) ? value : fallback;
      case "boolean":
        return typeof value === "boolean" ? value : fallback;
      case "codes": {
        const list2 = codes(value, def.max);
        return list2 === null ? fallback : list2;
      }
      case "point":
        return point(value);
      default:
        return fallback;
    }
  }
  function validatorFor(table) {
    const defaults = Object.fromEntries(Object.entries(table).map(([k, d]) => [k, clone(d.def)]));
    return {
      DEFAULTS: defaults,
      validate(key2, value) {
        return table[key2] ? coerce(table[key2], value) : void 0;
      },
      validateAll(obj) {
        const src = obj && typeof obj === "object" ? obj : {};
        const out = {};
        for (const key2 of Object.keys(table)) out[key2] = coerce(table[key2], src[key2]);
        return out;
      }
    };
  }
  var settingsValidator = validatorFor(SCHEMA);
  var DEFAULTS = settingsValidator.DEFAULTS;
  var validate = settingsValidator.validate;
  var validateAll = settingsValidator.validateAll;

  async function getSettings(store3) {
    let raw = null;
    try {
      raw = (await store3.get("settings"))?.settings;
    } catch {
      raw = null;
    }
    return validateAll(raw);
  }

  var LAYOUT_KEY = "wikiweigherLayout";
  var LAYOUT_SCHEMA = {
    position: { type: "point", def: null },
    startMinimized: { type: "boolean", def: false }
  };
  var v = validatorFor(LAYOUT_SCHEMA);
  var LAYOUT_DEFAULTS = v.DEFAULTS;
  function placeIn(pos, page, card) {
    const onRight = pos.w && pos.left + card.width / 2 > pos.w / 2;
    const left = onRight ? pos.left + page.width - pos.w : pos.left;
    const fit = (value, room, size) => Math.max(8, Math.min(value, room - size - 8));
    return { top: fit(pos.top, page.height, card.height), left: fit(left, page.width, card.width) };
  }
  async function getLayout(store3) {
    let raw = null;
    try {
      raw = (await store3.get(LAYOUT_KEY))?.[LAYOUT_KEY];
    } catch {
      raw = null;
    }
    return v.validateAll(raw);
  }
  async function setLayout(patch, store3) {
    const next = v.validateAll({ ...await getLayout(store3), ...patch || {} });
    try {
      await store3.set({ [LAYOUT_KEY]: next });
    } catch {
      return next;
    }
    return next;
  }

  var layout = validatorFor(LAYOUT_SCHEMA);
  var VERSION2 = 1;
  var VERSION_KEY = "wikiweigherSchema";
  function stepToV1(legacySettings) {
    const src = legacySettings && typeof legacySettings === "object" ? legacySettings : {};
    return {
      settings: validateAll(src),
      layout: layout.validateAll({ position: src.position, startMinimized: src.startMinimized })
    };
  }
  async function migrate(store3) {
    let current = 0;
    let legacy = null;
    try {
      const obj = await store3.get([VERSION_KEY, "settings"]);
      current = Number(obj?.[VERSION_KEY]) || 0;
      legacy = obj?.settings || null;
    } catch {
      return { from: 0, to: 0, ran: false };
    }
    if (current >= VERSION2) return { from: current, to: current, ran: false };
    const next = stepToV1(legacy);
    try {
      await store3.set({ settings: next.settings, [LAYOUT_KEY]: next.layout, [VERSION_KEY]: VERSION2 });
    } catch {
      return { from: current, to: current, ran: false };
    }
    return { from: current, to: VERSION2, ran: true };
  }

  var PREFIX = "wwc:";
  var MAX_BYTES = 2 * 1024 * 1024;
  async function evictIfFull(store3) {
    if (!store3 || typeof store3.getBytesInUse !== "function" || typeof store3.remove !== "function") return 0;
    let bytes = 0;
    try {
      bytes = await store3.getBytesInUse(null);
    } catch {
      return 0;
    }
    if (!(bytes >= MAX_BYTES)) return 0;
    try {
      const all = await store3.get(null);
      const keys = Object.keys(all || {}).filter((k) => k.startsWith(PREFIX));
      if (keys.length) await store3.remove(keys);
      return keys.length;
    } catch {
      return 0;
    }
  }
  async function getCached(key2, store3) {
    const full = PREFIX + key2;
    let entry = null;
    try {
      entry = (await store3.get(full))?.[full];
    } catch {
      return null;
    }
    if (!entry) return null;
    if (entry.expires && entry.expires < Date.now()) {
      store3.remove?.(full);
      return null;
    }
    return entry.data;
  }
  async function setCached(key2, data, ttlMs, store3) {
    await evictIfFull(store3);
    try {
      await store3.set({ [PREFIX + key2]: { data, expires: Date.now() + ttlMs } });
    } catch {
      return false;
    }
    return true;
  }

  var STYLES = `
.cx-card, .cx-pill {
  font-family: Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; letter-spacing: -0.05px; box-sizing: border-box;
  --cx-acc: #0078d4;
  --cv:#ffffff; --s1:#f5f6f8; --s2:#eceef1; --ink:#14161b; --imut:#2b3038; --mut:#666c76; --sub:#6b717b;
  --line:#e3e5ea; --line2:#cfd2d9; --ok:#1f9a3c; --warn:#b3781c;
  --acc2: color-mix(in srgb, var(--cx-acc), #000000 6%);
  --acc-soft: color-mix(in srgb, var(--cx-acc) 12%, transparent);
  --acc-line: color-mix(in srgb, var(--cx-acc) 38%, transparent);
  --shadow: 0 10px 34px rgba(15,18,26,.16), 0 2px 8px rgba(15,18,26,.08);
}
@media (prefers-color-scheme: dark) {
  .cx-card:not([data-theme="light"]), .cx-pill:not([data-theme="light"]) {
    --cv:#0f1011; --s1:#141516; --s2:#18191a; --ink:#f7f8f8; --imut:#d0d6e0; --mut:#8a8f98; --sub:#7f848d;
    --line:#23252a; --line2:#34343a; --ok:#27a644; --warn:#e5a33d;
    --acc2: color-mix(in srgb, var(--cx-acc), #ffffff 45%);
    --shadow: 0 16px 44px rgba(0,0,0,.55), 0 2px 10px rgba(0,0,0,.45);
  }
}
.cx-card[data-theme="dark"], .cx-pill[data-theme="dark"] {
  --cv:#0f1011; --s1:#141516; --s2:#18191a; --ink:#f7f8f8; --imut:#d0d6e0; --mut:#8a8f98; --sub:#7f848d;
  --line:#23252a; --line2:#34343a; --ok:#27a644; --warn:#e5a33d;
  --acc2: color-mix(in srgb, var(--cx-acc), #ffffff 45%);
  --shadow: 0 16px 44px rgba(0,0,0,.55), 0 2px 10px rgba(0,0,0,.45);
}
.cx-card * { box-sizing: border-box; }
.cx-card { width: 306px; background:var(--cv); color:var(--ink); border:1px solid var(--line); border-radius:14px; overflow:hidden; box-shadow:var(--shadow); font-size:13px; }
.cx-head { display:flex; align-items:center; gap:8px; padding:11px 13px; background:var(--s1); border-bottom:1px solid var(--line); cursor:grab; user-select:none; touch-action:none; }
.cx-head:active { cursor:grabbing; }
.cx-head-title { display:inline-flex; align-items:center; gap:7px; font-weight:600; font-size:13px; letter-spacing:-0.2px; }
.cx-head-title svg, .cx-pill-logo svg { display:block; border-radius:5px; }
.cx-spacer { flex:1; }
.cx-icon-btn { display:inline-flex; align-items:center; justify-content:center; width:24px; height:24px; padding:0; border:none; background:none; color:var(--sub); cursor:pointer; border-radius:6px; }
.cx-icon-btn:hover { background:var(--s2); color:var(--ink); }
.cx-best { padding:14px 15px; border-bottom:1px solid var(--line); }
.cx-best-label { font-size:11.5px; color:var(--acc2); font-weight:600; }
.cx-best-main { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:10px; align-items:center; margin-top:2px; min-height:32px; }
.cx-best-title { line-height:1.25; overflow-wrap:anywhere; }
.cx-best-name { font-size:17px; font-weight:650; letter-spacing:-0.3px; color:var(--ink); }
.cx-best-own { font-size:12px; color:var(--sub); margin-inline-start:7px; }
.cx-best-title .cx-badge { margin-inline-start:6px; }
.cx-open { display:inline-flex; align-items:center; gap:5px; border:none; background:var(--cx-acc); color:var(--cx-ink,#fff); cursor:pointer; font-size:12.5px; font-weight:600; padding:7px 12px; border-radius:8px; font-family:inherit; }
.cx-open:hover { filter:brightness(1.08); }
.cx-now { display:inline-flex; align-items:center; gap:5px; font-size:12px; color:var(--mut); }
.cx-now svg { width:14px; height:14px; color:var(--acc2); }
.cx-open svg { width:13px; height:13px; }
.cx-best-reason { font-size:11.5px; color:var(--mut); margin-top:2px; line-height:1.45; }
.cx-translate { display:inline-flex; align-items:center; gap:6px; margin-top:11px; padding:6px 11px; border:1px solid var(--line2); background:var(--cv); color:var(--acc2); border-radius:8px; cursor:pointer; font-size:11.5px; font-weight:500; font-family:inherit; }
.cx-translate:hover { background:var(--s1); }
.cx-translate svg { width:13px; height:13px; }
.cx-sourced { display:flex; align-items:center; gap:7px; margin-top:12px; padding:9px 11px; border-radius:9px; background:var(--acc-soft); flex-wrap:wrap; }
.cx-sourced-icon { display:inline-flex; color:var(--cx-acc); }
.cx-sourced-icon svg { width:13px; height:13px; }
.cx-sourced-label { font-size:11.5px; color:var(--mut); font-weight:600; }
.cx-sourced-link { display:inline-flex; align-items:center; gap:4px; border:none; background:none; color:var(--acc2); font-size:12px; padding:0; font-family:inherit; font-weight:650; text-align:start; }
button.cx-sourced-link { cursor:pointer; }
.cx-sourced-link svg { width:12px; height:12px; }
.cx-loading { padding:16px 15px; color:var(--mut); font-size:12px; border-bottom:1px solid var(--line); display:flex; align-items:center; gap:9px; }
.cx-loading::before { content:""; width:13px; height:13px; border-radius:50%; border:2px solid var(--line2); border-top-color:var(--cx-acc); animation:cxspin .7s linear infinite; flex:none; }
@keyframes cxspin { to { transform:rotate(360deg); } }
.cx-colhead, .cx-row { display:grid; grid-column:1/-1; grid-template-columns:minmax(84px,1fr) minmax(40px,auto) minmax(34px,auto) minmax(34px,auto); grid-template-columns:subgrid; align-items:center; min-height:32px; }
.cx-colhead { position:sticky; top:0; z-index:1; background:var(--cv); padding:4px 6px 0; font-size:11.5px; color:var(--sub); font-weight:600; white-space:nowrap; }
.cx-colhead span:nth-child(n+3) { text-align:end; }
.cx-rows { padding:0 8px 8px; display:grid; grid-template-columns:minmax(84px,1fr) minmax(40px,auto) minmax(34px,auto) minmax(34px,auto); column-gap:7px; align-content:start; max-height:232px; overflow-y:auto; overflow-x:hidden; scrollbar-width:thin; scrollbar-color:var(--line2) transparent; }
.cx-rows::-webkit-scrollbar { width:8px; }
.cx-rows::-webkit-scrollbar-track { background:transparent; }
.cx-rows::-webkit-scrollbar-thumb { background:var(--line2); border-radius:10px; border:2px solid transparent; background-clip:padding-box; }
.cx-rows::-webkit-scrollbar-thumb:hover { background:var(--mut); background-clip:padding-box; }
.cx-row { border:none; background:none; padding:3px 6px; margin:0; border-radius:8px; cursor:pointer; text-align:start; color:inherit; font:inherit; }
.cx-row:hover { background:var(--s1); }
.cx-row-name { min-width:0; font-size:12px; line-height:14px; color:var(--imut); overflow-wrap:break-word; }
.cx-keep { white-space:nowrap; }
.cx-you { display:inline-block; margin-inline-start:6px; padding:0 5px; border-radius:4px; background:color-mix(in srgb, var(--cx-acc) 18%, transparent); color:var(--acc2); font-size:10.5px; font-weight:600; line-height:14px; white-space:nowrap; }
.cx-badge { font-size:11px; line-height:0; margin-inline-start:4px; }
.cx-badge-featured { color:#eab308; }
.cx-badge-good { color:var(--sub); }
.cx-bar { height:4px; min-width:40px; background:color-mix(in srgb, var(--cx-acc) 26%, transparent); }
.cx-bar-fill { display:block; height:4px; background:var(--cx-acc); }
.cx-row.cx-current { background:var(--acc-soft); }
.cx-num { font-size:11px; text-align:end; color:var(--mut); font-variant-numeric:tabular-nums; }
.cx-row:hover .cx-row-name { color:var(--cx-acc); }
.cx-card :focus-visible, .cx-pill:focus-visible { outline:2px solid var(--cx-acc); outline-offset:2px; border-radius:7px; }
@media (prefers-reduced-motion: reduce) {
  .cx-loading::before { animation:none; opacity:.55; }
  .cx-card, .cx-pill, .cx-row, .cx-open, .cx-translate, .cx-error-btn { transition:none !important; }
}
@media (forced-colors: active) {
  .cx-card, .cx-pill { border:1px solid CanvasText; }
  .cx-bar-fill { background:Highlight; }
}
.cx-error { padding:14px 15px 13px; border-bottom:1px solid var(--line); }
.cx-error-head { display:flex; align-items:center; gap:8px; color:var(--warn); font-size:12px; font-weight:600; }
.cx-error-msg { margin:7px 0 11px; color:var(--imut); font-size:12px; line-height:1.5; }
.cx-error-acts { display:flex; gap:8px; }
.cx-error-btn { border:1px solid var(--line2); background:var(--s2); color:var(--imut); cursor:pointer; font-size:11.5px; font-weight:600; padding:6px 12px; font-family:inherit; border-radius:7px; }
.cx-error-btn:hover { background:var(--s1); border-color:var(--cx-acc); }
.cx-error-btn.cx-error-pri { background:var(--cx-acc); border-color:var(--cx-acc); color:#fff; }
.cx-error-btn.cx-error-pri:hover { filter:brightness(1.1); }
.cx-rate { display:grid; grid-template-columns:auto 1fr auto; align-items:start; gap:5px 7px; margin:2px 10px 8px; padding:8px 10px; border-radius:9px; background:var(--acc-soft); font-size:11.5px; }
.cx-rate-star { color:var(--cx-acc); font-size:12px; }
.cx-rate-text { color:var(--imut); }
.cx-rate-acts { grid-column:2 / -1; display:flex; gap:10px; margin-inline-start:-4px; }
.cx-rate-text b, .cx-rate-text small { display:block; font-weight:500; }
.cx-rate-text small { font-size:11px; font-weight:400; color:var(--mut); }
.cx-rate-btn { border:none; background:none; color:var(--acc2); cursor:pointer; font-size:11.5px; font-weight:600; padding:2px 4px; font-family:inherit; border-radius:5px; }
.cx-rate-btn:hover { background:var(--s2); }
.cx-rate-btn.cx-rate-pri { color:var(--cx-acc); }
.cx-rate-x { width:20px; height:20px; }
.cx-foot { display:flex; align-items:center; gap:6px; padding:9px 14px; border-top:1px solid var(--line); background:var(--s1); }
.cx-foot-note { font-size:10px; color:var(--sub); }
.cx-pill { display:inline-flex; align-items:center; gap:8px; background:var(--s1); border:1px solid var(--line); border-radius:20px; padding:8px 14px; cursor:grab; color:var(--ink); box-shadow:var(--shadow); font-size:12px; font-weight:500; user-select:none; touch-action:none; }
.cx-pill:active { cursor:grabbing; }
.cx-pill > span:last-child svg { display:block; color:var(--acc2); width:15px; height:15px; }
`;

  var svg = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="16" height="16" aria-hidden="true">${p}</svg>`;
  var ICONS = {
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

  var SPECIAL = { simple: "Simple English", "be-tarask": "\u0411\u0435\u043B\u0430\u0440\u0443\u0441\u043A\u0430\u044F (\u0442\u0430\u0440\u0430\u0448\u043A\u0435\u0432\u0456\u0446\u0430)", gsw: "Alemannisch" };
  function safe(locale, code) {
    try {
      return new Intl.DisplayNames([locale], { type: "language" }).of(code) || code;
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
  function nativeName(code) {
    return SPECIAL[code] || capital(safe(code, code), code);
  }
  function localName(code, locale, given) {
    if (code === "be-tarask") return `${localName("be", locale)} (Tara\u0161kievica)`;
    if (given) return capital(given, locale);
    if (code === "simple") return SPECIAL.simple;
    const name = safe(locale, code);
    return name === code ? nativeName(code) : capital(name, locale);
  }

  var STR = {
    en: { bestBoth: "Best overall and best sourced", nearBest: "About as good as the best", behindBest: "Only slightly behind {best}", alreadyOpen: "Already open", overall: "Overall", colWords: "Words", colRefs: "Refs", bestOverall: "Best overall", open: "Open", translate: "Read it translated", ranking: "Ranking languages\u2026", finding: "Finding other languages\u2026", language: "language", metric: "adjusted prose words + references", sharpening: "estimated - sharpening\u2026", here: "here", best: "Best", words: "words", refsWord: "refs", bestSourcedLabel: "Best sourced", featured: "Featured article", good: "Good article", minimize: "Minimize", close: "Close", settings: "Settings", openApp: "Open Wikiweigher", current: "current", langsOf: "in {total} languages", enjoying: "Enjoying Wikiweigher?", rateWhy: "A quick review helps other readers find it.", rateIt: "Rate it", later: "Later", noThanks: "No thanks", errorTitle: "Something went wrong", errNetwork: "Could not reach Wikipedia. Check your connection and try again.", errTimeout: "Wikipedia took too long to answer. It may be busy right now.", errUnknown: "Wikiweigher hit an unexpected problem.", retry: "Try again", reportBug: "Report", errOffline: "You appear to be offline. Reconnect and try again." },
    de: { bestBoth: "Insgesamt am besten und am besten belegt", nearBest: "Fast so gut wie die beste", behindBest: "Nur knapp hinter {best}", alreadyOpen: "Schon offen", overall: "Gesamt", colWords: "W\xF6rter", colRefs: "Belege", enjoying: "Gef\xE4llt dir Wikiweigher?", rateWhy: "Eine kurze Bewertung hilft anderen, die Erweiterung zu finden.", rateIt: "Bewerten", later: "Sp\xE4ter", noThanks: "Nein danke", bestOverall: "Insgesamt am besten", open: "\xD6ffnen", translate: "\xDCbersetzt lesen", ranking: "Sprachen werden sortiert\u2026", finding: "Andere Sprachen werden gesucht\u2026", language: "Sprache", metric: "angepasste Flie\xDFtext-W\xF6rter + Belege", sharpening: "gesch\xE4tzt - wird verfeinert\u2026", here: "hier", best: "Beste", words: "W\xF6rter", refsWord: "Belege", bestSourcedLabel: "Am besten belegt", featured: "Exzellenter Artikel", good: "Lesenswerter Artikel", minimize: "Minimieren", close: "Schlie\xDFen", settings: "Einstellungen", openApp: "Wikiweigher \xF6ffnen", current: "aktuell", langsOf: "in {total} Sprachen", errorTitle: "Etwas ist schiefgelaufen", errNetwork: "Wikipedia ist nicht erreichbar. Pr\xFCfe deine Verbindung und versuche es erneut.", errTimeout: "Wikipedia hat zu lange gebraucht. Der Server ist vielleicht gerade ausgelastet.", errUnknown: "Wikiweigher hat ein unerwartetes Problem.", retry: "Erneut versuchen", reportBug: "Melden", errOffline: "Du scheinst offline zu sein. Stelle die Verbindung wieder her und versuche es erneut." },
    fr: { bestBoth: "Le meilleur, y compris pour les sources", nearBest: "Presque aussi bon que le meilleur", behindBest: "De peu derri\xE8re : {best}", alreadyOpen: "D\xE9j\xE0 ouvert", overall: "Total", colWords: "Mots", colRefs: "R\xE9f.", enjoying: "Wikiweigher vous pla\xEEt ?", rateWhy: "Un court avis aide d\u2019autres lecteurs \xE0 le d\xE9couvrir.", rateIt: "Noter", later: "Plus tard", noThanks: "Non merci", bestOverall: "Globalement le meilleur", open: "Ouvrir", translate: "Lire traduit", ranking: "Classement des langues\u2026", finding: "Recherche d\u2019autres langues\u2026", language: "langue", metric: "mots de texte ajust\xE9s + r\xE9f\xE9rences", sharpening: "estim\xE9 - affinage\u2026", here: "ici", best: "Meilleur", words: "mots", refsWord: "r\xE9f.", bestSourcedLabel: "Mieux sourc\xE9", featured: "Article de qualit\xE9", good: "Bon article", minimize: "R\xE9duire", close: "Fermer", settings: "Param\xE8tres", openApp: "Ouvrir Wikiweigher", current: "actuel", langsOf: "en {total} langues", errorTitle: "Une erreur est survenue", errNetwork: "Wikip\xE9dia est injoignable. V\xE9rifiez votre connexion et r\xE9essayez.", errTimeout: "Wikip\xE9dia a mis trop de temps \xE0 r\xE9pondre. Le serveur est peut-\xEAtre occup\xE9.", errUnknown: "Wikiweigher a rencontr\xE9 un probl\xE8me inattendu.", retry: "R\xE9essayer", reportBug: "Signaler", errOffline: "Vous semblez hors ligne. Reconnectez-vous et r\xE9essayez." },
    es: { bestBoth: "Mejor en general y en fuentes", nearBest: "Casi tan bueno como el mejor", behindBest: "Apenas por detr\xE1s de: {best}", alreadyOpen: "Ya abierto", overall: "Total", colWords: "Palabras", colRefs: "Ref.", enjoying: "\xBFTe gusta Wikiweigher?", rateWhy: "Una breve rese\xF1a ayuda a otros lectores a encontrarlo.", rateIt: "Valorar", later: "M\xE1s tarde", noThanks: "No, gracias", bestOverall: "Mejor en general", open: "Abrir", translate: "Leer traducido", ranking: "Ordenando idiomas\u2026", finding: "Buscando otros idiomas\u2026", language: "idioma", metric: "palabras de texto ajustadas + referencias", sharpening: "estimado - afinando\u2026", here: "aqu\xED", best: "Mejor", words: "palabras", refsWord: "ref.", bestSourcedLabel: "Mejor referenciado", featured: "Art\xEDculo destacado", good: "Art\xEDculo bueno", minimize: "Minimizar", close: "Cerrar", settings: "Ajustes", openApp: "Abrir Wikiweigher", current: "actual", langsOf: "en {total} idiomas", errorTitle: "Algo sali\xF3 mal", errNetwork: "No se pudo conectar con Wikipedia. Revisa tu conexi\xF3n e int\xE9ntalo de nuevo.", errTimeout: "Wikipedia tard\xF3 demasiado en responder. Puede estar saturada.", errUnknown: "Wikiweigher encontr\xF3 un problema inesperado.", retry: "Reintentar", reportBug: "Informar", errOffline: "Parece que no tienes conexi\xF3n. Recon\xE9ctate e int\xE9ntalo de nuevo." },
    it: { bestBoth: "Migliore in assoluto e per fonti", nearBest: "Quasi al livello del migliore", behindBest: "Di poco dietro: {best}", alreadyOpen: "Gi\xE0 aperto", overall: "Totale", colWords: "Parole", colRefs: "Rif.", enjoying: "Ti piace Wikiweigher?", rateWhy: "Una breve recensione aiuta altri lettori a trovarlo.", rateIt: "Valuta", later: "Pi\xF9 tardi", noThanks: "No, grazie", bestOverall: "Migliore in assoluto", open: "Apri", translate: "Leggi tradotto", ranking: "Ordinamento lingue\u2026", finding: "Ricerca altre lingue\u2026", language: "lingua", metric: "parole di testo adattate + riferimenti", sharpening: "stimato - affinamento\u2026", here: "qui", best: "Migliore", words: "parole", refsWord: "rif.", bestSourcedLabel: "Meglio documentato", featured: "Voce in vetrina", good: "Voce di qualit\xE0", minimize: "Riduci", close: "Chiudi", settings: "Impostazioni", openApp: "Apri Wikiweigher", current: "attuale", langsOf: "in {total} lingue", errorTitle: "Qualcosa \xE8 andato storto", errNetwork: "Impossibile raggiungere Wikipedia. Controlla la connessione e riprova.", errTimeout: "Wikipedia ha impiegato troppo tempo a rispondere. Potrebbe essere sovraccarica.", errUnknown: "Wikiweigher ha riscontrato un problema imprevisto.", retry: "Riprova", reportBug: "Segnala", errOffline: "Sembra che tu sia offline. Riconnettiti e riprova." },
    pt: { bestBoth: "Melhor no geral e em fontes", nearBest: "Quase t\xE3o bom quanto o melhor", behindBest: "Pouco atr\xE1s de: {best}", alreadyOpen: "J\xE1 aberto", overall: "Total", colWords: "Palavras", colRefs: "Ref.", enjoying: "Est\xE1 gostando do Wikiweigher?", rateWhy: "Uma avalia\xE7\xE3o r\xE1pida ajuda outros leitores a encontr\xE1-lo.", rateIt: "Avaliar", later: "Mais tarde", noThanks: "N\xE3o, obrigado", bestOverall: "Melhor no geral", open: "Abrir", translate: "Ler traduzido", ranking: "Classificando idiomas\u2026", finding: "Procurando outros idiomas\u2026", language: "idioma", metric: "palavras de texto ajustadas + refer\xEAncias", sharpening: "estimado - refinando\u2026", here: "aqui", best: "Melhor", words: "palavras", refsWord: "ref.", bestSourcedLabel: "Melhor referenciado", featured: "Artigo destacado", good: "Artigo bom", minimize: "Minimizar", close: "Fechar", settings: "Configura\xE7\xF5es", openApp: "Abrir Wikiweigher", current: "atual", langsOf: "em {total} idiomas", errorTitle: "Algo deu errado", errNetwork: "N\xE3o foi poss\xEDvel acessar a Wikip\xE9dia. Verifique sua conex\xE3o e tente de novo.", errTimeout: "A Wikip\xE9dia demorou demais para responder. Pode estar sobrecarregada.", errUnknown: "O Wikiweigher encontrou um problema inesperado.", retry: "Tentar de novo", reportBug: "Relatar", errOffline: "Voc\xEA parece estar sem conex\xE3o. Reconecte e tente de novo." },
    nl: { bestBoth: "Algeheel de beste, ook qua bronnen", nearBest: "Bijna net zo goed als de beste", behindBest: "Net achter {best}", alreadyOpen: "Al geopend", overall: "Totaal", colWords: "Woorden", colRefs: "Bronnen", enjoying: "Bevalt Wikiweigher?", rateWhy: "Een korte recensie helpt andere lezers het te vinden.", rateIt: "Beoordelen", later: "Later", noThanks: "Nee, bedankt", bestOverall: "Algeheel de beste", open: "Openen", translate: "Vertaald lezen", ranking: "Talen rangschikken\u2026", finding: "Andere talen zoeken\u2026", language: "taal", metric: "gecorrigeerde tekstwoorden + bronnen", sharpening: "geschat - verfijnen\u2026", here: "hier", best: "Beste", words: "woorden", refsWord: "bronnen", bestSourcedLabel: "Best onderbouwd", featured: "Etalage-artikel", good: "Goed artikel", minimize: "Minimaliseren", close: "Sluiten", settings: "Instellingen", openApp: "Wikiweigher openen", current: "huidig", langsOf: "in {total} talen", errorTitle: "Er ging iets mis", errNetwork: "Wikipedia is niet bereikbaar. Controleer je verbinding en probeer het opnieuw.", errTimeout: "Wikipedia deed er te lang over. De server is misschien druk.", errUnknown: "Wikiweigher liep tegen een onverwacht probleem aan.", retry: "Opnieuw proberen", reportBug: "Melden", errOffline: "Je lijkt offline te zijn. Maak opnieuw verbinding en probeer het nog eens." },
    sv: { bestBoth: "B\xE4st totalt och b\xE4st p\xE5 k\xE4llor", nearBest: "N\xE4stan lika bra som den b\xE4sta", behindBest: "Bara lite efter {best}", alreadyOpen: "Redan \xF6ppen", overall: "Totalt", colWords: "Ord", colRefs: "K\xE4llor", enjoying: "Gillar du Wikiweigher?", rateWhy: "Ett kort omd\xF6me hj\xE4lper andra l\xE4sare att hitta det.", rateIt: "Betygs\xE4tt", later: "Senare", noThanks: "Nej tack", bestOverall: "B\xE4st totalt", open: "\xD6ppna", translate: "L\xE4s \xF6versatt", ranking: "Rangordnar spr\xE5k\u2026", finding: "S\xF6ker andra spr\xE5k\u2026", language: "spr\xE5k", metric: "justerade br\xF6dtextord + k\xE4llor", sharpening: "uppskattat - finjusterar\u2026", here: "h\xE4r", best: "B\xE4st", words: "ord", refsWord: "k\xE4llor", bestSourcedLabel: "B\xE4st k\xE4llbelagd", featured: "Utm\xE4rkt artikel", good: "Bra artikel", minimize: "Minimera", close: "St\xE4ng", settings: "Inst\xE4llningar", openApp: "\xD6ppna Wikiweigher", current: "aktuell", langsOf: "p\xE5 {total} spr\xE5k", errorTitle: "N\xE5got gick fel", errNetwork: "Kunde inte n\xE5 Wikipedia. Kontrollera anslutningen och f\xF6rs\xF6k igen.", errTimeout: "Wikipedia svarade f\xF6r l\xE5ngsamt. Servern kan vara upptagen.", errUnknown: "Wikiweigher st\xF6tte p\xE5 ett ov\xE4ntat problem.", retry: "F\xF6rs\xF6k igen", reportBug: "Rapportera", errOffline: "Du verkar vara offline. Anslut igen och f\xF6rs\xF6k p\xE5 nytt." },
    ru: { bestBoth: "\u041B\u0443\u0447\u0448\u0430\u044F \u0432 \u0446\u0435\u043B\u043E\u043C \u0438 \u043F\u043E \u0438\u0441\u0442\u043E\u0447\u043D\u0438\u043A\u0430\u043C", nearBest: "\u041F\u043E\u0447\u0442\u0438 \u043D\u0435 \u0443\u0441\u0442\u0443\u043F\u0430\u0435\u0442 \u043B\u0443\u0447\u0448\u0435\u0439", behindBest: "\u0427\u0443\u0442\u044C \u043B\u0443\u0447\u0448\u0435: {best}", alreadyOpen: "\u0423\u0436\u0435 \u043E\u0442\u043A\u0440\u044B\u0442\u0430", overall: "\u0418\u0442\u043E\u0433", colWords: "\u0421\u043B\u043E\u0432\u0430", colRefs: "\u0421\u043D\u043E\u0441\u043A\u0438", enjoying: "\u041D\u0440\u0430\u0432\u0438\u0442\u0441\u044F Wikiweigher?", rateWhy: "\u041A\u043E\u0440\u043E\u0442\u043A\u0438\u0439 \u043E\u0442\u0437\u044B\u0432 \u043F\u043E\u043C\u043E\u0436\u0435\u0442 \u0434\u0440\u0443\u0433\u0438\u043C \u0447\u0438\u0442\u0430\u0442\u0435\u043B\u044F\u043C \u043D\u0430\u0439\u0442\u0438 \u0440\u0430\u0441\u0448\u0438\u0440\u0435\u043D\u0438\u0435.", rateIt: "\u041E\u0446\u0435\u043D\u0438\u0442\u044C", later: "\u041F\u043E\u0437\u0436\u0435", noThanks: "\u041D\u0435\u0442, \u0441\u043F\u0430\u0441\u0438\u0431\u043E", bestOverall: "\u041B\u0443\u0447\u0448\u0430\u044F \u0432 \u0446\u0435\u043B\u043E\u043C", open: "\u041E\u0442\u043A\u0440\u044B\u0442\u044C", translate: "\u0427\u0438\u0442\u0430\u0442\u044C \u0432 \u043F\u0435\u0440\u0435\u0432\u043E\u0434\u0435", ranking: "\u0421\u043E\u0440\u0442\u0438\u0440\u043E\u0432\u043A\u0430 \u044F\u0437\u044B\u043A\u043E\u0432\u2026", finding: "\u041F\u043E\u0438\u0441\u043A \u0434\u0440\u0443\u0433\u0438\u0445 \u044F\u0437\u044B\u043A\u043E\u0432\u2026", language: "\u044F\u0437\u044B\u043A", metric: "\u0441\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u044B\u0445 \u0441\u043B\u043E\u0432 \u0442\u0435\u043A\u0441\u0442\u0430 + \u0438\u0441\u0442\u043E\u0447\u043D\u0438\u043A\u043E\u0432", sharpening: "\u043E\u0446\u0435\u043D\u043A\u0430 - \u0443\u0442\u043E\u0447\u043D\u044F\u0435\u0442\u0441\u044F\u2026", here: "\u0437\u0434\u0435\u0441\u044C", best: "\u041B\u0443\u0447\u0448\u0438\u0439", words: "\u0441\u043B\u043E\u0432", refsWord: "\u0441\u043D\u043E\u0441\u043E\u043A", bestSourcedLabel: "\u0411\u043E\u043B\u044C\u0448\u0435 \u0438\u0441\u0442\u043E\u0447\u043D\u0438\u043A\u043E\u0432", featured: "\u0418\u0437\u0431\u0440\u0430\u043D\u043D\u0430\u044F \u0441\u0442\u0430\u0442\u044C\u044F", good: "\u0425\u043E\u0440\u043E\u0448\u0430\u044F \u0441\u0442\u0430\u0442\u044C\u044F", minimize: "\u0421\u0432\u0435\u0440\u043D\u0443\u0442\u044C", close: "\u0417\u0430\u043A\u0440\u044B\u0442\u044C", settings: "\u041D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438", openApp: "\u041E\u0442\u043A\u0440\u044B\u0442\u044C Wikiweigher", current: "\u0442\u0435\u043A\u0443\u0449\u0438\u0439", langsOf: "\u043D\u0430 {total} \u044F\u0437\u044B\u043A\u0430\u0445", errorTitle: "\u0427\u0442\u043E-\u0442\u043E \u043F\u043E\u0448\u043B\u043E \u043D\u0435 \u0442\u0430\u043A", errNetwork: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u0432\u044F\u0437\u0430\u0442\u044C\u0441\u044F \u0441 \u0412\u0438\u043A\u0438\u043F\u0435\u0434\u0438\u0435\u0439. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435 \u0438 \u043F\u043E\u043F\u0440\u043E\u0431\u0443\u0439\u0442\u0435 \u0441\u043D\u043E\u0432\u0430.", errTimeout: "\u0412\u0438\u043A\u0438\u043F\u0435\u0434\u0438\u044F \u043E\u0442\u0432\u0435\u0447\u0430\u043B\u0430 \u0441\u043B\u0438\u0448\u043A\u043E\u043C \u0434\u043E\u043B\u0433\u043E. \u0412\u043E\u0437\u043C\u043E\u0436\u043D\u043E, \u0441\u0435\u0440\u0432\u0435\u0440 \u0437\u0430\u0433\u0440\u0443\u0436\u0435\u043D.", errUnknown: "\u0412 Wikiweigher \u043F\u0440\u043E\u0438\u0437\u043E\u0448\u043B\u0430 \u043D\u0435\u043F\u0440\u0435\u0434\u0432\u0438\u0434\u0435\u043D\u043D\u0430\u044F \u043E\u0448\u0438\u0431\u043A\u0430.", retry: "\u041F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u044C", reportBug: "\u0421\u043E\u043E\u0431\u0449\u0438\u0442\u044C", errOffline: "\u041F\u043E\u0445\u043E\u0436\u0435, \u0432\u044B \u043D\u0435 \u0432 \u0441\u0435\u0442\u0438. \u0412\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u0435 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435 \u0438 \u043F\u043E\u043F\u0440\u043E\u0431\u0443\u0439\u0442\u0435 \u0441\u043D\u043E\u0432\u0430." },
    uk: { bestBoth: "\u041D\u0430\u0439\u043A\u0440\u0430\u0449\u0430 \u0437\u0430\u0433\u0430\u043B\u043E\u043C \u0456 \u0437\u0430 \u0434\u0436\u0435\u0440\u0435\u043B\u0430\u043C\u0438", nearBest: "\u041C\u0430\u0439\u0436\u0435 \u043D\u0435 \u043F\u043E\u0441\u0442\u0443\u043F\u0430\u0454\u0442\u044C\u0441\u044F \u043D\u0430\u0439\u043A\u0440\u0430\u0449\u0456\u0439", behindBest: "\u0422\u0440\u043E\u0445\u0438 \u043A\u0440\u0430\u0449\u0430: {best}", alreadyOpen: "\u0423\u0436\u0435 \u0432\u0456\u0434\u043A\u0440\u0438\u0442\u0430", overall: "\u0420\u0430\u0437\u043E\u043C", colWords: "\u0421\u043B\u043E\u0432\u0430", colRefs: "\u0412\u0438\u043D\u043E\u0441\u043A\u0438", enjoying: "\u041F\u043E\u0434\u043E\u0431\u0430\u0454\u0442\u044C\u0441\u044F Wikiweigher?", rateWhy: "\u041A\u043E\u0440\u043E\u0442\u043A\u0438\u0439 \u0432\u0456\u0434\u0433\u0443\u043A \u0434\u043E\u043F\u043E\u043C\u043E\u0436\u0435 \u0456\u043D\u0448\u0438\u043C \u0447\u0438\u0442\u0430\u0447\u0430\u043C \u0437\u043D\u0430\u0439\u0442\u0438 \u0440\u043E\u0437\u0448\u0438\u0440\u0435\u043D\u043D\u044F.", rateIt: "\u041E\u0446\u0456\u043D\u0438\u0442\u0438", later: "\u041F\u0456\u0437\u043D\u0456\u0448\u0435", noThanks: "\u041D\u0456, \u0434\u044F\u043A\u0443\u044E", bestOverall: "\u041D\u0430\u0439\u043A\u0440\u0430\u0449\u0430 \u0437\u0430\u0433\u0430\u043B\u043E\u043C", open: "\u0412\u0456\u0434\u043A\u0440\u0438\u0442\u0438", translate: "\u0427\u0438\u0442\u0430\u0442\u0438 \u0432 \u043F\u0435\u0440\u0435\u043A\u043B\u0430\u0434\u0456", ranking: "\u0423\u043F\u043E\u0440\u044F\u0434\u043A\u0443\u0432\u0430\u043D\u043D\u044F \u043C\u043E\u0432\u2026", finding: "\u041F\u043E\u0448\u0443\u043A \u0456\u043D\u0448\u0438\u0445 \u043C\u043E\u0432\u2026", language: "\u043C\u043E\u0432\u0430", metric: "\u0441\u043A\u043E\u0440\u0438\u0433\u043E\u0432\u0430\u043D\u0438\u0445 \u0441\u043B\u0456\u0432 \u0442\u0435\u043A\u0441\u0442\u0443 + \u0434\u0436\u0435\u0440\u0435\u043B", sharpening: "\u043E\u0446\u0456\u043D\u043A\u0430 - \u0443\u0442\u043E\u0447\u043D\u0435\u043D\u043D\u044F\u2026", here: "\u0442\u0443\u0442", best: "\u041D\u0430\u0439\u043A\u0440\u0430\u0449\u0430", words: "\u0441\u043B\u0456\u0432", refsWord: "\u0432\u0438\u043D\u043E\u0441\u043E\u043A", bestSourcedLabel: "\u0411\u0456\u043B\u044C\u0448\u0435 \u0434\u0436\u0435\u0440\u0435\u043B", featured: "\u0412\u0438\u0431\u0440\u0430\u043D\u0430 \u0441\u0442\u0430\u0442\u0442\u044F", good: "\u0414\u043E\u0431\u0440\u0430 \u0441\u0442\u0430\u0442\u0442\u044F", minimize: "\u0417\u0433\u043E\u0440\u043D\u0443\u0442\u0438", close: "\u0417\u0430\u043A\u0440\u0438\u0442\u0438", settings: "\u041D\u0430\u043B\u0430\u0448\u0442\u0443\u0432\u0430\u043D\u043D\u044F", openApp: "\u0412\u0456\u0434\u043A\u0440\u0438\u0442\u0438 Wikiweigher", current: "\u043F\u043E\u0442\u043E\u0447\u043D\u0430", langsOf: "\u0443 {total} \u043C\u043E\u0432\u0430\u0445", errorTitle: "\u0429\u043E\u0441\u044C \u043F\u0456\u0448\u043B\u043E \u043D\u0435 \u0442\u0430\u043A", errNetwork: "\u041D\u0435 \u0432\u0434\u0430\u043B\u043E\u0441\u044F \u0437\u0432\u02BC\u044F\u0437\u0430\u0442\u0438\u0441\u044F \u0437 \u0412\u0456\u043A\u0456\u043F\u0435\u0434\u0456\u0454\u044E. \u041F\u0435\u0440\u0435\u0432\u0456\u0440\u0442\u0435 \u043F\u0456\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u043D\u044F \u0442\u0430 \u0441\u043F\u0440\u043E\u0431\u0443\u0439\u0442\u0435 \u0449\u0435 \u0440\u0430\u0437.", errTimeout: "\u0412\u0456\u043A\u0456\u043F\u0435\u0434\u0456\u044F \u0432\u0456\u0434\u043F\u043E\u0432\u0456\u0434\u0430\u043B\u0430 \u043D\u0430\u0434\u0442\u043E \u0434\u043E\u0432\u0433\u043E. \u041C\u043E\u0436\u043B\u0438\u0432\u043E, \u0441\u0435\u0440\u0432\u0435\u0440 \u0437\u0430\u0432\u0430\u043D\u0442\u0430\u0436\u0435\u043D\u0438\u0439.", errUnknown: "\u0423 Wikiweigher \u0441\u0442\u0430\u043B\u0430\u0441\u044F \u043D\u0435\u043E\u0447\u0456\u043A\u0443\u0432\u0430\u043D\u0430 \u043F\u043E\u043C\u0438\u043B\u043A\u0430.", retry: "\u041F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u0438", reportBug: "\u041F\u043E\u0432\u0456\u0434\u043E\u043C\u0438\u0442\u0438", errOffline: "\u0421\u0445\u043E\u0436\u0435, \u0432\u0438 \u043D\u0435 \u0432 \u043C\u0435\u0440\u0435\u0436\u0456. \u0412\u0456\u0434\u043D\u043E\u0432\u0456\u0442\u044C \u043F\u0456\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u043D\u044F \u0442\u0430 \u0441\u043F\u0440\u043E\u0431\u0443\u0439\u0442\u0435 \u0449\u0435 \u0440\u0430\u0437." },
    pl: { bestBoth: "Najlepszy og\xF3lnie i pod wzgl\u0119dem \u017Ar\xF3de\u0142", nearBest: "Prawie tak dobry jak najlepszy", behindBest: "Nieco lepszy: {best}", alreadyOpen: "Ju\u017C otwarty", overall: "Og\xF3\u0142em", colWords: "S\u0142owa", colRefs: "Przyp.", enjoying: "Podoba ci si\u0119 Wikiweigher?", rateWhy: "Kr\xF3tka opinia pomaga innym czytelnikom go znale\u017A\u0107.", rateIt: "Oce\u0144", later: "P\xF3\u017Aniej", noThanks: "Nie, dzi\u0119kuj\u0119", bestOverall: "Najlepszy og\xF3lnie", open: "Otw\xF3rz", translate: "Czytaj w t\u0142umaczeniu", ranking: "Sortowanie j\u0119zyk\xF3w\u2026", finding: "Szukanie innych j\u0119zyk\xF3w\u2026", language: "j\u0119zyk", metric: "skorygowanych s\u0142\xF3w tekstu + przypisy", sharpening: "szacunkowo - u\u015Bci\u015Blanie\u2026", here: "tu", best: "Najlepszy", words: "s\u0142\xF3w", refsWord: "przyp.", bestSourcedLabel: "Najlepiej \u017Ar\xF3d\u0142owany", featured: "Artyku\u0142 na medal", good: "Dobry artyku\u0142", minimize: "Zminimalizuj", close: "Zamknij", settings: "Ustawienia", openApp: "Otw\xF3rz Wikiweigher", current: "bie\u017C\u0105cy", langsOf: "w {total} j\u0119zykach", errorTitle: "Co\u015B posz\u0142o nie tak", errNetwork: "Nie uda\u0142o si\u0119 po\u0142\u0105czy\u0107 z Wikipedi\u0105. Sprawd\u017A po\u0142\u0105czenie i spr\xF3buj ponownie.", errTimeout: "Wikipedia odpowiada\u0142a zbyt d\u0142ugo. Serwer mo\u017Ce by\u0107 obci\u0105\u017Cony.", errUnknown: "Wikiweigher napotka\u0142 nieoczekiwany problem.", retry: "Spr\xF3buj ponownie", reportBug: "Zg\u0142o\u015B", errOffline: "Wygl\u0105da na to, \u017Ce jeste\u015B offline. Po\u0142\u0105cz si\u0119 ponownie i spr\xF3buj jeszcze raz." },
    tr: { bestBoth: "Genelde ve kaynaklarda en iyi", nearBest: "Neredeyse en iyisi kadar iyi", behindBest: "Az farkla \xF6nde: {best}", alreadyOpen: "Zaten a\xE7\u0131k", overall: "Genel", colWords: "Kelime", colRefs: "Kaynak", enjoying: "Wikiweigher ho\u015Funuza gitti mi?", rateWhy: "K\u0131sa bir yorum, ba\u015Fka okurlar\u0131n onu bulmas\u0131na yard\u0131mc\u0131 olur.", rateIt: "Puan ver", later: "Sonra", noThanks: "Hay\u0131r, te\u015Fekk\xFCrler", bestOverall: "Genel olarak en iyi", open: "A\xE7", translate: "\xC7evrilmi\u015F oku", ranking: "Diller s\u0131ralan\u0131yor\u2026", finding: "Di\u011Fer diller aran\u0131yor\u2026", language: "dil", metric: "ayarlanm\u0131\u015F metin kelimeleri + kaynaklar", sharpening: "tahmini - iyile\u015Ftiriliyor\u2026", here: "burada", best: "En iyi", words: "kelime", refsWord: "kaynak", bestSourcedLabel: "En iyi kaynakl\u0131", featured: "Se\xE7kin madde", good: "Kaliteli madde", minimize: "K\xFC\xE7\xFClt", close: "Kapat", settings: "Ayarlar", openApp: "Wikiweigher\u2019y\u0131 a\xE7", current: "ge\xE7erli", langsOf: "{total} dilde", errorTitle: "Bir \u015Feyler ters gitti", errNetwork: "Wikipediaya ula\u015F\u0131lamad\u0131. Ba\u011Flant\u0131n\u0131 kontrol edip yeniden dene.", errTimeout: "Wikipedia yan\u0131t vermekte \xE7ok gecikti. Sunucu yo\u011Fun olabilir.", errUnknown: "Wikiweigher beklenmedik bir sorunla kar\u015F\u0131la\u015Ft\u0131.", retry: "Yeniden dene", reportBug: "Bildir", errOffline: "\xC7evrimd\u0131\u015F\u0131 g\xF6r\xFCn\xFCyorsun. Yeniden ba\u011Flan\u0131p tekrar dene." },
    id: { bestBoth: "Terbaik secara keseluruhan dan sumber", nearBest: "Hampir sebaik yang terbaik", behindBest: "Sedikit di belakang {best}", alreadyOpen: "Sudah terbuka", overall: "Total", colWords: "Kata", colRefs: "Ref.", enjoying: "Suka dengan Wikiweigher?", rateWhy: "Ulasan singkat membantu pembaca lain menemukannya.", rateIt: "Beri nilai", later: "Nanti", noThanks: "Tidak, terima kasih", bestOverall: "Terbaik secara keseluruhan", open: "Buka", translate: "Baca terjemahan", ranking: "Mengurutkan bahasa\u2026", finding: "Mencari bahasa lain\u2026", language: "bahasa", metric: "kata teks tersesuaikan + referensi", sharpening: "perkiraan - menyempurnakan\u2026", here: "di sini", best: "Terbaik", words: "kata", refsWord: "ref.", bestSourcedLabel: "Sumber terbanyak", featured: "Artikel pilihan", good: "Artikel bagus", minimize: "Minimalkan", close: "Tutup", settings: "Pengaturan", openApp: "Buka Wikiweigher", current: "saat ini", langsOf: "dalam {total} bahasa", errorTitle: "Ada yang tidak beres", errNetwork: "Tidak dapat menghubungi Wikipedia. Periksa koneksi lalu coba lagi.", errTimeout: "Wikipedia terlalu lama merespons. Mungkin sedang sibuk.", errUnknown: "Wikiweigher mengalami masalah tak terduga.", retry: "Coba lagi", reportBug: "Laporkan", errOffline: "Sepertinya kamu sedang offline. Sambungkan lagi lalu coba ulang." },
    vi: { bestBoth: "T\u1ED1t nh\u1EA5t nh\xECn chung v\xE0 v\u1EC1 ngu\u1ED3n", nearBest: "G\u1EA7n t\u1ED1t b\u1EB1ng b\u1EA3n t\u1ED1t nh\u1EA5t", behindBest: "Ch\u1EC9 k\xE9m {best} m\u1ED9t ch\xFAt", alreadyOpen: "\u0110ang m\u1EDF", overall: "T\u1ED5ng", colWords: "T\u1EEB", colRefs: "Ngu\u1ED3n", enjoying: "B\u1EA1n th\u1EA5y Wikiweigher th\u1EBF n\xE0o?", rateWhy: "M\u1ED9t \u0111\xE1nh gi\xE1 ng\u1EAFn gi\xFAp ng\u01B0\u1EDDi \u0111\u1ECDc kh\xE1c t\xECm th\u1EA5y ti\u1EC7n \xEDch.", rateIt: "\u0110\xE1nh gi\xE1", later: "\u0110\u1EC3 sau", noThanks: "Kh\xF4ng, c\u1EA3m \u01A1n", bestOverall: "T\u1ED1t nh\u1EA5t nh\xECn chung", open: "M\u1EDF", translate: "\u0110\u1ECDc b\u1EA3n d\u1ECBch", ranking: "\u0110ang x\u1EBFp h\u1EA1ng ng\xF4n ng\u1EEF\u2026", finding: "\u0110ang t\xECm ng\xF4n ng\u1EEF kh\xE1c\u2026", language: "ng\xF4n ng\u1EEF", metric: "s\u1ED1 t\u1EEB v\u0103n b\u1EA3n \u0111\xE3 \u0111i\u1EC1u ch\u1EC9nh + ngu\u1ED3n", sharpening: "\u01B0\u1EDBc t\xEDnh - \u0111ang tinh ch\u1EC9nh\u2026", here: "\u1EDF \u0111\xE2y", best: "T\u1ED1t nh\u1EA5t", words: "t\u1EEB", refsWord: "ngu\u1ED3n", bestSourcedLabel: "Nhi\u1EC1u ngu\u1ED3n nh\u1EA5t", featured: "B\xE0i vi\u1EBFt ch\u1ECDn l\u1ECDc", good: "B\xE0i vi\u1EBFt t\u1ED1t", minimize: "Thu nh\u1ECF", close: "\u0110\xF3ng", settings: "C\xE0i \u0111\u1EB7t", openApp: "M\u1EDF Wikiweigher", current: "hi\u1EC7n t\u1EA1i", langsOf: "trong {total} ng\xF4n ng\u1EEF", errorTitle: "\u0110\xE3 x\u1EA3y ra l\u1ED7i", errNetwork: "Kh\xF4ng k\u1EBFt n\u1ED1i \u0111\u01B0\u1EE3c v\u1EDBi Wikipedia. H\xE3y ki\u1EC3m tra k\u1EBFt n\u1ED1i v\xE0 th\u1EED l\u1EA1i.", errTimeout: "Wikipedia ph\u1EA3n h\u1ED3i qu\xE1 l\xE2u. M\xE1y ch\u1EE7 c\xF3 th\u1EC3 \u0111ang b\u1EADn.", errUnknown: "Wikiweigher g\u1EB7p s\u1EF1 c\u1ED1 ngo\xE0i d\u1EF1 ki\u1EBFn.", retry: "Th\u1EED l\u1EA1i", reportBug: "B\xE1o l\u1ED7i", errOffline: "C\xF3 v\u1EBB b\u1EA1n \u0111ang ngo\u1EA1i tuy\u1EBFn. H\xE3y k\u1EBFt n\u1ED1i l\u1EA1i v\xE0 th\u1EED l\u1EA1i." },
    ja: { bestBoth: "\u7DCF\u5408\u30FB\u51FA\u5178\u3068\u3082\u306B\u6700\u826F", nearBest: "\u6700\u826F\u306E\u7248\u3068\u307B\u307C\u540C\u7B49", behindBest: "{best}\u306B\u308F\u305A\u304B\u306B\u53CA\u3073\u307E\u305B\u3093", alreadyOpen: "\u8868\u793A\u4E2D", overall: "\u7DCF\u5408", colWords: "\u8A9E\u6570", colRefs: "\u51FA\u5178", enjoying: "Wikiweigher \u306F\u3044\u304B\u304C\u3067\u3059\u304B\uFF1F", rateWhy: "\u77ED\u3044\u30EC\u30D3\u30E5\u30FC\u304C\u3001\u307B\u304B\u306E\u8AAD\u8005\u304C\u898B\u3064\u3051\u308B\u52A9\u3051\u306B\u306A\u308A\u307E\u3059\u3002", rateIt: "\u8A55\u4FA1\u3059\u308B", later: "\u3042\u3068\u3067", noThanks: "\u7D50\u69CB\u3067\u3059", bestOverall: "\u7DCF\u5408\u7684\u306B\u6700\u826F", open: "\u958B\u304F", translate: "\u7FFB\u8A33\u3057\u3066\u8AAD\u3080", ranking: "\u8A00\u8A9E\u3092\u9806\u4F4D\u4ED8\u3051\u4E2D\u2026", finding: "\u4ED6\u306E\u8A00\u8A9E\u3092\u691C\u7D22\u4E2D\u2026", language: "\u8A00\u8A9E", metric: "\u88DC\u6B63\u5F8C\u306E\u672C\u6587\u8A9E\u6570\uFF0B\u51FA\u5178", sharpening: "\u63A8\u5B9A - \u7CBE\u7DFB\u5316\u4E2D\u2026", here: "\u3053\u3053", best: "\u6700\u826F", words: "\u8A9E", refsWord: "\u51FA\u5178", bestSourcedLabel: "\u51FA\u5178\u304C\u6700\u591A", featured: "\u79C0\u9038\u306A\u8A18\u4E8B", good: "\u826F\u8CEA\u306A\u8A18\u4E8B", minimize: "\u6700\u5C0F\u5316", close: "\u9589\u3058\u308B", settings: "\u8A2D\u5B9A", openApp: "Wikiweigher \u3092\u958B\u304F", current: "\u73FE\u5728", langsOf: "{total}\u8A00\u8A9E\u3067", errorTitle: "\u554F\u984C\u304C\u767A\u751F\u3057\u307E\u3057\u305F", errNetwork: "\u30A6\u30A3\u30AD\u30DA\u30C7\u30A3\u30A2\u306B\u63A5\u7D9A\u3067\u304D\u307E\u305B\u3093\u3002\u63A5\u7D9A\u3092\u78BA\u8A8D\u3057\u3066\u3082\u3046\u4E00\u5EA6\u304A\u8A66\u3057\u304F\u3060\u3055\u3044\u3002", errTimeout: "\u30A6\u30A3\u30AD\u30DA\u30C7\u30A3\u30A2\u306E\u5FDC\u7B54\u306B\u6642\u9593\u304C\u304B\u304B\u308A\u3059\u304E\u307E\u3057\u305F\u3002\u6DF7\u96D1\u3057\u3066\u3044\u308B\u53EF\u80FD\u6027\u304C\u3042\u308A\u307E\u3059\u3002", errUnknown: "Wikiweigher \u3067\u4E88\u671F\u3057\u306A\u3044\u554F\u984C\u304C\u767A\u751F\u3057\u307E\u3057\u305F\u3002", retry: "\u518D\u8A66\u884C", reportBug: "\u5831\u544A", errOffline: "\u30AA\u30D5\u30E9\u30A4\u30F3\u306E\u3088\u3046\u3067\u3059\u3002\u63A5\u7D9A\u3092\u78BA\u8A8D\u3057\u3066\u3082\u3046\u4E00\u5EA6\u304A\u8A66\u3057\u304F\u3060\u3055\u3044\u3002" },
    zh: { bestBoth: "\u7EFC\u5408\u4E0E\u53C2\u8003\u5747\u6700\u4F73", nearBest: "\u4E0E\u6700\u4F73\u7248\u672C\u76F8\u5DEE\u65E0\u51E0", behindBest: "\u4EC5\u7565\u900A\u4E8E{best}", alreadyOpen: "\u5DF2\u6253\u5F00", overall: "\u7EFC\u5408", colWords: "\u5B57\u6570", colRefs: "\u53C2\u8003", enjoying: "\u89C9\u5F97 Wikiweigher \u597D\u7528\u5417\uFF1F", rateWhy: "\u7B80\u77ED\u7684\u8BC4\u4EF7\u80FD\u5E2E\u52A9\u5176\u4ED6\u8BFB\u8005\u53D1\u73B0\u5B83\u3002", rateIt: "\u8BC4\u5206", later: "\u7A0D\u540E", noThanks: "\u4E0D\u7528\u4E86", bestOverall: "\u7EFC\u5408\u6700\u4F73", open: "\u6253\u5F00", translate: "\u7FFB\u8BD1\u9605\u8BFB", ranking: "\u6B63\u5728\u6392\u5E8F\u8BED\u8A00\u2026", finding: "\u6B63\u5728\u67E5\u627E\u5176\u4ED6\u8BED\u8A00\u2026", language: "\u8BED\u8A00", metric: "\u6821\u6B63\u540E\u6B63\u6587\u5B57\u6570 + \u53C2\u8003", sharpening: "\u4F30\u7B97 - \u4F18\u5316\u4E2D\u2026", here: "\u5F53\u524D", best: "\u6700\u4F73", words: "\u5B57", refsWord: "\u53C2\u8003", bestSourcedLabel: "\u6765\u6E90\u6700\u5168", featured: "\u5178\u8303\u6761\u76EE", good: "\u4F18\u826F\u6761\u76EE", minimize: "\u6700\u5C0F\u5316", close: "\u5173\u95ED", settings: "\u8BBE\u7F6E", openApp: "\u6253\u5F00 Wikiweigher", current: "\u5F53\u524D", langsOf: "\u5171 {total} \u79CD\u8BED\u8A00", errorTitle: "\u51FA\u4E86\u70B9\u95EE\u9898", errNetwork: "\u65E0\u6CD5\u8FDE\u63A5\u7EF4\u57FA\u767E\u79D1\u3002\u8BF7\u68C0\u67E5\u7F51\u7EDC\u540E\u91CD\u8BD5\u3002", errTimeout: "\u7EF4\u57FA\u767E\u79D1\u54CD\u5E94\u8D85\u65F6\uFF0C\u670D\u52A1\u5668\u53EF\u80FD\u7E41\u5FD9\u3002", errUnknown: "Wikiweigher \u9047\u5230\u610F\u5916\u95EE\u9898\u3002", retry: "\u91CD\u8BD5", reportBug: "\u53CD\u9988", errOffline: "\u4F60\u4F3C\u4E4E\u5904\u4E8E\u79BB\u7EBF\u72B6\u6001\u3002\u8BF7\u91CD\u65B0\u8FDE\u63A5\u540E\u91CD\u8BD5\u3002" },
    ko: { bestBoth: "\uC885\uD569 \uBC0F \uCD9C\uCC98 \uCD5C\uACE0", nearBest: "\uCD5C\uACE0 \uBC84\uC804\uACFC \uAC70\uC758 \uBE44\uC2B7\uD568", behindBest: "{best}\uBCF4\uB2E4 \uC57D\uAC04 \uB4A4\uCC98\uC9D0", alreadyOpen: "\uC774\uBBF8 \uC5F4\uB9BC", overall: "\uC885\uD569", colWords: "\uB2E8\uC5B4", colRefs: "\uCD9C\uCC98", enjoying: "Wikiweigher \uAC00 \uB9C8\uC74C\uC5D0 \uB4DC\uC2DC\uB098\uC694?", rateWhy: "\uC9E7\uC740 \uB9AC\uBDF0\uB294 \uB2E4\uB978 \uB3C5\uC790\uAC00 \uCC3E\uB294 \uB370 \uB3C4\uC6C0\uC774 \uB429\uB2C8\uB2E4.", rateIt: "\uD3C9\uAC00\uD558\uAE30", later: "\uB098\uC911\uC5D0", noThanks: "\uAD1C\uCC2E\uC2B5\uB2C8\uB2E4", bestOverall: "\uC885\uD569 \uCD5C\uACE0", open: "\uC5F4\uAE30", translate: "\uBC88\uC5ED\uD558\uC5EC \uC77D\uAE30", ranking: "\uC5B8\uC5B4 \uC21C\uC704 \uB9E4\uAE30\uB294 \uC911\u2026", finding: "\uB2E4\uB978 \uC5B8\uC5B4 \uCC3E\uB294 \uC911\u2026", language: "\uC5B8\uC5B4", metric: "\uBCF4\uC815\uB41C \uBCF8\uBB38 \uB2E8\uC5B4 + \uCD9C\uCC98", sharpening: "\uCD94\uC815 - \uC815\uBC00\uD654 \uC911\u2026", here: "\uD604\uC7AC", best: "\uCD5C\uACE0", words: "\uB2E8\uC5B4", refsWord: "\uCD9C\uCC98", bestSourcedLabel: "\uCD9C\uCC98 \uCD5C\uB2E4", featured: "\uC54C\uCC2C \uAE00", good: "\uC88B\uC740 \uAE00", minimize: "\uCD5C\uC18C\uD654", close: "\uB2EB\uAE30", settings: "\uC124\uC815", openApp: "Wikiweigher \uC5F4\uAE30", current: "\uD604\uC7AC", langsOf: "\uCD1D {total}\uAC1C \uC5B8\uC5B4", errorTitle: "\uBB38\uC81C\uAC00 \uBC1C\uC0DD\uD588\uC2B5\uB2C8\uB2E4", errNetwork: "\uC704\uD0A4\uBC31\uACFC\uC5D0 \uC5F0\uACB0\uD560 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4. \uC5F0\uACB0\uC744 \uD655\uC778\uD55C \uB4A4 \uB2E4\uC2DC \uC2DC\uB3C4\uD558\uC138\uC694.", errTimeout: "\uC704\uD0A4\uBC31\uACFC \uC751\uB2F5\uC774 \uB108\uBB34 \uC624\uB798 \uAC78\uB838\uC2B5\uB2C8\uB2E4. \uC11C\uBC84\uAC00 \uD63C\uC7A1\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4.", errUnknown: "Wikiweigher\uC5D0 \uC608\uAE30\uCE58 \uC54A\uC740 \uBB38\uC81C\uAC00 \uBC1C\uC0DD\uD588\uC2B5\uB2C8\uB2E4.", retry: "\uB2E4\uC2DC \uC2DC\uB3C4", reportBug: "\uC2E0\uACE0", errOffline: "\uC624\uD504\uB77C\uC778 \uC0C1\uD0DC\uB85C \uBCF4\uC785\uB2C8\uB2E4. \uB2E4\uC2DC \uC5F0\uACB0\uD55C \uB4A4 \uC2DC\uB3C4\uD558\uC138\uC694." },
    ar: { bestBoth: "\u0627\u0644\u0623\u0641\u0636\u0644 \u0625\u062C\u0645\u0627\u0644\u0627\u064B \u0648\u0627\u0644\u0623\u0641\u0636\u0644 \u062A\u0648\u062B\u064A\u0642\u0627\u064B", nearBest: "\u064A\u0643\u0627\u062F \u064A\u0645\u0627\u062B\u0644 \u0627\u0644\u0623\u0641\u0636\u0644", behindBest: "\u0627\u0644\u0623\u0641\u0636\u0644 \u0628\u0641\u0627\u0631\u0642 \u0628\u0633\u064A\u0637: {best}", alreadyOpen: "\u0645\u0641\u062A\u0648\u062D \u0628\u0627\u0644\u0641\u0639\u0644", overall: "\u0627\u0644\u0625\u062C\u0645\u0627\u0644\u064A", colWords: "\u0643\u0644\u0645\u0627\u062A", colRefs: "\u0645\u0631\u0627\u062C\u0639", enjoying: "\u0647\u0644 \u0623\u0639\u062C\u0628\u0643 Wikiweigher\u061F", rateWhy: "\u062A\u0642\u064A\u064A\u0645 \u0633\u0631\u064A\u0639 \u064A\u0633\u0627\u0639\u062F \u0642\u0631\u0627\u0621 \u0622\u062E\u0631\u064A\u0646 \u0639\u0644\u0649 \u0627\u0644\u0639\u062B\u0648\u0631 \u0639\u0644\u064A\u0647.", rateIt: "\u0642\u064A\u0651\u0645\u0647", later: "\u0644\u0627\u062D\u0642\u064B\u0627", noThanks: "\u0644\u0627\u060C \u0634\u0643\u0631\u064B\u0627", bestOverall: "\u0627\u0644\u0623\u0641\u0636\u0644 \u0625\u062C\u0645\u0627\u0644\u0627\u064B", open: "\u0641\u062A\u062D", translate: "\u0627\u0642\u0631\u0623 \u0645\u062A\u0631\u062C\u0645\u0627\u064B", ranking: "\u062C\u0627\u0631\u064D \u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u0644\u063A\u0627\u062A\u2026", finding: "\u062C\u0627\u0631\u064D \u0627\u0644\u0628\u062D\u062B \u0639\u0646 \u0644\u063A\u0627\u062A \u0623\u062E\u0631\u0649\u2026", language: "\u0627\u0644\u0644\u063A\u0629", metric: "\u0643\u0644\u0645\u0627\u062A \u0627\u0644\u0646\u0635 \u0627\u0644\u0645\u0639\u062F\u064E\u0651\u0644\u0629 + \u0627\u0644\u0645\u0631\u0627\u062C\u0639", sharpening: "\u062A\u0642\u062F\u064A\u0631\u064A - \u064A\u062C\u0631\u064A \u0627\u0644\u062A\u062D\u0633\u064A\u0646\u2026", here: "\u0647\u0646\u0627", best: "\u0627\u0644\u0623\u0641\u0636\u0644", words: "\u0643\u0644\u0645\u0629", refsWord: "\u0645\u0631\u0627\u062C\u0639", bestSourcedLabel: "\u0627\u0644\u0623\u0643\u062B\u0631 \u0645\u0635\u0627\u062F\u0631", featured: "\u0645\u0642\u0627\u0644\u0629 \u0645\u062E\u062A\u0627\u0631\u0629", good: "\u0645\u0642\u0627\u0644\u0629 \u062C\u064A\u062F\u0629", minimize: "\u062A\u0635\u063A\u064A\u0631", close: "\u0625\u063A\u0644\u0627\u0642", settings: "\u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A", openApp: "\u0641\u062A\u062D Wikiweigher", current: "\u0627\u0644\u062D\u0627\u0644\u064A\u0629", langsOf: "\u0628\u0640 {total} \u0644\u063A\u0629", errorTitle: "\u062D\u062F\u062B \u062E\u0637\u0623 \u0645\u0627", errNetwork: "\u062A\u0639\u0630\u0631 \u0627\u0644\u0648\u0635\u0648\u0644 \u0625\u0644\u0649 \u0648\u064A\u0643\u064A\u0628\u064A\u062F\u064A\u0627. \u062A\u062D\u0642\u0642 \u0645\u0646 \u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0648\u062D\u0627\u0648\u0644 \u0645\u062C\u062F\u062F\u0627.", errTimeout: "\u0627\u0633\u062A\u063A\u0631\u0642\u062A \u0648\u064A\u0643\u064A\u0628\u064A\u062F\u064A\u0627 \u0648\u0642\u062A\u0627 \u0637\u0648\u064A\u0644\u0627 \u0644\u0644\u0631\u062F. \u0642\u062F \u064A\u0643\u0648\u0646 \u0627\u0644\u062E\u0627\u062F\u0645 \u0645\u0634\u063A\u0648\u0644\u0627.", errUnknown: "\u0648\u0627\u062C\u0647 Wikiweigher \u0645\u0634\u0643\u0644\u0629 \u063A\u064A\u0631 \u0645\u062A\u0648\u0642\u0639\u0629.", retry: "\u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629", reportBug: "\u0625\u0628\u0644\u0627\u063A", errOffline: "\u064A\u0628\u062F\u0648 \u0623\u0646\u0643 \u063A\u064A\u0631 \u0645\u062A\u0635\u0644. \u0623\u0639\u062F \u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u062B\u0645 \u062D\u0627\u0648\u0644 \u0645\u062C\u062F\u062F\u0627." },
    fa: { bestBoth: "\u0628\u0647\u062A\u0631\u06CC\u0646 \u062F\u0631 \u0645\u062C\u0645\u0648\u0639 \u0648 \u0627\u0632 \u0646\u0638\u0631 \u0645\u0646\u0627\u0628\u0639", nearBest: "\u062A\u0642\u0631\u06CC\u0628\u0627\u064B \u0628\u0647 \u062E\u0648\u0628\u06CC \u0628\u0647\u062A\u0631\u06CC\u0646", behindBest: "\u06A9\u0645\u06CC \u0639\u0642\u0628\u200C\u062A\u0631 \u0627\u0632 {best}", alreadyOpen: "\u0647\u0645\u200C\u0627\u06A9\u0646\u0648\u0646 \u0628\u0627\u0632 \u0627\u0633\u062A", overall: "\u0645\u062C\u0645\u0648\u0639", colWords: "\u0648\u0627\u0698\u0647", colRefs: "\u0645\u0646\u0627\u0628\u0639", enjoying: "\u0627\u0632 Wikiweigher \u0631\u0627\u0636\u06CC \u0647\u0633\u062A\u06CC\u062F\u061F", rateWhy: "\u06CC\u06A9 \u0646\u0638\u0631 \u06A9\u0648\u062A\u0627\u0647 \u0628\u0647 \u062F\u06CC\u06AF\u0631 \u062E\u0648\u0627\u0646\u0646\u062F\u06AF\u0627\u0646 \u06A9\u0645\u06A9 \u0645\u06CC\u200C\u06A9\u0646\u062F \u0622\u0646 \u0631\u0627 \u067E\u06CC\u062F\u0627 \u06A9\u0646\u0646\u062F.", rateIt: "\u0627\u0645\u062A\u06CC\u0627\u0632 \u062F\u0647\u06CC\u062F", later: "\u0628\u0639\u062F\u0627\u064B", noThanks: "\u0646\u0647\u060C \u0645\u0645\u0646\u0648\u0646", bestOverall: "\u0628\u0647\u062A\u0631\u06CC\u0646 \u062F\u0631 \u0645\u062C\u0645\u0648\u0639", open: "\u0628\u0627\u0632 \u06A9\u0631\u062F\u0646", translate: "\u062E\u0648\u0627\u0646\u062F\u0646 \u062A\u0631\u062C\u0645\u0647\u200C\u0634\u062F\u0647", ranking: "\u062F\u0631 \u062D\u0627\u0644 \u0631\u062A\u0628\u0647\u200C\u0628\u0646\u062F\u06CC \u0632\u0628\u0627\u0646\u200C\u0647\u0627\u2026", finding: "\u062F\u0631 \u062D\u0627\u0644 \u06CC\u0627\u0641\u062A\u0646 \u0632\u0628\u0627\u0646\u200C\u0647\u0627\u06CC \u062F\u06CC\u06AF\u0631\u2026", language: "\u0632\u0628\u0627\u0646", metric: "\u0648\u0627\u0698\u0647\u200C\u0647\u0627\u06CC \u0645\u062A\u0646 \u062A\u0646\u0638\u06CC\u0645\u200C\u0634\u062F\u0647 + \u0645\u0646\u0627\u0628\u0639", sharpening: "\u062A\u062E\u0645\u06CC\u0646\u06CC - \u062F\u0631 \u062D\u0627\u0644 \u062F\u0642\u06CC\u0642\u200C\u0633\u0627\u0632\u06CC\u2026", here: "\u0627\u06CC\u0646\u062C\u0627", best: "\u0628\u0647\u062A\u0631\u06CC\u0646", words: "\u0648\u0627\u0698\u0647", refsWord: "\u0645\u0646\u0628\u0639", bestSourcedLabel: "\u0628\u06CC\u0634\u062A\u0631\u06CC\u0646 \u0645\u0646\u0627\u0628\u0639", featured: "\u0645\u0642\u0627\u0644\u0647\u0654 \u0628\u0631\u06AF\u0632\u06CC\u062F\u0647", good: "\u0645\u0642\u0627\u0644\u0647\u0654 \u062E\u0648\u0628", minimize: "\u06A9\u0648\u0686\u06A9 \u06A9\u0631\u062F\u0646", close: "\u0628\u0633\u062A\u0646", settings: "\u062A\u0646\u0638\u06CC\u0645\u0627\u062A", openApp: "\u0628\u0627\u0632 \u06A9\u0631\u062F\u0646 Wikiweigher", current: "\u06A9\u0646\u0648\u0646\u06CC", langsOf: "\u062F\u0631 {total} \u0632\u0628\u0627\u0646", errorTitle: "\u0645\u0634\u06A9\u0644\u06CC \u067E\u06CC\u0634 \u0622\u0645\u062F", errNetwork: "\u062F\u0633\u062A\u0631\u0633\u06CC \u0628\u0647 \u0648\u06CC\u06A9\u06CC\u200C\u067E\u062F\u06CC\u0627 \u0645\u0645\u06A9\u0646 \u0646\u0634\u062F. \u0627\u062A\u0635\u0627\u0644 \u0631\u0627 \u0628\u0631\u0631\u0633\u06CC \u06A9\u0646\u06CC\u062F \u0648 \u062F\u0648\u0628\u0627\u0631\u0647 \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F.", errTimeout: "\u0648\u06CC\u06A9\u06CC\u200C\u067E\u062F\u06CC\u0627 \u062E\u06CC\u0644\u06CC \u062F\u06CC\u0631 \u067E\u0627\u0633\u062E \u062F\u0627\u062F. \u0645\u0645\u06A9\u0646 \u0627\u0633\u062A \u0633\u0631\u0648\u0631 \u0634\u0644\u0648\u063A \u0628\u0627\u0634\u062F.", errUnknown: "Wikiweigher \u0628\u0627 \u0645\u0634\u06A9\u0644\u06CC \u063A\u06CC\u0631\u0645\u0646\u062A\u0638\u0631\u0647 \u0631\u0648\u0628\u0647\u200C\u0631\u0648 \u0634\u062F.", retry: "\u062A\u0644\u0627\u0634 \u062F\u0648\u0628\u0627\u0631\u0647", reportBug: "\u06AF\u0632\u0627\u0631\u0634", errOffline: "\u0628\u0647 \u0646\u0638\u0631 \u0645\u06CC\u200C\u0631\u0633\u062F \u0622\u0641\u0644\u0627\u06CC\u0646 \u0647\u0633\u062A\u06CC\u062F. \u062F\u0648\u0628\u0627\u0631\u0647 \u0645\u062A\u0635\u0644 \u0634\u0648\u06CC\u062F \u0648 \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F." },
    hi: { bestBoth: "\u0915\u0941\u0932 \u092E\u093F\u0932\u093E\u0915\u0930 \u0914\u0930 \u0938\u094D\u0930\u094B\u0924\u094B\u0902 \u092E\u0947\u0902 \u0938\u0930\u094D\u0935\u0936\u094D\u0930\u0947\u0937\u094D\u0920", nearBest: "\u0932\u0917\u092D\u0917 \u0938\u0930\u094D\u0935\u0936\u094D\u0930\u0947\u0937\u094D\u0920 \u091C\u093F\u0924\u0928\u093E \u0905\u091A\u094D\u091B\u093E", behindBest: "{best} \u0938\u0947 \u0925\u094B\u0921\u093C\u093E \u0939\u0940 \u092A\u0940\u091B\u0947", alreadyOpen: "\u092A\u0939\u0932\u0947 \u0938\u0947 \u0916\u0941\u0932\u093E \u0939\u0948", overall: "\u0915\u0941\u0932", colWords: "\u0936\u092C\u094D\u0926", colRefs: "\u0938\u0902\u0926\u0930\u094D\u092D", enjoying: "Wikiweigher \u092A\u0938\u0902\u0926 \u0906\u092F\u093E?", rateWhy: "\u090F\u0915 \u091B\u094B\u091F\u0940 \u0938\u092E\u0940\u0915\u094D\u0937\u093E \u0926\u0942\u0938\u0930\u0947 \u092A\u093E\u0920\u0915\u094B\u0902 \u0915\u094B \u0907\u0938\u0947 \u0916\u094B\u091C\u0928\u0947 \u092E\u0947\u0902 \u092E\u0926\u0926 \u0915\u0930\u0924\u0940 \u0939\u0948\u0964", rateIt: "\u0930\u0947\u091F \u0915\u0930\u0947\u0902", later: "\u092C\u093E\u0926 \u092E\u0947\u0902", noThanks: "\u0928\u0939\u0940\u0902, \u0927\u0928\u094D\u092F\u0935\u093E\u0926", bestOverall: "\u0915\u0941\u0932 \u092E\u093F\u0932\u093E\u0915\u0930 \u0938\u0930\u094D\u0935\u0936\u094D\u0930\u0947\u0937\u094D\u0920", open: "\u0916\u094B\u0932\u0947\u0902", translate: "\u0905\u0928\u0941\u0935\u093E\u0926\u093F\u0924 \u092A\u0922\u093C\u0947\u0902", ranking: "\u092D\u093E\u0937\u093E\u0913\u0902 \u0915\u094B \u0915\u094D\u0930\u092E\u092C\u0926\u094D\u0927 \u0915\u093F\u092F\u093E \u091C\u093E \u0930\u0939\u093E \u0939\u0948\u2026", finding: "\u0905\u0928\u094D\u092F \u092D\u093E\u0937\u093E\u090F\u0901 \u0916\u094B\u091C\u0940 \u091C\u093E \u0930\u0939\u0940 \u0939\u0948\u0902\u2026", language: "\u092D\u093E\u0937\u093E", metric: "\u0938\u092E\u093E\u092F\u094B\u091C\u093F\u0924 \u092E\u0942\u0932 \u092A\u093E\u0920 \u0936\u092C\u094D\u0926 + \u0938\u0902\u0926\u0930\u094D\u092D", sharpening: "\u0905\u0928\u0941\u092E\u093E\u0928\u093F\u0924 - \u092A\u0930\u093F\u0937\u094D\u0915\u0943\u0924 \u0915\u093F\u092F\u093E \u091C\u093E \u0930\u0939\u093E \u0939\u0948\u2026", here: "\u092F\u0939\u093E\u0901", best: "\u0938\u0930\u094D\u0935\u0936\u094D\u0930\u0947\u0937\u094D\u0920", words: "\u0936\u092C\u094D\u0926", refsWord: "\u0938\u0902\u0926\u0930\u094D\u092D", bestSourcedLabel: "\u0938\u0930\u094D\u0935\u093E\u0927\u093F\u0915 \u0938\u094D\u0930\u094B\u0924", featured: "\u0928\u093F\u0930\u094D\u0935\u093E\u091A\u093F\u0924 \u0932\u0947\u0916", good: "\u0905\u091A\u094D\u091B\u093E \u0932\u0947\u0916", minimize: "\u091B\u094B\u091F\u093E \u0915\u0930\u0947\u0902", close: "\u092C\u0902\u0926 \u0915\u0930\u0947\u0902", settings: "\u0938\u0947\u091F\u093F\u0902\u0917\u094D\u0938", openApp: "Wikiweigher \u0916\u094B\u0932\u0947\u0902", current: "\u0935\u0930\u094D\u0924\u092E\u093E\u0928", langsOf: "{total} \u092D\u093E\u0937\u093E\u0913\u0902 \u092E\u0947\u0902", errorTitle: "\u0915\u0941\u091B \u0917\u0921\u093C\u092C\u0921\u093C \u0939\u094B \u0917\u0908", errNetwork: "\u0935\u093F\u0915\u093F\u092A\u0940\u0921\u093F\u092F\u093E \u0938\u0947 \u0938\u0902\u092A\u0930\u094D\u0915 \u0928\u0939\u0940\u0902 \u0939\u094B \u0938\u0915\u093E\u0964 \u0915\u0928\u0947\u0915\u094D\u0936\u0928 \u091C\u093E\u0902\u091A\u0947\u0902 \u0914\u0930 \u092B\u093F\u0930 \u0915\u094B\u0936\u093F\u0936 \u0915\u0930\u0947\u0902\u0964", errTimeout: "\u0935\u093F\u0915\u093F\u092A\u0940\u0921\u093F\u092F\u093E \u0928\u0947 \u091C\u0935\u093E\u092C \u0926\u0947\u0928\u0947 \u092E\u0947\u0902 \u092C\u0939\u0941\u0924 \u0926\u0947\u0930 \u0932\u0917\u093E\u0908\u0964 \u0938\u0930\u094D\u0935\u0930 \u0935\u094D\u092F\u0938\u094D\u0924 \u0939\u094B \u0938\u0915\u0924\u093E \u0939\u0948\u0964", errUnknown: "Wikiweigher \u092E\u0947\u0902 \u090F\u0915 \u0905\u0928\u092A\u0947\u0915\u094D\u0937\u093F\u0924 \u0938\u092E\u0938\u094D\u092F\u093E \u0906\u0908\u0964", retry: "\u092B\u093F\u0930 \u0915\u094B\u0936\u093F\u0936 \u0915\u0930\u0947\u0902", reportBug: "\u0930\u093F\u092A\u094B\u0930\u094D\u091F \u0915\u0930\u0947\u0902", errOffline: "\u0932\u0917\u0924\u093E \u0939\u0948 \u0906\u092A \u0911\u092B\u093C\u0932\u093E\u0907\u0928 \u0939\u0948\u0902\u0964 \u0926\u094B\u092C\u093E\u0930\u093E \u0915\u0928\u0947\u0915\u094D\u091F \u0915\u0930\u0915\u0947 \u0915\u094B\u0936\u093F\u0936 \u0915\u0930\u0947\u0902\u0964" }
  };
  var LANGS = Object.keys(STR);
  function t(lang, key2, params) {
    const dict = STR[lang] || STR.en;
    let s = dict[key2] != null ? dict[key2] : STR.en[key2];
    if (params) for (const [k, v2] of Object.entries(params)) s = s.replace("{" + k + "}", v2);
    return s;
  }
  var ALIAS = { no: "nb", fil: "tl", iw: "he", in: "id" };
  function browserLangs() {
    const list2 = typeof navigator === "undefined" ? [] : navigator.languages?.length ? navigator.languages : [navigator.language];
    return [...new Set(list2.filter(Boolean).map((l) => l.toLowerCase().split("-")[0]).map((l) => ALIAS[l] || l))];
  }
  function cardLanguage(choice, browser) {
    return choice && choice !== "auto" ? choice : browser.find((l) => STR[l]) || "en";
  }
  function translateTo(reads2, current) {
    const to = !reads2?.length || reads2.includes(current) ? current : reads2[0];
    return { simple: "en", nb: "no", gsw: "de", lzh: "zh", nan: "zh" }[to] || to.split("-")[0];
  }

  var RTL = /* @__PURE__ */ new Set(["ar", "fa", "he", "ur", "ps", "sd", "ckb", "yi", "dv", "arz", "azb"]);
  function fmtK(n) {
    if (n == null) return "";
    return n >= 1e3 ? (n / 1e3).toFixed(n >= 1e4 ? 0 : 1) + "k" : String(n);
  }
  function el(doc, tag2, props = {}, kids = []) {
    const node = doc.createElement(tag2);
    for (const [k, v2] of Object.entries(props)) {
      if (k === "class") node.className = v2;
      else if (k === "html") node.innerHTML = v2;
      else if (k === "text") node.textContent = v2;
      else node.setAttribute(k, v2);
    }
    for (const kid of kids) if (kid) node.appendChild(kid);
    return node;
  }
  function iconBtn(doc, act, label, icon) {
    return el(doc, "button", { class: "cx-icon-btn", "data-act": act, "aria-label": label, html: icon });
  }
  function tag(doc, L) {
    return el(doc, "span", { class: "cx-you", text: cap(t(L, "here"), L) });
  }
  function cap(text, L) {
    return text.charAt(0).toLocaleUpperCase(L) + text.slice(1);
  }
  function badgeEl(doc, lang, badge) {
    return el(doc, "span", { class: "cx-badge cx-badge-" + badge, text: "\u2605", title: t(lang, badge) });
  }
  function nameOf(model, code) {
    return localName(code, model.uiLang || model.current, model.names?.[code]?.name);
  }
  function ownName(model, code) {
    return model.names?.[code]?.own || nativeName(code);
  }
  function reads(model, lang) {
    const list2 = model.settings?.languagesIRead || [];
    return list2.includes(lang) || list2.includes(lang === "simple" ? "en" : lang === "be-tarask" ? "be" : lang);
  }
  function head(doc, lang) {
    return el(doc, "div", { class: "cx-head", "data-drag-handle": "1" }, [
      el(doc, "span", { class: "cx-head-title", html: ICONS.logo + "<span>Wikiweigher</span>" }),
      el(doc, "span", { class: "cx-spacer" }),
      iconBtn(doc, "min", t(lang, "minimize"), ICONS.minus),
      iconBtn(doc, "close", t(lang, "close"), ICONS.x)
    ]);
  }
  function reasonText(L, best) {
    if (best.words == null) return best.refs != null ? `${best.refs} ${t(L, "refsWord")}` : "";
    return `${fmtK(best.words)} ${t(L, "words")} \xB7 ${best.refs} ${t(L, "refsWord")}`;
  }
  function sourcedLine(doc, L, model, shown) {
    const bs = model.bestSourced;
    if (!bs || !(bs.refs > shown.refs)) return null;
    const text = `${nameOf(model, bs.lang)} \xB7 ${bs.refs}`;
    const target = bs.lang === model.current ? el(doc, "span", { class: "cx-sourced-link", text }, [tag(doc, L)]) : el(doc, "button", { class: "cx-sourced-link", "data-act": "open", "data-lang": bs.lang }, [
      el(doc, "span", { text }),
      el(doc, "span", { html: ICONS.external })
    ]);
    return el(doc, "div", { class: "cx-sourced" }, [
      el(doc, "span", { class: "cx-sourced-icon", html: ICONS.bookmark }),
      el(doc, "span", { class: "cx-sourced-label", text: t(L, "bestSourcedLabel") }),
      target
    ]);
  }
  function hero(doc, model) {
    const L = model.uiLang || model.current;
    const current = (model.ranked || []).find((r) => r.lang === model.current);
    const staying = model.verdict?.type === "stay" && current;
    const shown = staying || model.best;
    const top = shown.lang === model.best.lang;
    const sourced = sourcedLine(doc, L, model, shown);
    const name = nameOf(model, shown.lang);
    const own = ownName(model, shown.lang);
    const label = !top ? "nearBest" : sourced ? "bestOverall" : "bestBoth";
    const title = el(doc, "div", { class: "cx-best-title" }, [
      el(doc, "span", { class: "cx-best-name", text: name }),
      own.toLowerCase() === name.toLowerCase() ? null : el(doc, "span", { class: "cx-best-own", lang: shown.lang, text: own }),
      shown.badge ? badgeEl(doc, L, shown.badge) : null
    ]);
    const action = staying ? el(doc, "span", { class: "cx-now", html: ICONS.check + `<span>${t(L, "alreadyOpen")}</span>` }) : el(doc, "button", { class: "cx-open", "data-act": "open", "data-lang": shown.lang, html: t(L, "open") + " " + ICONS.external });
    const kids = [
      el(doc, "div", { class: "cx-best-label", text: t(L, label) }),
      el(doc, "div", { class: "cx-best-main" }, [title, action]),
      el(doc, "div", { class: "cx-best-reason", text: reasonText(L, shown) })
    ];
    if (!top) kids.push(el(doc, "div", { class: "cx-best-reason", text: t(L, "behindBest", { best: nameOf(model, model.best.lang) }) }));
    if (!staying && !reads(model, shown.lang)) {
      kids.push(el(doc, "button", { class: "cx-translate", "data-act": "translate", "data-lang": shown.lang, html: ICONS.translate + " " + t(L, "translate") }));
    }
    kids.push(sourced);
    return el(doc, "div", { class: "cx-best" }, kids);
  }
  function barWidths(ranked, weight = 0.5) {
    if (!ranked.length) return [];
    if (ranked[0].estimated) {
      const biggest = Math.max(...ranked.map((l) => l.size || 0)) || 1;
      return ranked.map((l) => 100 * (l.size || 0) / biggest);
    }
    const depth = (l) => l.depth ?? l.words;
    const mostDepth = Math.max(...ranked.map(depth)) || 1;
    const mostRefs = Math.max(...ranked.map((l) => l.refs)) || 1;
    const share = (l) => weight * depth(l) / mostDepth + (1 - weight) * l.refs / mostRefs;
    const first = ranked[0];
    const last = ranked[ranked.length - 1];
    const low = Math.min(1, share(last) / (share(first) || 1));
    const span = first.score - last.score || 1;
    return ranked.map((l) => 100 * (low + (1 - low) * (first.score === last.score ? 1 : (l.score - last.score) / span)));
  }
  function row(doc, model, l, width) {
    const L = model.uiLang || model.current;
    const isCur = l.lang === model.current;
    const name = nameOf(model, l.lang);
    const words = name.split(" ");
    const end = [doc.createTextNode(words.pop())];
    if (l.badge) end.push(badgeEl(doc, L, l.badge));
    if (isCur) end.push(tag(doc, L));
    const nameKids = [words.length ? doc.createTextNode(words.join(" ") + " ") : null, el(doc, "span", { class: "cx-keep" }, end)];
    const aria = `${name}${isCur ? " (" + t(L, "current") + ")" : ""}${l.estimated ? "" : `, ${l.words} ${t(L, "words")}, ${l.refs ?? 0} ${t(L, "refsWord")}`}${l.badge ? ", " + t(L, l.badge) : ""}`;
    return el(doc, "button", { class: isCur ? "cx-row cx-current" : "cx-row", "data-act": "lang", "data-lang": l.lang, title: ownName(model, l.lang), "aria-label": aria }, [
      el(doc, "span", { class: "cx-row-name" }, nameKids),
      el(doc, "span", { class: "cx-bar" }, [el(doc, "span", { class: "cx-bar-fill", style: `width:${width.toFixed(1)}%` })]),
      el(doc, "span", { class: "cx-num", text: l.estimated ? "\u2026" : fmtK(l.words) }),
      el(doc, "span", { class: "cx-num", text: l.estimated ? "\u2026" : String(l.refs ?? "-") })
    ]);
  }
  function list(doc, model) {
    const ranked = model.ranked || [];
    if (!ranked.length) return null;
    const L = model.uiLang || model.current;
    const widths = barWidths(ranked, model.settings?.weight);
    const head2 = el(doc, "div", { class: "cx-colhead" }, ["language", "overall", "colWords", "colRefs"].map((k) => el(doc, "span", { text: cap(t(L, k), L) })));
    return el(doc, "div", { class: "cx-rows" }, [head2, ...ranked.map((l, i) => row(doc, model, l, widths[i]))]);
  }
  var ERROR_KEY = { network: "errNetwork", timeout: "errTimeout", offline: "errOffline", unknown: "errUnknown" };
  function errorBlock(doc, model) {
    const L = model.uiLang || model.current;
    const key2 = ERROR_KEY[model.error && model.error.kind] || ERROR_KEY.unknown;
    return el(doc, "div", { class: "cx-error", role: "alert" }, [
      el(doc, "div", { class: "cx-error-head", html: ICONS.warn + "<span>" + t(L, "errorTitle") + "</span>" }),
      el(doc, "div", { class: "cx-error-msg", text: t(L, key2) }),
      el(doc, "div", { class: "cx-error-acts" }, [
        el(doc, "button", { class: "cx-error-btn cx-error-pri", "data-act": "retry", text: t(L, "retry") }),
        el(doc, "button", { class: "cx-error-btn", "data-act": "report", text: t(L, "reportBug") })
      ])
    ]);
  }
  function rateBanner(doc, model) {
    if (!model.ratePrompt || model.state !== "ready") return null;
    const L = model.uiLang || model.current;
    return el(doc, "div", { class: "cx-rate" }, [
      el(doc, "span", { class: "cx-rate-star", text: "\u2605" }),
      el(doc, "span", { class: "cx-rate-text" }, [el(doc, "b", { text: t(L, "enjoying") }), el(doc, "small", { text: t(L, "rateWhy") })]),
      el(doc, "button", { class: "cx-icon-btn cx-rate-x", "data-act": "rate-never", "aria-label": t(L, "noThanks"), html: ICONS.x }),
      el(doc, "span", { class: "cx-rate-acts" }, [
        el(doc, "button", { class: "cx-rate-btn cx-rate-pri", "data-act": "rate", text: t(L, "rateIt") }),
        el(doc, "button", { class: "cx-rate-btn", "data-act": "rate-later", text: t(L, "later") })
      ])
    ]);
  }
  function foot(doc, model) {
    const L = model.uiLang || model.current;
    const base = model.state === "estimated" ? t(L, "sharpening") : t(L, "metric");
    const note = model.total && model.total > 1 ? `${base} \xB7 ${t(L, "langsOf", { total: model.total })}` : base;
    return el(doc, "div", { class: "cx-foot" }, [
      el(doc, "span", { class: "cx-foot-note", text: note })
    ]);
  }
  function pill(doc, model) {
    const L = model.uiLang || model.current;
    const label = model.best ? nameOf(model, model.best.lang) : "\u2026";
    const theme = model.settings?.theme;
    const props = { class: "cx-pill", "data-act": "restore", "data-drag-handle": "1", style: `--cx-acc:${accentHex(model.settings?.accent)};--cx-ink:${accentInk(model.settings?.accent)}`, "aria-label": t(L, "openApp") };
    if (theme && theme !== "auto") props["data-theme"] = theme;
    return el(doc, "button", props, [
      el(doc, "span", { class: "cx-pill-logo", html: ICONS.logo }),
      el(doc, "span", { text: t(L, "best") + ": " + label }),
      el(doc, "span", { html: ICONS.chevronUp })
    ]);
  }
  function shell(doc, model, kids) {
    const L = model.uiLang || model.current;
    const theme = model.settings?.theme;
    const props = { class: "cx-card", dir: RTL.has(L) ? "rtl" : "ltr", role: "complementary", style: `--cx-acc:${accentHex(model.settings?.accent)};--cx-ink:${accentInk(model.settings?.accent)}`, "aria-label": t(L, "openApp") };
    if (theme && theme !== "auto") props["data-theme"] = theme;
    return el(doc, "div", props, kids);
  }
  function buildCard(doc, model, handlers = {}) {
    if (model.minimized) return pill(doc, model);
    const L = model.uiLang || model.current;
    if (model.state === "error") return shell(doc, model, [head(doc, L), errorBlock(doc, model), foot(doc, model)]);
    let heroEl;
    if (model.state === "ready") heroEl = hero(doc, model);
    else heroEl = el(doc, "div", { class: "cx-loading", text: model.state === "estimated" ? t(L, "ranking") : t(L, "finding") });
    return shell(doc, model, [head(doc, L), heroEl, list(doc, model), rateBanner(doc, model), foot(doc, model)]);
  }
  function bind(node, handlers) {
    node.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      e.preventDefault();
      handlers.onClose?.();
    });
    node.addEventListener("click", (e) => {
      const tgt = e.target.closest("[data-act]");
      if (!tgt) return;
      const act = tgt.getAttribute("data-act");
      const lang = tgt.getAttribute("data-lang");
      const map = {
        min: handlers.onMinimize,
        close: handlers.onClose,
        restore: handlers.onRestore,
        open: () => handlers.onOpen?.(lang),
        translate: () => handlers.onTranslate?.(lang),
        lang: () => handlers.onClickLang?.(lang),
        rate: handlers.onRate,
        "rate-later": handlers.onRateLater,
        "rate-never": handlers.onRateNever,
        retry: handlers.onRetry,
        report: handlers.onReport
      };
      const fn = map[act];
      if (fn) {
        e.preventDefault();
        fn();
      }
    });
  }
  function attachDrag(host, node, onMoved) {
    const handle = node.querySelector("[data-drag-handle]") || node;
    let dragging = false, startX = 0, startY = 0, startTop = 0, startLeft = 0, moved = false;
    handle.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".cx-icon-btn")) return;
      dragging = true;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      const rect = host.getBoundingClientRect();
      startTop = rect.top;
      startLeft = rect.left;
      handle.setPointerCapture(e.pointerId);
    });
    handle.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
      const rect = host.getBoundingClientRect();
      const maxTop = Math.max(0, window.innerHeight - rect.height);
      const maxLeft = Math.max(0, window.innerWidth - rect.width);
      const top = Math.min(maxTop, Math.max(0, startTop + dy));
      const left = Math.min(maxLeft, Math.max(0, startLeft + dx));
      host.style.top = top + "px";
      host.style.left = left + "px";
      host.style.right = "auto";
    });
    handle.addEventListener("pointerup", () => {
      if (!dragging) return;
      dragging = false;
      if (moved && onMoved) onMoved({ top: parseFloat(host.style.top), left: parseFloat(host.style.left) });
    });
    handle.addEventListener("click", (e) => {
      if (moved) {
        e.stopImmediatePropagation();
        moved = false;
      }
    });
  }
  function renderCard(host, model, handlers = {}) {
    const root = host.shadowRoot || host.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${STYLES}</style>`;
    const card = buildCard(document, model, handlers);
    attachDrag(host, card, handlers.onMoved);
    bind(card, handlers);
    root.appendChild(card);
  }

  var MAX = 400;
  var entries = [];
  var store = null;
  var timer = null;
  var RAW = {
    log: console.log.bind(console),
    info: console.info.bind(console),
    warn: console.warn.bind(console),
    error: console.error.bind(console)
  };
  var key = "wikiweigherDebug";
  function setStore(s) {
    store = s;
  }
  function setStatus(value) {
    try {
      if (typeof document !== "undefined" && document.documentElement) {
        document.documentElement.dataset.wikiweigherStatus = value;
      }
    } catch {
    }
  }
  function mirror() {
    if (!store || timer) return;
    timer = setTimeout(async () => {
      timer = null;
      try {
        await store.set({ [key]: entries.slice(-MAX) });
      } catch {
      }
    }, 400);
  }
  function record(level, args) {
    const msg = args.map((a) => {
      if (a instanceof Error) return a.stack || a.message;
      if (a && typeof a === "object") {
        try {
          return JSON.stringify(a);
        } catch {
          return String(a);
        }
      }
      return String(a);
    }).join(" ");
    entries.push({ t: Date.now(), level, msg });
    if (entries.length > MAX) entries.shift();
    try {
      (RAW[level] || RAW.log)("[wikiweigher]", msg);
    } catch {
    }
    mirror();
  }
  var debug = {
    log: (...a) => record("log", a),
    info: (...a) => record("info", a),
    warn: (...a) => record("warn", a),
    error: (...a) => record("error", a)
  };
  function patchConsole(tag2) {
    for (const level of ["error", "warn"]) {
      const orig = console[level];
      if (!orig || orig.__wwPatched) continue;
      const wrapped = function(...args) {
        try {
          record(level, [tag2 ? `[${tag2}]` : "", ...args].filter(Boolean));
        } catch {
        }
        return orig.apply(console, args);
      };
      wrapped.__wwPatched = true;
      console[level] = wrapped;
    }
  }
  function extensionFrames(stack) {
    return String(stack).split("\n").filter((line) => !/https?:\/\//.test(line) || line.includes("chrome-extension://")).join("\n");
  }
  function install(tag2 = "") {
    const g = typeof self !== "undefined" ? self : typeof window !== "undefined" ? window : null;
    if (!g || !g.addEventListener) return;
    patchConsole(tag2);
    g.addEventListener("error", (e) => {
      record("error", [
        tag2 ? `[${tag2}]` : "window.onerror",
        e.message || String(e),
        `${String(e.filename || "").startsWith("chrome-extension://") ? e.filename : "(page)"}:${e.lineno || ""}`,
        e.error && e.error.stack ? extensionFrames(e.error.stack) : ""
      ]);
    });
    g.addEventListener("unhandledrejection", (e) => {
      const r = e.reason;
      record("error", [
        tag2 ? `[${tag2}] unhandledrejection` : "unhandledrejection",
        r && r.stack ? r.stack : String(r)
      ]);
    });
    g.addEventListener("securitypolicyviolation", (e) => {
      record("error", [
        "CSP refused",
        e.violatedDirective || "",
        String(e.blockedURI || "").slice(0, 160),
        e.sourceFile ? `at ${e.sourceFile}:${e.lineNumber || ""}` : ""
      ]);
    });
  }

  var BADGE = { Q17437796: "featured", Q17437798: "good" };
  function wikidataIdUrl(lang, title) {
    return `https://${hostOf(lang)}/w/api.php?action=query&prop=pageprops&ppprop=wikibase_item&redirects=1&format=json&maxlag=5&origin=*&titles=${encodeURIComponent(title)}`;
  }
  function entitiesUrl(qid) {
    return `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(qid)}&props=sitelinks&format=json&origin=*`;
  }
  function dbnameFor(site) {
    return site.split(".")[0].replace(/-/g, "_") + "wiki";
  }
  async function getQualityBadges(lang, title, deps = {}) {
    const fetchJson2 = deps.fetchJson || fetchJson;
    const j = await fetchJson2(wikidataIdUrl(lang, title));
    const page = Object.values(j?.query?.pages || {})[0];
    const qid = page?.pageprops?.wikibase_item;
    if (!qid) return {};
    const j2 = await fetchJson2(entitiesUrl(qid));
    const links = j2?.entities?.[qid]?.sitelinks || {};
    const out = {};
    for (const [dbname, link] of Object.entries(links)) {
      const badge = (link.badges || []).map((b) => BADGE[b]).find(Boolean);
      if (badge) out[dbname] = badge;
    }
    return out;
  }

  var STORE_ID = "liepeplciapidcddoaihbemdhgijceja";
  var AMO_SLUG = "wikiweigher";
  var RATE_DEFAULTS = { runs: 0, first: 0, asks: 0, after: 0, done: false };
  var DAY = 864e5;
  var FIRST_RUNS = 10;
  var FIRST_DAYS = 10;
  var GAP_DAYS = 30;
  var QUIET_DAYS = 7;
  var MAX_ASKS = 3;
  function num(v2, fb) {
    return typeof v2 === "number" && isFinite(v2) ? v2 : fb;
  }
  function recordRun(r, now = Date.now()) {
    const first = num(r.first, 0);
    return {
      runs: num(r.runs, 0) + 1,
      first: first > 0 && first <= now ? first : now,
      asks: num(r.asks, 0),
      after: Math.min(num(r.after, 0), now + GAP_DAYS * DAY),
      done: r.done === true
    };
  }
  function published(gecko2 = false) {
    return gecko2 ? AMO_SLUG.length > 0 : STORE_ID.length > 0;
  }
  function shouldPrompt(r, storeReady = published(), now = Date.now()) {
    if (!storeReady || r.done || num(r.asks, 0) >= MAX_ASKS) return false;
    return num(r.runs, 0) >= FIRST_RUNS && num(r.first, now) <= now - FIRST_DAYS * DAY && num(r.after, 0) <= now;
  }
  function asked(r, now = Date.now()) {
    return { ...r, asks: num(r.asks, 0) + 1, after: now + GAP_DAYS * DAY };
  }
  function quiet(r, now = Date.now(), days = QUIET_DAYS) {
    return { ...r, after: Math.max(num(r.after, 0), now + days * DAY) };
  }
  function never(r) {
    return { ...r, done: true };
  }
  function rated(r) {
    return { ...r, done: true };
  }
  function reviewsUrl(gecko2 = false) {
    if (!published(gecko2)) return "";
    return gecko2 ? "https://addons.mozilla.org/firefox/addon/" + AMO_SLUG + "/reviews/" : "https://chromewebstore.google.com/detail/" + STORE_ID + "/reviews";
  }
  async function getRate(store3) {
    const obj = await store3.get("wikiweigherRate");
    return { ...RATE_DEFAULTS, ...obj?.wikiweigherRate || {} };
  }
  async function setRate(r, store3) {
    await store3.set({ wikiweigherRate: r });
    return r;
  }

  var UA_BRANDS = [
    [/\bEdg(?:e|A|iOS)?\/(\d+)/, "Edge"],
    [/\bOPR\/(\d+)/, "Opera"],
    [/\bVivaldi\/(\d+)/, "Vivaldi"],
    [/\bFirefox\/(\d+)/, "Firefox"],
    [/\bChrome\/(\d+)/, "Chrome"],
    [/\bVersion\/(\d+).*\bSafari\//, "Safari"]
  ];
  function shortUA(ua) {
    if (typeof ua !== "string") return "unknown";
    for (const [re, name] of UA_BRANDS) {
      const m = re.exec(ua);
      if (m) return name + " " + m[1];
    }
    return "unknown";
  }
  function browserLabel(nav) {
    const brands = nav && nav.userAgentData && nav.userAgentData.brands;
    if (Array.isArray(brands)) {
      const real = brands.find((b) => b && typeof b.brand === "string" && !/not[.:/ ]?a[.:/ ]?brand/i.test(b.brand));
      if (real) return `${real.brand} ${String(real.version || "").split(".")[0]}`.trim();
    }
    return shortUA(nav && nav.userAgent);
  }
  function osLabel(nav) {
    const platform = nav && (nav.userAgentData && nav.userAgentData.platform || nav.platform);
    return typeof platform === "string" && platform ? platform : "unknown";
  }
  function diffFromDefaults(settings) {
    const out = {};
    if (!settings || typeof settings !== "object") return out;
    for (const key2 of Object.keys(DEFAULTS)) {
      if (!(key2 in settings)) continue;
      if (JSON.stringify(settings[key2]) === JSON.stringify(DEFAULTS[key2])) continue;
      out[key2] = settings[key2];
    }
    return out;
  }

  var ext = globalThis.browser ?? globalThis.chrome;
  var gecko = String(ext?.runtime?.getURL?.("") || "").startsWith("moz-extension://");

  var TTL = 7 * 24 * 60 * 60 * 1e3;
  var RUN_TIMEOUT = 45e3;
  var CANDIDATE_CAP = 50;
  var MAJOR = ["en", "de", "fr", "es", "ja", "ru", "it", "zh", "pt", "fa", "ar", "pl", "nl", "uk", "sv", "vi", "id", "ko", "tr", "fi", "cs", "hu", "ca", "sr", "ro", "nb", "he", "bg", "da", "simple", "el", "hi", "th", "eu", "sk", "et", "be", "ml", "la", "ur", "hr", "lt", "sl", "az"];
  var HOST_ID = "wikiweigher-host";
  var store2 = typeof ext !== "undefined" && ext.storage && ext.storage.local || null;
  var MANIFEST = typeof ext !== "undefined" && ext.runtime && ext.runtime.getManifest ? ext.runtime.getManifest() : { version: "?" };
  install();
  setStore(store2);
  debug.info("boot", "v" + MANIFEST.version, typeof location !== "undefined" ? location.hostname : "");
  function snapSettings(s) {
    return diffFromDefaults(s);
  }
  function persistDiag(d) {
    if (d && d.phase) setStatus(d.errorKind ? "error:" + d.errorKind : d.phase);
    if (!store2) return;
    const base = { v: MANIFEST.version, ts: Date.now(), host: location.hostname, browser: browserLabel(navigator), os: osLabel(navigator) };
    store2.set({ wikiweigherDiag: { ...base, ...d } }).catch(() => {
    });
    if (d.phase !== "not-an-article") saveRun(d.phase, d);
    if (d.phase === "error") getRate(store2).then((r) => setRate(quiet(r), store2)).catch(() => {
    });
  }
  function saveRun(phase, { errorKind, message, ms, total, candidates } = {}) {
    step(errorKind ? "error " + errorKind : phase);
    const state = live?.state;
    const box = document.getElementById(HOST_ID)?.getBoundingClientRect();
    const known = state && Object.keys(state.exact);
    save({
      phase,
      errorKind,
      message,
      ms,
      total,
      candidates,
      measured: known,
      missing: phase === "ready" ? wanted.filter((l) => !known.includes(l)) : void 0,
      cached: fromCache,
      view: {
        w: innerWidth,
        h: innerHeight,
        zoom: devicePixelRatio,
        online: navigator.onLine,
        visible: document.visibilityState === "visible",
        skin: [...document.body.classList].find((c) => /^skin-(?!-|theme)/.test(c)),
        dir: document.documentElement.dir || "ltr",
        minimized: state?.minimized,
        cardLanguage: state?.uiLang,
        card: box && [box.left, box.top, box.width, box.height].map(Math.round)
      }
    }, store2);
  }
  function mountHost(position) {
    let host = document.getElementById(HOST_ID);
    if (host) return host;
    host = document.createElement("div");
    host.id = HOST_ID;
    host.style.cssText = "position:fixed;z-index:2147483000;";
    document.body.appendChild(host);
    home = position;
    return host;
  }
  var home = null;
  function defaultTop() {
    const button = document.getElementById("p-lang-btn")?.getBoundingClientRect();
    const below = button && button.width && button.top + scrollY < innerHeight / 2 ? button.bottom + scrollY + 8 : 0;
    return Math.max(90, below);
  }
  function place(host) {
    const { width, height } = host.getBoundingClientRect();
    const page = { width: document.documentElement.clientWidth, height: innerHeight };
    const want = home || { top: defaultTop(), left: page.width - width - 16 };
    const { top, left } = placeIn(want, page, { width, height });
    host.style.top = top + "px";
    host.style.left = left + "px";
  }
  var replace = () => {
    const host = document.getElementById(HOST_ID);
    if (host) place(host);
  };
  addEventListener("resize", replace);
  new ResizeObserver(replace).observe(document.getElementById("siteNotice") || document.body);
  function entryOf(state, lang) {
    return state.langs.find((l) => l.lang === lang) || {};
  }
  function articleUrl(site, title) {
    return `https://${site}/wiki/${encodeURIComponent((title || "").replace(/ /g, "_"))}`;
  }
  function draw(host, state, handlers) {
    const model = buildModel(state);
    model.ratePrompt = state.ratePrompt;
    renderCard(host, model, handlers);
    place(host);
  }
  async function analyze(lang, site, title) {
    const key2 = `x2:${lang}:${title}`;
    if (store2) {
      const cached = await getCached(key2, store2);
      if (cached) {
        fromCache++;
        return cached;
      }
    }
    const r = await getExact(site, title);
    if (r && store2) await setCached(key2, r, TTL, store2);
    return r;
  }
  function makeHandlers(host, state) {
    const handlers = {
      onOpen: (lang) => {
        debug.info("click open " + lang);
        const e = entryOf(state, lang);
        window.open(articleUrl(e.site, e.title), "_blank", "noopener");
      },
      onTranslate: (lang) => {
        debug.info("click translate " + lang);
        const e = entryOf(state, lang);
        const url = articleUrl(e.site, e.title);
        window.open(`https://translate.google.com/translate?sl=auto&tl=${translateTo(state.settings.languagesIRead, state.current)}&u=${encodeURIComponent(url)}`, "_blank", "noopener");
      },
      onMinimize: () => {
        debug.info("click minimize");
        state.minimized = true;
        if (store2) setLayout({ startMinimized: true }, store2);
        draw(host, state, handlers);
      },
      onRestore: () => {
        debug.info("click restore");
        state.minimized = false;
        if (store2) setLayout({ startMinimized: false }, store2);
        draw(host, state, handlers);
      },
      onClose: () => {
        debug.info("click close");
        host.remove();
      },
      onMoved: (pos) => {
        debug.info("moved to " + Math.round(pos.left) + "," + Math.round(pos.top));
        home = { ...pos, w: document.documentElement.clientWidth };
        if (store2) setLayout({ position: home }, store2);
      },
      onClickLang: async (lang) => {
        if (state.exact[lang]) {
          handlers.onOpen(lang);
          return;
        }
        const e = entryOf(state, lang);
        const r = await analyze(lang, e.site, e.title);
        if (r) {
          state.exact[lang] = r;
          draw(host, state, handlers);
        }
      },
      onRetry: () => {
        debug.info("click retry");
        run2().catch((e) => debug.error("retry crashed", e));
      },
      onReport: () => {
        try {
          ext.runtime.sendMessage({ type: "open-support" });
        } catch (e) {
          debug.error("report open failed", e);
        }
      },
      onRate: async () => {
        const url = reviewsUrl(gecko);
        if (url) window.open(url, "_blank", "noopener");
        state.ratePrompt = false;
        draw(host, state, handlers);
        if (store2) await setRate(rated(await getRate(store2)), store2);
      },
      onRateLater: () => {
        state.ratePrompt = false;
        draw(host, state, handlers);
      },
      onRateNever: async () => {
        state.ratePrompt = false;
        draw(host, state, handlers);
        if (store2) await setRate(never(await getRate(store2)), store2);
      }
    };
    return handlers;
  }
  function pickCandidates(langs, current, reads2) {
    const have = new Set(langs.map((l) => l.lang));
    const order = [];
    const add = (c) => {
      if (have.has(c) && !order.includes(c)) order.push(c);
    };
    add(current);
    for (const c of reads2 || []) add(c);
    for (const c of MAJOR) add(c);
    for (const l of langs) add(l.lang);
    return order.slice(0, CANDIDATE_CAP).map((c) => langs.find((l) => l.lang === c));
  }
  var wanted = [];
  var fromCache = 0;
  var running = false;
  var pending = false;
  var lastRunKey = "";
  var lastDrawKey = "";
  var live = null;
  var watchdog = null;
  function clearWatchdog() {
    if (watchdog) {
      clearTimeout(watchdog);
      watchdog = null;
    }
  }
  function armWatchdog(host, state, handlers, ctx, settings, started) {
    clearWatchdog();
    watchdog = setTimeout(() => {
      watchdog = null;
      if (state.state === "ready" || state.state === "error") return;
      if (!document.getElementById(HOST_ID)) return;
      state.state = "error";
      state.error = { kind: "timeout" };
      draw(host, state, handlers);
      debug.error("run timed out after " + RUN_TIMEOUT + "ms");
      persistDiag({ phase: "error", errorKind: "timeout", lang: ctx.lang, title: ctx.title, settings: snapSettings(settings), ms: Date.now() - started });
    }, RUN_TIMEOUT);
  }
  var migrated = false;
  async function ensureMigrated() {
    if (migrated || !store2) return;
    migrated = true;
    await migrate(store2);
  }
  function runKeyOf(s) {
    return [s.enabled, s.analyze, s.cardLang, (s.languagesIRead || []).join(",")].join("|");
  }
  function drawKeyOf(s) {
    return [s.weight, s.theme, s.accent].join("|");
  }
  async function run2() {
    if (running) {
      pending = true;
      return;
    }
    running = true;
    try {
      do {
        pending = false;
        try {
          await runInner();
        } catch (e) {
          clearWatchdog();
          debug.error("run crashed", e);
          if (live && document.getElementById(HOST_ID)) {
            live.state.state = "error";
            live.state.error = { kind: "unknown" };
            draw(live.host, live.state, live.handlers);
            const at = getContext(location, document);
            persistDiag({ phase: "error", errorKind: "unknown", lang: at?.lang, title: at?.title, message: String(e && e.message || e).slice(0, 300) });
          }
        }
      } while (pending);
    } finally {
      running = false;
    }
  }
  async function runInner() {
    const started = Date.now();
    const ctx = getContext(location, document);
    debug.info("context", ctx ? ctx.lang : "not an article");
    if (!ctx) {
      persistDiag({ phase: "not-an-article", page: [...document.body.classList].filter((c) => /^(ns-|action-)/.test(c)).join(" ") });
      return;
    }
    begin({ v: MANIFEST.version, lang: ctx.lang });
    wanted = [];
    fromCache = 0;
    await ensureMigrated();
    const settings = await getSettings(store2);
    const layout2 = await getLayout(store2);
    lastRunKey = runKeyOf(settings);
    lastDrawKey = drawKeyOf(settings);
    if (!settings.languagesIRead || !settings.languagesIRead.length) settings.languagesIRead = browserLangs();
    debug.info("settings enabled=" + settings.enabled + " weight=" + settings.weight + " analyze=" + settings.analyze);
    if (!settings.enabled) {
      persistDiag({ phase: "disabled", lang: ctx.lang, title: ctx.title, settings: snapSettings(settings) });
      return;
    }
    const state = {
      current: ctx.lang,
      uiLang: cardLanguage(settings.cardLang, browserLangs()),
      settings,
      minimized: layout2.startMinimized,
      langs: [],
      sizes: {},
      exact: {},
      state: "loading"
    };
    const host = mountHost(layout2.position);
    const handlers = makeHandlers(host, state);
    live = { host, state, handlers };
    setStatus("loading");
    draw(host, state, handlers);
    saveRun("started");
    const fail = (rawKind, note) => {
      const kind = rawKind === "network" && typeof navigator !== "undefined" && navigator.onLine === false ? "offline" : rawKind;
      clearWatchdog();
      state.state = "error";
      state.error = { kind };
      draw(host, state, handlers);
      debug.error("run failed kind=" + kind + (note ? " " + note : ""));
      persistDiag({ phase: "error", errorKind: kind, lang: ctx.lang, title: ctx.title, settings: snapSettings(settings), ms: Date.now() - started });
    };
    armWatchdog(host, state, handlers, ctx, settings, started);
    const allLangs = await getLanguages(ctx.lang, ctx.title, { uiLang: state.uiLang });
    if (allLangs === null) {
      fail("network", "langlinks unreachable");
      return;
    }
    debug.info("languages found=" + allLangs.length);
    step("languages");
    if (allLangs.length < 2) {
      clearWatchdog();
      host.remove();
      persistDiag({ phase: "too-few-languages", lang: ctx.lang, title: ctx.title, total: allLangs.length, settings: snapSettings(settings) });
      return;
    }
    if (typeof location !== "undefined" && allLangs[0]) allLangs[0].site = location.hostname;
    const badges = await getQualityBadges(ctx.lang, allLangs[0].title);
    for (const l of allLangs) l.badge = badges[dbnameFor(l.site)] || null;
    debug.info("badges=" + Object.keys(badges).length);
    step("badges");
    const candidates = pickCandidates(allLangs, state.current, settings.languagesIRead);
    debug.info("candidates=" + candidates.length + " of " + allLangs.length);
    state.langs = candidates;
    state.total = allLangs.length;
    state.state = "estimated";
    setStatus("estimated");
    draw(host, state, handlers);
    const sizes = await pool(candidates, 6, async (l) => [l.lang, await getQuickSize(l.site, l.title)]);
    for (const [lang, size] of sizes) state.sizes[lang] = size;
    debug.info("sizes done");
    step("sizes");
    draw(host, state, handlers);
    const N = Math.max(1, Math.min(settings.analyze || 12, candidates.length));
    const top = [...candidates].sort((a, b) => (state.sizes[b.lang] || 0) - (state.sizes[a.lang] || 0)).slice(0, N);
    if (!top.some((l) => l.lang === state.current)) {
      const cur = candidates.find((l) => l.lang === state.current);
      if (cur) {
        top.pop();
        top.push(cur);
      }
    }
    wanted = top.map((l) => l.lang);
    await pool(top, 4, async (l) => {
      const r = await analyze(l.lang, l.site, l.title);
      if (r) state.exact[l.lang] = r;
    });
    if (!Object.keys(state.exact).length) {
      fail("network", "no article could be analyzed");
      return;
    }
    clearWatchdog();
    state.state = "ready";
    debug.info("exact done=" + Object.keys(state.exact).length + " ready");
    if (store2) {
      const r = recordRun(await getRate(store2));
      state.ratePrompt = !state.minimized && document.visibilityState === "visible" && shouldPrompt(r, published(gecko));
      await setRate(state.ratePrompt ? asked(r) : r, store2);
    }
    draw(host, state, handlers);
    const model = buildModel(state);
    persistDiag({
      phase: "ready",
      lang: ctx.lang,
      title: ctx.title,
      settings: snapSettings(settings),
      total: state.total,
      candidates: candidates.length,
      analyzedCount: Object.keys(state.exact).length,
      analyzed: candidates.filter((l) => state.exact[l.lang]).map((l) => ({ lang: l.lang, site: l.site, words: state.exact[l.lang].words, refs: state.exact[l.lang].refs, badge: l.badge || null })),
      best: model.best ? { lang: model.best.lang, words: model.best.words, refs: model.best.refs } : null,
      bestSourced: model.bestSourced ? { lang: model.bestSourced.lang, refs: model.bestSourced.refs } : null,
      verdict: model.verdict ? model.verdict.type : null,
      ms: Date.now() - started
    });
  }
  function watchSettings() {
    if (!store2 || typeof ext === "undefined" || !ext.storage || !ext.storage.onChanged) return;
    ext.storage.onChanged.addListener((changes, area) => {
      if (area !== "local" || !changes.settings) return;
      const s = changes.settings.newValue || {};
      const old = changes.settings.oldValue || {};
      const host = document.getElementById(HOST_ID);
      const rk = runKeyOf(s);
      const dk = drawKeyOf(s);
      if (s.enabled === false) {
        if (host) host.remove();
        lastRunKey = rk;
        lastDrawKey = dk;
        return;
      }
      const reEnabled = old.enabled === false;
      if (!host && !reEnabled) {
        lastRunKey = rk;
        lastDrawKey = dk;
        return;
      }
      if (rk !== lastRunKey || reEnabled || !live) {
        lastRunKey = rk;
        lastDrawKey = dk;
        run2().catch((e) => debug.error("reapply crashed", e));
        return;
      }
      if (dk === lastDrawKey) return;
      lastDrawKey = dk;
      const next = { ...s };
      if (!next.languagesIRead || !next.languagesIRead.length) next.languagesIRead = browserLangs();
      live.state.settings = next;
      draw(live.host, live.state, live.handlers);
    });
  }
  function init() {
    run2().catch((e) => debug.error("run crashed", e));
  }
  watchSettings();
  init();
})();
