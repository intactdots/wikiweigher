export const CJK_FACTOR = 0.5;
export const UNSPACED_FACTOR = 0.2;

const CJK = new RegExp('[\\u3400-\\u4DBF\\u4E00-\\u9FFF\\uF900-\\uFAFF\\u3040-\\u30FF]', 'g');
const TIBETAN = new RegExp('[\\u0F00\\u0F20-\\u0F33\\u0F40-\\u0FBC]+', 'g');
const TIBETAN_MARKS = new RegExp('[\\u0F00-\\u0FFF]+', 'g');
const UNSPACED = new RegExp('[\\u0E00-\\u0EFF\\u1000-\\u109F\\u1780-\\u17FF]', 'g');
const ETHIOPIC_MARKS = new RegExp('[\\u1361-\\u1368]+', 'g');

export function countWords(text) {
  if (!text) return 0;
  const cjk = (text.match(CJK) || []).length;
  const syllables = (text.match(TIBETAN) || []).length;
  const unspaced = (text.match(UNSPACED) || []).length;
  const spaced = text.replace(CJK, ' ').replace(TIBETAN_MARKS, ' ').replace(UNSPACED, ' ').replace(ETHIOPIC_MARKS, ' ');
  return (spaced.match(/\S+/g) || []).length + Math.round((cjk + syllables) * CJK_FACTOR + unspaced * UNSPACED_FACTOR);
}
