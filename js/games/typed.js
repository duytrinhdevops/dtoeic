// Three games where the player types the word: cloze, gaps, sprint.
// tries: wrong answers allowed per word. seconds: sprint length.
const LEVELS = {
  super: { tries: 5, seconds: 180, gapEvery: 4 },
  easy: { tries: 3, seconds: 120, gapEvery: 3 },
  medium: { tries: 2, seconds: 90, gapEvery: 2 },
  hard: { tries: 1, seconds: 60, gapEvery: 0 },
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Splits the sentence around every whole-word occurrence: parts.join(word) === sentence.
export function splitSentence(sentence, word) {
  // No lookbehind: Safari before 16.4 rejects it. The capture keeps the preceding character.
  const pieces = String(sentence).split(new RegExp(`(^|[^A-Za-z-])${word}(?![A-Za-z-])`, 'i'));
  const parts = [];
  for (let i = 0; i < pieces.length; i += 2) parts.push(pieces[i] + (pieces[i + 1] || ''));
  return parts;
}

// every = 2 hides every other letter, 3 hides every third, 0 shows only the first.
export function gapWord(word, every = 2) {
  const hidden = (i) => (every === 0 ? i > 0 : i % every === every - 1);
  return Array.from(word, (char, i) => (hidden(i) && char !== '-' ? '_' : char)).join(' ');
}

const MODES = {
  cloze: {
    title: 'Điền vào câu',
    desc: 'Gõ từ còn thiếu trong câu ví dụ.',
    main: (word) => splitSentence(word.ex, word.w).join('_____'),
    sub: (word, level) => {
      if (level === 'super') return `${word.vi} · ${gapWord(word.w, LEVELS.super.gapEvery)}`;
      if (level === 'easy') return `${word.vi} · bắt đầu bằng "${word.w[0]}" · ${word.exVi}`;
      return level === 'hard' ? '' : word.exVi;
    },
  },
  gaps: {
    title: 'Điền chữ thiếu',
    desc: 'Đoán từ từ nghĩa và vài chữ cái.',
    main: (word) => word.vi,
    sub: (word, level) => gapWord(word.w, LEVELS[level].gapEvery),
  },
  sprint: {
    title: 'Gõ nhanh',
    desc: 'Gõ được càng nhiều từ càng tốt trước khi hết giờ.',
    main: (word) => word.vi,
    sub: (word, level) => {
      const base = `${word.pos} · ${word.w.length} chữ cái`;
      if (level === 'super') return `${base} · ${gapWord(word.w, LEVELS.super.gapEvery)}`;
      return level === 'hard' ? base : `${base} · bắt đầu bằng "${word.w[0]}"`;
    },
  },
};

function mount(mode, root, ctx) {
  const timed = mode === 'sprint';
  const level = LEVELS[ctx.level] ? ctx.level : 'medium';
  const rules = LEVELS[level];
  const words = ctx.shuffle(Array.isArray(ctx.words) ? ctx.words : []);

  const wrap = el('div', 'g-typed');
  const top = el('div', 'g-typed-top');
  const progressEl = el('span');
  const scoreEl = el('span');
  const timeEl = el('span', 'g-typed-time');
  top.append(progressEl, scoreEl, timeEl);
  const card = el('div', 'g-typed-card card');
  const mainEl = el('p', 'g-typed-main');
  const subEl = el('p', 'g-typed-sub');
  card.append(mainEl, subEl);
  const feedbackEl = el('p', 'g-typed-feedback');
  feedbackEl.setAttribute('aria-live', 'polite');

  const form = el('form', 'g-typed-form');
  form.setAttribute('novalidate', '');
  const input = el('input', 'g-typed-input');
  input.type = 'text';
  input.placeholder = 'Gõ từ tiếng Anh…';
  input.setAttribute('aria-label', 'Nhập từ tiếng Anh');
  input.setAttribute('autocomplete', 'off');
  input.setAttribute('autocapitalize', 'off');
  input.setAttribute('autocorrect', 'off');
  input.setAttribute('spellcheck', 'false');
  const sendBtn = el('button', 'btn btn-primary', 'Trả lời');
  sendBtn.type = 'submit';
  form.append(input, sendBtn);

  const actions = el('div', 'g-typed-actions');
  const hintBtn = el('button', 'btn', 'Gợi ý');
  hintBtn.type = 'button';
  const skipBtn = el('button', 'btn', 'Bỏ qua');
  skipBtn.type = 'button';
  hintBtn.hidden = level === 'hard';
  actions.append(hintBtn, skipBtn);

  wrap.append(top, card, form, feedbackEl, actions);
  root.append(wrap);

  let index = 0;
  let answered = 0;
  let correct = 0;
  let tries = 0;
  let hints = 0;
  let secondsLeft = rules.seconds;
  let locked = false;
  let ended = false;
  let nextTimer = 0;
  let clock = 0;

  function say(text, kind) {
    feedbackEl.className = `g-typed-feedback${kind ? ` is-${kind}` : ''}`;
    feedbackEl.textContent = text;
  }

  function renderTop() {
    progressEl.textContent = `${Math.min(index + 1, words.length)}/${words.length}`;
    scoreEl.textContent = `Đúng ${correct}`;
    timeEl.textContent = timed ? `Còn ${secondsLeft}s` : '';
  }

  function showWord() {
    if (ended) return;
    if (index >= words.length) {
      finish();
      return;
    }
    locked = false;
    tries = 0;
    hints = 0;
    mainEl.textContent = MODES[mode].main(words[index]);
    subEl.textContent = MODES[mode].sub(words[index], level);
    renderTop();
  }

  function finish() {
    if (ended) return;
    ended = true;
    ctx.finish({ score: correct * 10, correct, total: answered });
  }

  function resolve(isCorrect) {
    const word = words[index];
    locked = true;
    // Cleared now, so typing during the pause is kept for the next word.
    input.value = '';
    answered += 1;
    if (isCorrect) correct += 1;
    ctx.record(word.id, isCorrect);
    say(isCorrect ? `Đúng! ${word.w}` : `Đáp án: ${word.w}`, isCorrect ? 'good' : 'bad');
    ctx.speak(word.w);
    renderTop();
    index += 1;
    nextTimer = setTimeout(() => {
      say('');
      showWord();
    }, isCorrect ? 700 : 1500);
  }

  function onSubmit(event) {
    event.preventDefault();
    if (locked || ended) return;
    const guess = input.value.trim().toLowerCase();
    if (!guess) return;
    const word = words[index];
    if (guess === word.w.toLowerCase()) {
      resolve(true);
      return;
    }
    tries += 1;
    // The sprint has a clock, so it allows any number of tries.
    if (!timed && tries >= rules.tries) {
      resolve(false);
      return;
    }
    ctx.sfx('wrong');
    say(timed ? 'Chưa đúng, thử lại!' : `Chưa đúng. Còn ${rules.tries - tries} lần, bắt đầu bằng "${word.w[0]}"`, 'bad');
    input.select();
  }

  function onHint() {
    if (locked || ended) return;
    const word = words[index].w;
    hints = Math.min(hints + 1, Math.ceil(word.length / 2));
    say(`Gợi ý: ${word.slice(0, hints)}… (${word.length} chữ)`);
    input.focus({ preventScroll: true });
  }

  function onSkip() {
    if (locked || ended) return;
    resolve(false);
    input.focus({ preventScroll: true });
  }

  // Keep the phone keyboard open when a button is tapped.
  const keepFocus = (event) => event.preventDefault();

  function onResize() {
    const height = window.visualViewport?.height || window.innerHeight;
    wrap.classList.toggle('is-compact', height > 0 && height < 520);
    if (window.visualViewport?.offsetTop > 0 || window.scrollY > 0) window.scrollTo(0, 0);
  }

  form.addEventListener('submit', onSubmit);
  hintBtn.addEventListener('click', onHint);
  skipBtn.addEventListener('click', onSkip);
  [sendBtn, hintBtn, skipBtn].forEach((button) => button.addEventListener('pointerdown', keepFocus));
  window.addEventListener('resize', onResize);
  window.visualViewport?.addEventListener('resize', onResize);
  onResize();

  if (timed) {
    clock = setInterval(() => {
      if (ended || document.hidden) return;
      secondsLeft -= 1;
      renderTop();
      if (secondsLeft <= 0) finish();
    }, 1000);
  }

  showWord();
  if (!window.matchMedia?.('(pointer: coarse)').matches) input.focus({ preventScroll: true });

  return () => {
    ended = true;
    clearTimeout(nextTimer);
    clearInterval(clock);
    window.removeEventListener('resize', onResize);
    window.visualViewport?.removeEventListener('resize', onResize);
  };
}

function game(id) {
  return { id, title: MODES[id].title, desc: MODES[id].desc, mount: (root, ctx) => mount(id, root, ctx) };
}

export const cloze = game('cloze');
export const gaps = game('gaps');
export const sprint = game('sprint');
