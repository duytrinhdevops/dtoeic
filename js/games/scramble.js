const POS_VI = {
  n: 'danh từ',
  v: 'động từ',
  adj: 'tính từ',
  adv: 'trạng từ',
};

function makeEl(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function shuffleTiles(chars, shuffle, original) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const candidate = shuffle(chars.slice());
    if (candidate.join('') !== original) return candidate;
  }
  const swapIndex = chars.findIndex((char) => char !== chars[0]);
  if (swapIndex > 0) {
    const swapped = chars.slice();
    [swapped[0], swapped[swapIndex]] = [swapped[swapIndex], swapped[0]];
    return swapped;
  }
  return chars.slice();
}

export default {
  id: 'scramble',
  title: 'Xếp chữ',
  icon: '🔤',
  desc: 'Xếp các mảnh chữ cái thành từ tiếng Anh đúng với nghĩa tiếng Việt.',

  mount(root, ctx) {
    const source = Array.isArray(ctx.words) ? ctx.words.slice() : [];
    let words = ctx.shuffle(source);
    // Easy: the shortest words. Hard: every word.
    const shortCount = { super: 5, easy: 8 }[ctx.level];
    if (shortCount) words = words.sort((a, b) => a.w.length - b.w.length).slice(0, shortCount);
    else if (ctx.level !== 'hard') words = words.slice(0, 10);

    const wrap = makeEl('div', 'g-scramble');
    const top = makeEl('div', 'g-scramble-top');
    const counter = makeEl('span', 'g-scramble-counter');
    const correctEl = makeEl('span', 'g-scramble-correct');
    top.append(counter, correctEl);

    const card = makeEl('section', 'card g-scramble-card');
    const posEl = makeEl('span', 'chip g-scramble-pos');
    const viEl = makeEl('p', 'g-scramble-vi');
    card.append(posEl, viEl);

    const answerEl = makeEl('div', 'g-scramble-answer');
    answerEl.setAttribute('role', 'group');
    answerEl.setAttribute('aria-label', 'Các chữ đã chọn');

    const tilesEl = makeEl('div', 'g-scramble-tiles');
    tilesEl.setAttribute('role', 'group');
    tilesEl.setAttribute('aria-label', 'Các mảnh chữ cái');

    const feedbackEl = makeEl('p', 'g-scramble-feedback');
    feedbackEl.setAttribute('aria-live', 'polite');

    const actions = makeEl('div', 'g-scramble-actions');
    const skipBtn = makeEl('button', 'btn g-scramble-skip', 'Bỏ qua');
    skipBtn.type = 'button';
    actions.append(skipBtn);

    wrap.append(top, card, answerEl, tilesEl, feedbackEl, actions);
    root.append(wrap);

    let index = 0;
    let correctCount = 0;
    let word = null;
    let tileChars = [];
    let chosen = [];
    let busy = false;
    let finished = false;
    let cleanedUp = false;
    let recorded = false;
    const timers = new Set();

    function later(fn, ms) {
      const id = setTimeout(() => {
        timers.delete(id);
        fn();
      }, ms);
      timers.add(id);
      return id;
    }

    function clearTimers() {
      timers.forEach((id) => clearTimeout(id));
      timers.clear();
    }

    function renderSlots(reveal) {
      answerEl.replaceChildren();
      if (!word) return;
      const target = word.w;
      for (let i = 0; i < target.length; i += 1) {
        const slot = makeEl('button', 'g-scramble-slot');
        slot.type = 'button';
        if (reveal) {
          const letter = target[i].toUpperCase();
          slot.classList.add('is-filled', 'is-reveal');
          slot.textContent = letter;
          slot.disabled = true;
          slot.setAttribute('aria-label', `Chữ ${letter}`);
        } else if (i < chosen.length) {
          const letter = tileChars[chosen[i]].toUpperCase();
          slot.classList.add('is-filled');
          slot.textContent = letter;
          slot.disabled = busy;
          slot.setAttribute('aria-label', `Bỏ chữ ${letter}`);
          slot.addEventListener('click', () => removeFrom(i));
        } else {
          slot.classList.add('is-empty');
          slot.disabled = true;
          slot.setAttribute('aria-label', 'Ô trống');
        }
        answerEl.append(slot);
      }
    }

    function renderTiles() {
      tilesEl.replaceChildren();
      tileChars.forEach((char, tileIndex) => {
        const tile = makeEl('button', 'g-scramble-tile', char.toUpperCase());
        tile.type = 'button';
        tile.disabled = busy || finished || chosen.includes(tileIndex);
        tile.setAttribute('aria-label', `Chữ ${char.toUpperCase()}`);
        tile.addEventListener('click', () => selectTile(tileIndex));
        tilesEl.append(tile);
      });
    }

    function removeFrom(position) {
      if (busy || finished || position >= chosen.length) return;
      chosen = chosen.slice(0, position);
      renderSlots();
      renderTiles();
    }

    function selectTile(tileIndex) {
      if (busy || finished || !word) return;
      if (chosen.includes(tileIndex) || chosen.length >= tileChars.length) return;
      chosen.push(tileIndex);
      renderSlots();
      renderTiles();
      if (chosen.length === tileChars.length) checkAnswer();
    }

    function typeLetter(key) {
      if (busy || finished || !word) return false;
      const letter = key.toLowerCase();
      if (!/^[a-z-]$/.test(letter)) return false;
      const tileIndex = tileChars.findIndex((char, i) => char === letter && !chosen.includes(i));
      if (tileIndex === -1) return false;
      chosen.push(tileIndex);
      renderSlots();
      renderTiles();
      if (chosen.length === tileChars.length) checkAnswer();
      return true;
    }

    function undo() {
      if (busy || finished || !chosen.length) return;
      chosen.pop();
      renderSlots();
      renderTiles();
    }

    function onKeyDown(event) {
      if (finished || busy || typeof event.key !== 'string') return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
      if (event.key === 'Backspace') {
        if (chosen.length) {
          event.preventDefault();
          undo();
        }
        return;
      }
      if (event.key.length === 1 && typeLetter(event.key)) {
        event.preventDefault();
      }
    }

    function finishGame() {
      if (finished) return;
      finished = true;
      clearTimers();
      const total = words.length;
      ctx.finish({ score: correctCount * 10, correct: correctCount, total });
    }

    function nextWord() {
      if (finished) return;
      index += 1;
      loadWord();
    }

    function loadWord() {
      if (index >= words.length) {
        later(finishGame, 0);
        return;
      }
      word = words[index];
      const target = word.w.toLowerCase();
      tileChars = shuffleTiles(Array.from(target), ctx.shuffle, target);
      chosen = [];
      busy = false;
      recorded = false;
      counter.textContent = `Từ ${index + 1}/${words.length}`;
      correctEl.textContent = `Đúng ${correctCount}`;
      const posVi = POS_VI[word.pos];
      posEl.textContent = posVi || word.pos || '';
      viEl.textContent = word.vi;
      answerEl.className = 'g-scramble-answer';
      feedbackEl.className = 'g-scramble-feedback';
      feedbackEl.textContent = '';
      skipBtn.disabled = false;
      renderSlots();
      renderTiles();
    }

    function checkAnswer() {
      if (busy || finished || !word) return;
      const attempt = chosen.map((i) => tileChars[i]).join('');
      if (attempt === word.w.toLowerCase()) {
        busy = true;
        correctCount += 1;
        if (!recorded) {
          recorded = true;
          ctx.record(word.id, true);
        } else {
          ctx.sfx('correct');
        }
        ctx.speak(word.w);
        correctEl.textContent = `Đúng ${correctCount}`;
        answerEl.classList.remove('is-wrong');
        answerEl.classList.add('is-correct');
        feedbackEl.className = 'g-scramble-feedback is-good';
        feedbackEl.textContent = `Chính xác! ${word.w}`;
        skipBtn.disabled = true;
        renderSlots();
        renderTiles();
        later(nextWord, 750);
        return;
      }
      busy = true;
      if (!recorded) {
        recorded = true;
        ctx.record(word.id, false);
      } else {
        ctx.sfx('wrong');
      }
      answerEl.classList.remove('is-correct');
      answerEl.classList.add('is-wrong');
      feedbackEl.className = 'g-scramble-feedback is-bad';
      feedbackEl.textContent = 'Chưa đúng, thử lại nhé!';
      skipBtn.disabled = true;
      renderSlots();
      renderTiles();
      later(() => {
        if (finished) return;
        chosen = [];
        busy = false;
        answerEl.classList.remove('is-wrong');
        feedbackEl.className = 'g-scramble-feedback';
        feedbackEl.textContent = '';
        skipBtn.disabled = false;
        renderSlots();
        renderTiles();
      }, 450);
    }

    function skipWord() {
      if (busy || finished || !word) return;
      busy = true;
      if (!recorded) {
        recorded = true;
        ctx.record(word.id, false);
      }
      skipBtn.disabled = true;
      chosen = [];
      answerEl.className = 'g-scramble-answer is-reveal';
      feedbackEl.className = 'g-scramble-feedback is-bad';
      feedbackEl.textContent = `Đáp án: ${word.w}`;
      renderSlots(true);
      renderTiles();
      later(nextWord, 1000);
    }

    function cleanup() {
      if (cleanedUp) return;
      cleanedUp = true;
      finished = true;
      clearTimers();
      window.removeEventListener('keydown', onKeyDown);
    }

    window.addEventListener('keydown', onKeyDown);
    skipBtn.addEventListener('click', skipWord);
    loadWord();
    return cleanup;
  },
};
