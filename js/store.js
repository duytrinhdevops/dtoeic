const DAY_MS = 24 * 60 * 60 * 1000;
const BOX_DAYS = [0, 1, 2, 4, 7, 14];
const MAX_BOX = 5;

function freshState() {
  return { xp: 0, streak: 0, lastDay: '', words: {} };
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function normalizeStored(raw) {
  if (!isPlainObject(raw) || !isPlainObject(raw.words)) return null;

  const xp = raw.xp;
  const streak = raw.streak;
  if (!Number.isFinite(xp) || xp < 0 || !Number.isInteger(streak) || streak < 0) return null;
  if (raw.lastDay !== '' && typeof raw.lastDay !== 'string') return null;

  const words = {};
  for (const [wordId, entry] of Object.entries(raw.words)) {
    if (!isPlainObject(entry)) return null;
    const { right, wrong, box, due } = entry;
    if (!Number.isInteger(right) || right < 0 || !Number.isInteger(wrong) || wrong < 0) return null;
    if (!Number.isInteger(box) || box < 0 || box > MAX_BOX || !Number.isFinite(due)) return null;
    words[wordId] = { right, wrong, box, due };
  }

  return { xp, streak, lastDay: raw.lastDay || '', words };
}

function dayKey(timestamp) {
  const date = new Date(timestamp);
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function dayNumber(timestamp) {
  const date = new Date(timestamp);
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS);
}

function parseDayNumber(key) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const value = Date.UTC(year, month - 1, day);
  if (!Number.isFinite(value)) return null;
  return Math.floor(value / DAY_MS);
}

function cloneState(state) {
  const words = {};
  for (const [wordId, entry] of Object.entries(state.words)) words[wordId] = { ...entry };
  return { xp: state.xp, streak: state.streak, lastDay: state.lastDay, words };
}

export function createStore(storage, now = () => Date.now()) {
  let state = freshState();

  function read() {
    try {
      const raw = storage?.getItem?.('toeic-quest-progress');
      if (typeof raw !== 'string' || !raw) return freshState();
      return normalizeStored(JSON.parse(raw)) || freshState();
    } catch {
      return freshState();
    }
  }

  function write() {
    try {
      storage?.setItem?.('toeic-quest-progress', JSON.stringify(state));
    } catch {
    }
  }

  function currentTime() {
    const value = Number(now());
    return Number.isFinite(value) ? value : Date.now();
  }

  state = read();

  return {
    record(wordId, correct) {
      if (typeof wordId !== 'string' || !wordId) return;
      const time = currentTime();
      const today = dayKey(time);
      const todayNumber = dayNumber(time);
      const previousNumber = state.lastDay ? parseDayNumber(state.lastDay) : null;

      if (previousNumber === null) {
        state.streak = 1;
      } else if (todayNumber === previousNumber) {
        state.streak = Math.max(1, state.streak);
      } else if (todayNumber === previousNumber + 1) {
        state.streak += 1;
      } else {
        state.streak = 1;
      }
      state.lastDay = today;

      const previous = state.words[wordId] || { right: 0, wrong: 0, box: 0, due: time };
      const box = correct ? Math.min(MAX_BOX, previous.box + 1) : 0;
      state.words[wordId] = {
        right: previous.right + (correct ? 1 : 0),
        wrong: previous.wrong + (correct ? 0 : 1),
        box,
        due: time + BOX_DAYS[box] * DAY_MS,
      };
      write();
    },

    addXp(amount) {
      const value = Number(amount);
      if (!Number.isFinite(value) || value === 0) return;
      state.xp = Math.max(0, state.xp + value);
      write();
    },

    get() {
      return cloneState(state);
    },

    dueWords(allWords, limit = Infinity) {
      const time = currentTime();
      const max = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : Infinity;
      if (max === 0 || !Array.isArray(allWords)) return [];

      return allWords
        .filter((word) => word && Object.prototype.hasOwnProperty.call(state.words, word.id))
        .filter((word) => state.words[word.id].due <= time)
        .slice()
        .sort((left, right) => state.words[left.id].due - state.words[right.id].due)
        .slice(0, max);
    },

    topicMastery(words) {
      if (!Array.isArray(words) || words.length === 0) return 0;
      let boxes = 0;
      for (const word of words) {
        const box = word && state.words[word.id]?.box;
        boxes += Number.isInteger(box) ? box : 0;
      }
      return Math.max(0, Math.min(100, Math.round((boxes / (words.length * MAX_BOX)) * 100)));
    },

    reset() {
      state = freshState();
      write();
    },
  };
}
