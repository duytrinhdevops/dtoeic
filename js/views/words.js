import { h, highlight } from '../dom.js';
import { icon } from '../icons.js';
import { checkSentence, createSentenceBook, findUsage } from '../sentences.js';

const PAGE = 30;
const FILTERS = [
  ['all', 'Tất cả'],
  ['todo', 'Chưa đặt câu'],
  ['done', 'Đã đặt câu'],
];

const fold = (text) =>
  String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().trim();

function pickRandom(items) {
  return items[Math.floor(Math.random() * items.length)];
}

export function render(container, app) {
  let storage = null;
  try {
    storage = window.localStorage;
  } catch {
    storage = null;
  }
  const book = createSentenceBook(storage);
  const words = app.allWords || [];
  let filter = 'all';
  let query = '';
  let shown = PAGE;

  const root = h('section', { class: 'page words-page' });
  container.append(root);

  const speakButton = (text, label) =>
    h('button', { class: 'btn', type: 'button', onClick: () => app.speak(typeof text === 'function' ? text() : text) },
      icon('speaker', 20), label);

  const myWords = () => words.filter((word) => book.get(word.id));

  function show(...nodes) {
    root.replaceChildren(...nodes);
    window.scrollTo(0, 0);
  }

  function showBank() {
    const count = myWords().length;
    const results = h('div', { class: 'words-results' });
    const search = h('input', {
      class: 'words-input', type: 'search', placeholder: 'Tìm từ tiếng Anh hoặc nghĩa tiếng Việt...',
      'aria-label': 'Tìm từ', autocomplete: 'off', spellcheck: 'false',
    });
    search.value = query;

    const chips = FILTERS.map(([id, label]) =>
      h('button', {
        class: 'words-chip', type: 'button', 'aria-pressed': String(filter === id),
        onClick: () => {
          filter = id;
          shown = PAGE;
          chips.forEach((chip, index) => chip.setAttribute('aria-pressed', String(FILTERS[index][0] === filter)));
          update();
        },
      }, label));

    const visible = () => {
      const needle = fold(query);
      return words.filter((word) => {
        if (filter === 'todo' && book.get(word.id)) return false;
        if (filter === 'done' && !book.get(word.id)) return false;
        return !needle || fold(word.w).includes(needle) || fold(word.vi).includes(needle);
      });
    };

    function update() {
      const matches = visible();
      const rows = matches.slice(0, shown).map((word) => {
        const mine = book.get(word.id);
        return h('li', {},
          h('button', { class: 'words-row', type: 'button', onClick: () => showEditor(word) },
            h('span', { class: 'words-row-copy' },
              h('span', { class: 'word words-row-en', text: word.w }),
              h('span', { class: 'muted words-row-vi', text: `${word.pos} · ${word.vi}` }),
              mine ? h('span', { class: 'words-row-mine', text: mine.en }) : null),
            h('span', { class: mine ? 'words-tag words-tag-done' : 'words-tag', text: mine ? 'Đã có câu' : 'Đặt câu' })));
      });
      results.replaceChildren(
        h('p', { class: 'muted', role: 'status', text: matches.length ? `${matches.length} từ` : 'Không có từ nào phù hợp.' }),
        h('ul', { class: 'words-list' }, rows),
        matches.length > shown
          ? h('button', { class: 'btn words-more', type: 'button', onClick: () => { shown += PAGE; update(); } }, 'Xem thêm')
          : '',
      );
    }

    search.addEventListener('input', () => {
      query = search.value;
      shown = PAGE;
      update();
    });

    show(
      h('header', { class: 'page-head' },
        h('h1', { text: 'Ngân hàng từ' }),
        h('p', { class: 'muted', text: `Chọn một từ rồi tự đặt câu. Bạn đã đặt câu cho ${count}/${words.length} từ.` })),
      h('div', { class: 'words-actions' },
        h('button', {
          class: 'btn btn-primary', type: 'button',
          onClick: () => {
            const pool = words.filter((word) => !book.get(word.id));
            showEditor(pickRandom(pool.length ? pool : words));
          },
        }, 'Từ ngẫu nhiên'),
        count ? h('button', { class: 'btn', type: 'button', onClick: () => startReview() }, `Ôn câu của tôi (${count})`) : null),
      search,
      h('div', { class: 'words-chips', role: 'group', 'aria-label': 'Lọc từ' }, chips),
      results,
    );
    update();
  }

  const backButton = () =>
    h('button', { class: 'btn btn-ghost words-back', type: 'button', onClick: () => showBank() }, icon('back', 20), 'Ngân hàng từ');

  const card = (word) =>
    h('div', { class: 'card words-card' },
      h('h1', { class: 'word words-title', tabindex: '-1', text: word.w }),
      h('p', { class: 'muted', text: [word.pos, word.ipa].filter(Boolean).join(' · ') }),
      h('p', { class: 'words-meaning', text: word.vi }),
      speakButton(word.w, 'Nghe từ'),
      word.ex ? h('div', { class: 'words-example' },
        h('p', {}, highlight(word.ex, word.w)),
        h('p', { class: 'muted', text: word.exVi }),
        speakButton(word.ex, 'Nghe ví dụ')) : null);

  function showEditor(word) {
    const mine = book.get(word.id);
    const sentence = h('textarea', {
      class: 'words-input', id: 'words-en', rows: '3', autocapitalize: 'sentences',
      placeholder: `Viết một câu tiếng Anh có từ "${word.w}"`,
    });
    const meaning = h('textarea', {
      class: 'words-input', id: 'words-vi', rows: '2', placeholder: 'Câu đó nghĩa là gì? (không bắt buộc)',
    });
    sentence.value = mine?.en || '';
    meaning.value = mine?.vi || '';
    const feedback = h('div', { class: 'words-feedback', role: 'status' });
    const next = () => {
      const pool = words.filter((other) => other.id !== word.id && !book.get(other.id));
      if (pool.length) showEditor(pickRandom(pool));
      else showBank();
    };

    const form = h('form', { class: 'words-form', novalidate: true },
      h('label', { for: 'words-en', text: 'Câu của bạn' }),
      sentence,
      h('label', { for: 'words-vi', text: 'Nghĩa tiếng Việt' }),
      meaning,
      feedback,
      h('div', { class: 'words-actions' },
        h('button', { class: 'btn btn-primary', type: 'submit' }, 'Kiểm tra và lưu'),
        speakButton(() => sentence.value.trim(), 'Nghe câu'),
        h('button', { class: 'btn', type: 'button', onClick: next }, 'Từ khác')),
      mine ? h('button', {
        class: 'btn btn-ghost words-delete', type: 'button',
        onClick: () => {
          if (!window.confirm('Xoá câu của bạn cho từ này?')) return;
          book.remove(word.id);
          showEditor(word);
        },
      }, 'Xoá câu') : null);

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const { errors, tips } = checkSentence(sentence.value, word.w, word.ex);
      let messages = errors;
      let ok = false;
      if (!errors.length) {
        ok = book.save(word.id, sentence.value, meaning.value);
        messages = ok
          ? ['Đã lưu câu của bạn. (App không chấm ngữ pháp.)', ...tips]
          : ['Trình duyệt không cho lưu. Hãy tắt chế độ riêng tư rồi thử lại.'];
      }
      feedback.className = `words-feedback ${ok ? 'is-good' : 'is-bad'}`;
      feedback.replaceChildren(...messages.map((text) => h('p', { text })));
    });

    show(backButton(), card(word), form);
    root.querySelector('.words-title').focus({ preventScroll: true });
  }

  function startReview() {
    const queue = myWords().sort(() => Math.random() - 0.5);
    const total = queue.length;
    let right = 0;
    let index = 0;

    function question() {
      if (index >= total) {
        show(backButton(), h('div', { class: 'card words-card' },
          h('h1', { text: 'Xong rồi' }),
          h('p', { text: `Bạn nhớ đúng ${right}/${total} từ.` }),
          h('button', { class: 'btn btn-primary', type: 'button', onClick: () => startReview() }, 'Ôn lại')));
        return;
      }
      const word = queue[index];
      const mine = book.get(word.id);
      const parts = findUsage(mine.en, word.w);
      if (!parts) {
        index += 1;
        question();
        return;
      }
      const [before, used, after] = parts;
      // Every occurrence is hidden, not just the first one.
      let rest = after;
      const tail = [];
      for (let hit = findUsage(rest, word.w); hit; hit = findUsage(rest, word.w)) {
        tail.push(hit[0], '_____');
        rest = hit[2];
      }
      const input = h('input', {
        class: 'words-input', type: 'text', id: 'words-answer', autocomplete: 'off', autocapitalize: 'none',
        autocorrect: 'off', spellcheck: 'false',
      });
      const feedback = h('div', { class: 'words-feedback', role: 'status' });
      const submit = h('button', { class: 'btn btn-primary', type: 'submit' }, 'Trả lời');
      let answered = false;
      const form = h('form', { class: 'words-form', novalidate: true },
        h('label', { for: 'words-answer', text: 'Gõ từ còn thiếu (đúng dạng bạn đã viết)' }),
        input, feedback, submit);

      form.addEventListener('submit', (event) => {
        event.preventDefault();
        if (answered) {
          index += 1;
          question();
          return;
        }
        const guess = fold(input.value);
        if (!guess) return;
        answered = true;
        const ok = guess === fold(used) || guess === fold(word.w);
        if (ok) right += 1;
        app.store.record(word.id, ok);
        app.updateChrome();
        input.readOnly = true;
        feedback.className = `words-feedback ${ok ? 'is-good' : 'is-bad'}`;
        feedback.replaceChildren(h('p', { text: ok ? 'Đúng!' : `Đáp án: ${used}` }), h('p', { text: mine.en }));
        submit.textContent = index + 1 < total ? 'Câu tiếp' : 'Xem kết quả';
        app.speak(mine.en);
      });

      show(backButton(), h('div', { class: 'card words-card' },
        h('p', { class: 'muted', text: `Câu ${index + 1}/${total}` }),
        h('p', { class: 'words-blank', text: `${before}_____${tail.join('')}${rest}` }),
        mine.vi ? h('p', { class: 'muted', text: mine.vi }) : null,
        h('p', { class: 'muted', text: `Gợi ý: ${word.vi}` })), form);
      input.focus({ preventScroll: true });
    }

    question();
  }

  showBank();
}
