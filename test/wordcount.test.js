import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countWords, UNSPACED_FACTOR } from '../src/core/wordcount.js';

test('latin counts whitespace tokens', () => {
  assert.equal(countWords('the quick brown fox'), 4);
});

test('collapses extra whitespace and newlines', () => {
  assert.equal(countWords('  a\n\n b   c '), 3);
});

test('korean counts by spaces not syllables', () => {
  assert.equal(countWords('대한민국 서울 특별시'), 3);
});

test('cjk han and kana counted at half weight', () => {
  assert.equal(countWords('東京'), 1);
  assert.equal(countWords('東京都は'), 2);
});

test('mixed scripts add latin tokens plus scaled cjk', () => {
  assert.equal(countWords('Tokyo 東京 metropolis'), 3);
});

test('empty or nullish is zero', () => {
  assert.equal(countWords(''), 0);
  assert.equal(countWords(null), 0);
});

test('scripts written without spaces are counted by letters, the same in every browser', () => {
  assert.equal(countWords('กรุงเทพมหานครเป็นเมืองหลวงของประเทศไทย'), 8);
  assert.equal(countWords('กรุงเทพ Bangkok 2024'), 3);
  for (const text of ['ພາສາລາວເປັນພາສາ', 'ភាសាខ្មែរជាភាសា', 'မြန်မာဘာသာစကား']) assert.equal(countWords(text), Math.round([...text].length * UNSPACED_FACTOR), text);
});

test('the Ethiopic word mark separates words', () => {
  assert.equal(countWords('የሰው፡ልጅ፡ሁሉ'), 3);
});

test('Tibetan and Dzongkha are counted by syllable, two to a word', () => {
  assert.equal(countWords('བོད་ཡིག་སློབ་སྦྱོང་།'), 2);
  assert.equal(countWords('བོད་ཡིག་སློབ་སྦྱོང་། hello world'), 4);
});
