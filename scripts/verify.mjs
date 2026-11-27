import assert from 'node:assert/strict';
import {readFile, stat} from 'node:fs/promises';
import {audioItems} from '../js/audio.js';
const read = async path => JSON.parse(await readFile(new URL('../' + path, import.meta.url), 'utf8'));
const names = ['sounds', 'dialogues', 'words', 'reading'];
const corpus = Object.fromEntries(await Promise.all(names.map(async name => [name, await read('data/' + name + '.json')])));
const {sounds, dialogues, words, reading} = corpus;
assert.equal(sounds.alphabet.length, 29);
assert.equal(sounds.tones.length, 6);
assert.equal(new Set(sounds.alphabet.map(row => row[0])).size, 29);
const units = [...dialogues, ...words, ...reading];
assert.equal(new Set(units.map(unit => unit.id)).size, units.length);
for (const unit of units) {
  assert.match(unit.level, /^A[12]$/);
  assert(unit.title && unit.rows.length);
  for (const row of unit.rows) assert(row.length === 2 && row.every(Boolean), unit.id);
}
for (const [prompt, choices, correct, explanation] of [...sounds.quiz, ...units.flatMap(unit => unit.quiz || [])]) {
  assert(prompt && explanation);
  assert.equal(new Set(choices).size, choices.length);
  assert(choices[correct]);
}
const manifest = await read('audio/manifest.json');
const targets = new Set(audioItems(corpus));
for (const [text, file] of Object.entries(manifest)) {
  assert(text && text.normalize('NFC') === text);
  assert.match(file, /^[0-9a-f]{24}\.mp3$/);
  assert((await stat(new URL('../audio/' + file, import.meta.url))).size > 0, file);
}
console.log(`已验证 ${dialogues.length} 组会话、${words.flatMap(unit => unit.rows).length} 条词汇与短语、${reading.length} 篇阅读、${targets.size} 条语音素材。`);
