import { validatorFor } from './schema.js';

export const LAYOUT_KEY = 'wikiweigherLayout';

export const LAYOUT_SCHEMA = {
  position: { type: 'point', def: null },
  startMinimized: { type: 'boolean', def: false }
};

const v = validatorFor(LAYOUT_SCHEMA);

export const LAYOUT_DEFAULTS = v.DEFAULTS;

export function placeIn(pos, page, card) {
  const onRight = pos.w && pos.left + card.width / 2 > pos.w / 2;
  const left = onRight ? pos.left + page.width - pos.w : pos.left;
  const fit = (value, room, size) => Math.max(8, Math.min(value, room - size - 8));
  return { top: fit(pos.top, page.height, card.height), left: fit(left, page.width, card.width) };
}

export async function getLayout(store) {
  let raw = null;
  try {
    raw = (await store.get(LAYOUT_KEY))?.[LAYOUT_KEY];
  } catch {
    raw = null;
  }
  return v.validateAll(raw);
}

export async function setLayout(patch, store) {
  const next = v.validateAll({ ...(await getLayout(store)), ...(patch || {}) });
  try {
    await store.set({ [LAYOUT_KEY]: next });
  } catch {
    return next;
  }
  return next;
}
