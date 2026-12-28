// The learner's own sentences: matching the headword, simple checks, storage.
export const SENTENCE_KEY = 'toeic-quest-sentences';

const IRREGULAR = {
  withhold: ['withheld'],
  broadcast: ['broadcasted'],
  overbook: ['overbooked'],
  diagnosis: ['diagnoses'],
  curriculum: ['curricula'],
  auditorium: ['auditoria'],
  'shelf-life': ['shelf-lives'],
};

function inflect(word) {
  const forms = [word, `${word}s`, `${word}es`, `${word}d`, `${word}ed`, `${word}ing`];
  if (word.endsWith('e')) forms.push(`${word.slice(0, -1)}ing`);
  if (/[^aeiou]y$/.test(word)) forms.push(`${word.slice(0, -1)}ies`, `${word.slice(0, -1)}ied`);
  // stop → stopped, stopping
  if (/[^aeiou][aeiou][^aeiouwxy]$/.test(word)) forms.push(`${word}${word.slice(-1)}ed`, `${word}${word.slice(-1)}ing`);
  return forms.concat(IRREGULAR[word] || []);
}

// Splits around the first use of the word in any common form.
// Returns [before, used, after], or null when the word is not there.
export function findUsage(sentence, word) {
  const base = String(word).toLowerCase();
  // Longest first, so "negotiated" wins over "negotiate". Phrases also match with a space.
  const forms = inflect(base)
    .sort((a, b) => b.length - a.length)
    .map((form) => form.replace(/-/g, '[- ]'));
  const match = new RegExp(`(^|[^a-z-])(${forms.join('|')})(?![a-z-])`, 'i').exec(sentence);
  if (!match) return null;
  const start = match.index + match[1].length;
  const end = start + match[2].length;
  return [sentence.slice(0, start), match[2], sentence.slice(end)];
}

const plain = (text) => String(text).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// errors block saving, tips do not. Grammar is not checked.
export function checkSentence(sentence, word, example = '') {
  const text = String(sentence).trim();
  const errors = [];
  const tips = [];
  if (!findUsage(text, word)) errors.push(`Câu chưa có từ "${word}".`);
  if (plain(text).split(' ').filter(Boolean).length < 4) errors.push('Câu cần ít nhất 4 từ.');
  if (example && plain(text) === plain(example)) errors.push('Đây là câu ví dụ, hãy tự đặt câu của bạn.');
  if (text && text[0] !== text[0].toUpperCase()) tips.push('Nên viết hoa chữ cái đầu câu.');
  if (text && !/[.!?]["')]?$/.test(text)) tips.push('Nên kết thúc câu bằng dấu . ? hoặc !');
  return { errors, tips };
}

export function createSentenceBook(storage) {
  let entries = {};
  try {
    const parsed = JSON.parse(storage?.getItem(SENTENCE_KEY) || '{}');
    for (const [id, entry] of Object.entries(parsed || {})) {
      if (typeof entry?.en === 'string' && entry.en) {
        entries[id] = { en: entry.en, vi: typeof entry.vi === 'string' ? entry.vi : '' };
      }
    }
  } catch {
    entries = {};
  }

  // False when the browser refuses to store, so the view can say so.
  function write() {
    try {
      storage.setItem(SENTENCE_KEY, JSON.stringify(entries));
      return true;
    } catch {
      return false;
    }
  }

  return {
    get: (id) => (Object.prototype.hasOwnProperty.call(entries, id) ? { ...entries[id] } : null),
    ids: () => Object.keys(entries),
    save(id, en, vi = '') {
      entries[id] = { en: String(en).trim(), vi: String(vi).trim() };
      return write();
    },
    remove(id) {
      delete entries[id];
      return write();
    },
  };
}
