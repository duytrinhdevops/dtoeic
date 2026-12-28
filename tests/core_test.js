import assert from 'node:assert/strict';
import { createStore } from '../js/store.js';
import { pickVoice } from '../js/speech.js';
import { splitSentence, gapWord } from '../js/games/typed.js';
import { findUsage, checkSentence, createSentenceBook } from '../js/sentences.js';
import readings from '../data/readings.js';
import pack1 from '../data/pack1.js';
import pack2 from '../data/pack2.js';
import pack3 from '../data/pack3.js';
import pack4 from '../data/pack4.js';
import pack5 from '../data/pack5.js';

const STORAGE_KEY = 'toeic-quest-progress';
const DAY = 24 * 60 * 60 * 1000;

function fakeStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
  };
}

function clockAt(timestamp) {
  const clock = () => clock.value;
  clock.value = timestamp;
  return clock;
}

const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

test('own sentences accept inflected words and keep what was saved', () => {
  assert.equal(findUsage('We negotiated a better price.', 'negotiate')[1], 'negotiated');
  assert.equal(findUsage('He is dining out.', 'dine')[1], 'dining');
  assert.equal(findUsage('Please check in before noon.', 'check-in')[1], 'check in');
  assert.equal(findUsage('Both diagnoses were correct.', 'diagnosis')[1], 'diagnoses');
  assert.equal(findUsage('They will renegotiate it.', 'negotiate'), null);
  assert.equal(checkSentence('We negotiate the price.', 'negotiate').errors.length, 0);
  assert.equal(checkSentence('Negotiate now', 'negotiate').errors.length, 1);
  assert.equal(checkSentence('I like this price.', 'negotiate').errors.length, 1);
  const storage = fakeStorage();
  assert.equal(createSentenceBook(storage).save('1:negotiate', ' We negotiate daily here. ', 'x'), true);
  assert.equal(createSentenceBook(storage).get('1:negotiate').en, 'We negotiate daily here.');
  assert.equal(createSentenceBook(fakeStorage({ 'toeic-quest-sentences': 'hỏng' })).ids().length, 0);
});

test('every reading topic has five translated passages that use all its words', () => {
  const topics = [...pack1, ...pack2, ...pack3, ...pack4, ...pack5];
  assert.equal(Object.keys(readings).length, topics.length);
  for (const [id, passages] of Object.entries(readings)) {
    assert.equal(passages.length, 5, `topic ${id}`);
    for (const passage of passages) assert.ok(passage.title && passage.titleVi && passage.en && passage.vi);
    const text = passages.map((passage) => passage.en).join(' ');
    const words = topics.find((topic) => topic.id === Number(id)).words;
    assert.deepEqual(words.filter((word) => !findUsage(text, word.w)).map((word) => word.w), [], `topic ${id}`);
  }
});

test('typed games blank whole words only and keep the first letter', () => {
  assert.deepEqual(splitSentence('Order now, then check the order.', 'order'), ['', ' now, then check the ', '.']);
  assert.deepEqual(splitSentence('A border and a re-order.', 'order'), ['A border and a re-order.']);
  assert.equal(gapWord('audit'), 'a _ d _ t');
  assert.equal(gapWord('audit', 3), 'a u _ i t');
  assert.equal(gapWord('audit', 0), 'a _ _ _ _');
});

test('pickVoice chooses a real English voice', () => {
  const vi = { name: 'Linh', lang: 'vi-VN' };
  const albert = { name: 'Albert', lang: 'en-US' };
  const daniel = { name: 'Daniel', lang: 'en-GB' };
  const android = { name: 'English United States', lang: 'en_US' };
  const samantha = { name: 'Samantha', lang: 'en-US' };
  assert.equal(pickVoice([vi]), null);
  assert.equal(pickVoice([]), null);
  assert.equal(pickVoice(undefined), null);
  assert.equal(pickVoice([vi, albert, daniel, android]), android);
  assert.equal(pickVoice([albert, android, samantha]), samantha);
  assert.equal(pickVoice([albert, daniel]), daniel);
});

test('missing storage starts fresh and reset clears progress', () => {
  const storage = fakeStorage();
  const clock = clockAt(Date.UTC(2025, 0, 10, 12));
  const store = createStore(storage, clock);

  assert.deepEqual(store.get(), { xp: 0, streak: 0, lastDay: '', words: {} });
  store.record('1:agreement', true);
  store.addXp(20);
  assert.equal(store.get().xp, 20);
  assert.equal(store.get().streak, 1);
  assert.equal(store.get().words['1:agreement'].box, 1);

  store.reset();
  assert.deepEqual(store.get(), { xp: 0, streak: 0, lastDay: '', words: {} });
  assert.deepEqual(JSON.parse(storage.getItem(STORAGE_KEY)), {
    xp: 0,
    streak: 0,
    lastDay: '',
    words: {},
  });
});

test('Leitner box rises, caps at five, and resets on a wrong answer', () => {
  const storage = fakeStorage();
  const now = Date.UTC(2025, 0, 10, 12);
  const clock = clockAt(now);
  const store = createStore(storage, clock);

  store.record('1:agreement', true);
  assert.deepEqual(store.get().words['1:agreement'], {
    right: 1,
    wrong: 0,
    box: 1,
    due: now + DAY,
  });

  for (let index = 0; index < 6; index += 1) store.record('1:agreement', true);
  assert.equal(store.get().words['1:agreement'].box, 5);
  assert.equal(store.get().words['1:agreement'].right, 7);
  assert.equal(store.get().words['1:agreement'].due, now + 14 * DAY);

  store.record('1:agreement', false);
  assert.deepEqual(store.get().words['1:agreement'], {
    right: 7,
    wrong: 1,
    box: 0,
    due: now,
  });
});

test('due words are seen, due, most overdue first, and limited', () => {
  const storage = fakeStorage();
  const clock = clockAt(Date.UTC(2025, 0, 10, 12));
  const store = createStore(storage, clock);
  const allWords = [
    { id: '1:a' },
    { id: '1:b' },
    { id: '1:c' },
    { id: '1:d' },
    { id: '1:unseen' },
  ];

  store.record('1:a', false);
  store.record('1:b', true);
  clock.value += 2 * DAY;
  store.record('1:c', false);
  clock.value += DAY;

  assert.deepEqual(
    store.dueWords(allWords, 12).map((word) => word.id),
    ['1:a', '1:b', '1:c'],
  );
  assert.deepEqual(
    store.dueWords(allWords, 2).map((word) => word.id),
    ['1:a', '1:b'],
  );
  assert.deepEqual(store.dueWords(allWords, 0), []);
});

test('streak counts consecutive calendar days with at least one record', () => {
  const storage = fakeStorage();
  const clock = clockAt(Date.UTC(2025, 0, 10, 12));
  const store = createStore(storage, clock);

  store.record('1:a', true);
  store.record('1:b', true);
  assert.equal(store.get().streak, 1);

  clock.value += DAY;
  const reloaded = createStore(storage, clock);
  reloaded.record('1:c', true);
  assert.equal(reloaded.get().streak, 2);
  reloaded.record('1:d', true);
  assert.equal(reloaded.get().streak, 2);

  clock.value += 2 * DAY;
  reloaded.record('1:e', true);
  assert.equal(reloaded.get().streak, 1);
  reloaded.record('1:f', true);
  assert.equal(reloaded.get().streak, 1);
});

test('corrupt JSON and invalid stored shapes fall back without throwing', () => {
  const storage = fakeStorage({ [STORAGE_KEY]: '{"xp": 10, "words":' });
  const clock = clockAt(Date.UTC(2025, 0, 10, 12));
  const store = createStore(storage, clock);

  assert.deepEqual(store.get(), { xp: 0, streak: 0, lastDay: '', words: {} });
  assert.doesNotThrow(() => store.record('1:a', true));
  assert.equal(store.get().words['1:a'].box, 1);

  storage.setItem(
    STORAGE_KEY,
    JSON.stringify({ xp: 100, streak: 4, lastDay: '2025-01-09', words: { broken: { box: 99 } } }),
  );
  const reloaded = createStore(storage, clock);
  assert.deepEqual(reloaded.get(), { xp: 0, streak: 0, lastDay: '', words: {} });
});

test('topic mastery averages boxes from zero to one hundred', () => {
  const storage = fakeStorage();
  const clock = clockAt(Date.UTC(2025, 0, 10, 12));
  const store = createStore(storage, clock);
  const words = [{ id: '1:a' }, { id: '1:b' }, { id: '1:c' }, { id: '1:d' }];

  assert.equal(store.topicMastery([]), 0);
  assert.equal(store.topicMastery(words), 0);
  store.record('1:a', true);
  store.record('1:b', true);
  store.record('1:b', true);
  store.record('1:c', false);
  assert.equal(store.topicMastery(words), 15);

  for (const id of ['1:a', '1:b', '1:c', '1:d']) {
    for (let index = 0; index < 5; index += 1) store.record(id, true);
  }
  assert.equal(store.topicMastery(words), 100);
});

test('XP additions persist across store instances', () => {
  const storage = fakeStorage();
  const clock = clockAt(Date.UTC(2025, 0, 10, 12));
  const store = createStore(storage, clock);
  store.addXp(35);
  store.addXp(-5);

  const reloaded = createStore(storage, clock);
  assert.equal(reloaded.get().xp, 30);
});

async function run() {
  let failed = 0;
  for (const { name, fn } of tests) {
    try {
      await fn();
      console.log(`[PASS] ${name}`);
    } catch (error) {
      failed += 1;
      console.log(`[FAIL] ${name}`);
      console.error(error);
    }
  }

  if (failed > 0) {
    console.log(`${failed} test(s) failed`);
    process.exit(1);
  }
  console.log(`All ${tests.length} core tests passed`);
}

run();
