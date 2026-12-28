import { icon } from '../icons.js';

const LEVELS = {
  super: { drops: 2, lives: 8, time: 2.2 },
  easy: { drops: 3, lives: 5, time: 1.5 },
  medium: { drops: 4, lives: 3, time: 1 },
  hard: { drops: 5, lives: 2, time: 0.7 },
};

function makeEl(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function wordKey(word) {
  return word && word.id !== undefined ? word.id : word && word.w;
}

export default {
  id: 'rain',
  title: 'Mưa từ',
  icon: '🌧️',
  desc: 'Gõ đúng từ tiếng Anh để làm tan những hạt mưa trước khi chúng chạm đất.',

  mount(root, ctx) {
    const rules = LEVELS[ctx.level] || LEVELS.medium;
    const MAX_DROPS = rules.drops;
    const MAX_LIVES = rules.lives;
    const source = Array.isArray(ctx.words) ? ctx.words.slice() : [];
    const allWords = source.slice();
    const queue = ctx.shuffle(source);

    const wrap = makeEl('div', 'g-rain');
    const top = makeEl('div', 'g-rain-top');
    const livesEl = makeEl('div', 'g-rain-lives');
    livesEl.setAttribute('role', 'img');
    const progressEl = makeEl('span', 'g-rain-progress');
    const controls = makeEl('div', 'g-rain-controls');
    const pauseBtn = makeEl('button', 'btn g-rain-pause', 'Tạm dừng');
    pauseBtn.type = 'button';
    const bankBtn = makeEl('button', 'btn g-rain-bank-toggle', 'Ngân hàng từ');
    bankBtn.type = 'button';
    bankBtn.hidden = ctx.level === 'hard';
    bankBtn.setAttribute('aria-expanded', 'false');
    bankBtn.setAttribute('aria-controls', 'g-rain-bank');
    controls.append(pauseBtn, bankBtn);
    top.append(livesEl, progressEl, controls);

    const bank = makeEl('section', 'g-rain-bank');
    bank.id = 'g-rain-bank';
    bank.hidden = true;
    const bankTitle = makeEl('p', 'g-rain-bank-title');
    const bankList = makeEl('div', 'g-rain-bank-list');
    bank.append(bankTitle, bankList);

    const field = makeEl('div', 'g-rain-field');
    field.setAttribute('role', 'region');
    field.setAttribute('aria-label', 'Khu vực mưa từ');
    const pausedEl = makeEl('div', 'g-rain-paused', 'Đã tạm dừng');
    pausedEl.hidden = true;
    field.append(pausedEl);

    const feedbackEl = makeEl('p', 'g-rain-feedback');
    feedbackEl.setAttribute('aria-live', 'polite');

    const form = makeEl('form', 'g-rain-form');
    form.setAttribute('novalidate', '');
    const input = makeEl('input', 'g-rain-input');
    input.type = 'text';
    input.placeholder = 'Gõ từ tiếng Anh…';
    input.autocomplete = 'off';
    input.autocapitalize = 'off';
    input.autocorrect = 'off';
    input.spellcheck = false;
    input.setAttribute('aria-label', 'Nhập từ tiếng Anh');
    const shootBtn = makeEl('button', 'btn btn-primary g-rain-shoot', 'Bắn');
    shootBtn.type = 'submit';
    form.append(input, shootBtn);

    wrap.append(top, bank, field, feedbackEl, form);
    root.append(wrap);

    let lives = MAX_LIVES;
    let resolvedCount = 0;
    let correctCount = 0;
    let active = [];
    let spawnTimer = 0;
    let playTime = 0;
    let fieldWidth = 0;
    let fieldHeight = 0;
    let rafId = 0;
    let lastTime = 0;
    let running = false;
    let userPaused = false;
    let bankOpen = false;
    let ended = false;
    let cleanedUp = false;
    const resolvedKeys = new Set();
    const timers = new Set();

    let mql = null;
    let reducedMotion = false;
    if (typeof window.matchMedia === 'function') {
      mql = window.matchMedia('(prefers-reduced-motion: reduce)') || null;
      if (mql) reducedMotion = Boolean(mql.matches);
    }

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

    function renderLives() {
      livesEl.replaceChildren();
      const label = makeEl('span', 'g-rain-lives-label', 'Mạng');
      label.setAttribute('aria-hidden', 'true');
      livesEl.append(label);
      for (let i = 0; i < MAX_LIVES; i += 1) {
        const filled = i < lives;
        const heart = icon('heart');
        heart.classList.add('g-rain-heart');
        if (filled) heart.classList.add('is-full');
        livesEl.append(heart);
      }
      livesEl.setAttribute('aria-label', `Mạng: ${lives}/${MAX_LIVES}`);
    }

    function renderProgress() {
      progressEl.textContent = `${resolvedCount}/${allWords.length}`;
      progressEl.setAttribute('aria-label', `Đã xử lý ${resolvedCount}/${allWords.length} từ`);
    }

    function renderBank() {
      const pending = allWords
        .filter((item) => !resolvedKeys.has(wordKey(item)))
        .slice()
        .sort((a, b) => a.w.localeCompare(b.w));
      bankTitle.textContent = `Từ còn lại (${pending.length})`;
      bankList.replaceChildren();
      pending.forEach((item) => {
        bankList.append(makeEl('span', 'g-rain-bank-word', item.w));
      });
    }

    function positionDrop(drop) {
      drop.y = drop.progress * Math.max(0, fieldHeight - drop.h);
      drop.el.style.transform = `translate3d(${drop.x}px, ${drop.y}px, 0)`;
    }

    function measureField() {
      const nextWidth = field.clientWidth;
      const nextHeight = field.clientHeight;
      if (nextWidth > 0) fieldWidth = nextWidth;
      if (nextHeight > 0) fieldHeight = nextHeight;
      if (fieldWidth <= 0) return;
      const maxDropWidth = Math.max(80, fieldWidth - 16);
      active.forEach((drop) => {
        drop.el.style.maxWidth = `${maxDropWidth}px`;
        const measuredWidth = drop.el.offsetWidth;
        const measuredHeight = drop.el.offsetHeight;
        if (measuredWidth > 0) drop.w = measuredWidth;
        if (measuredHeight > 0) drop.h = measuredHeight;
        const maxX = Math.max(8, fieldWidth - drop.w - 8);
        drop.x = clamp(drop.x, 8, maxX);
        positionDrop(drop);
      });
    }

    function pickX(dropWidth) {
      const pad = 8;
      const maxX = Math.max(pad, fieldWidth - dropWidth - pad);
      if (maxX <= pad) return pad;
      if (!active.length) return pad + Math.random() * (maxX - pad);
      let bestX = pad;
      let bestClearance = -Infinity;
      for (let attempt = 0; attempt < 12; attempt += 1) {
        const candidate = pad + Math.random() * (maxX - pad);
        let clearance = Infinity;
        active.forEach((other) => {
          const gap = Math.abs((candidate + dropWidth / 2) - (other.x + other.w / 2)) - (dropWidth + other.w) / 2;
          clearance = Math.min(clearance, gap);
        });
        if (clearance > bestClearance) {
          bestClearance = clearance;
          bestX = candidate;
        }
      }
      return bestX;
    }

    function spawnDrop() {
      if (ended || !queue.length || active.length >= MAX_DROPS) return;
      if (fieldWidth <= 0 || fieldHeight <= 0) measureField();
      const word = queue.shift();
      const el = makeEl('div', 'g-rain-drop g-rain-drop-view');
      el.style.maxWidth = `${Math.max(80, fieldWidth - 16)}px`;
      el.append(makeEl('span', 'g-rain-drop-text', word.vi));
      field.append(el);
      const drop = {
        word,
        el,
        x: 0,
        y: 0,
        progress: 0,
        w: el.offsetWidth,
        h: el.offsetHeight,
      };
      drop.x = pickX(drop.w);
      positionDrop(drop);
      active.push(drop);
    }

    function resolveWord(word, correct, options) {
      const key = wordKey(word);
      if (resolvedKeys.has(key)) return;
      resolvedKeys.add(key);
      resolvedCount += 1;
      if (correct) correctCount += 1;
      ctx.record(word.id, correct, options);
      renderProgress();
      if (bankOpen) renderBank();
    }

    function currentFallDuration() {
      const duration = Math.max(7, 14 - playTime * 0.07 - resolvedCount * 0.32) * rules.time;
      return reducedMotion ? duration * 1.5 : duration;
    }

    function currentSpawnInterval() {
      const interval = Math.max(1.2, 2.2 - playTime * 0.018 - resolvedCount * 0.055);
      return (reducedMotion ? interval * 1.2 : interval) * rules.time;
    }

    function popDrop(drop) {
      const index = active.indexOf(drop);
      if (index === -1) return;
      active.splice(index, 1);
      resolveWord(drop.word, true, { sound: false });
      ctx.sfx('pop');
      feedbackEl.className = 'g-rain-feedback is-good';
      feedbackEl.textContent = `Đúng! ${drop.word.w}`;
      if (reducedMotion) {
        drop.el.remove();
      } else {
        drop.el.classList.remove('g-rain-drop');
        drop.el.classList.add('is-popped');
        later(() => drop.el.remove(), 320);
      }
      if (!queue.length && !active.length) finishGame();
    }

    function missDrop(drop) {
      const index = active.indexOf(drop);
      if (index === -1) return;
      active.splice(index, 1);
      lives = Math.max(0, lives - 1);
      resolveWord(drop.word, false);
      renderLives();
      feedbackEl.className = 'g-rain-feedback is-bad';
      feedbackEl.textContent = `Trượt: ${drop.word.w} (${drop.word.vi})`;
      if (reducedMotion) {
        drop.el.remove();
      } else {
        drop.el.classList.remove('g-rain-drop');
        drop.el.classList.add('is-missed');
        field.classList.remove('is-hit');
        void field.offsetWidth;
        field.classList.add('is-hit');
        later(() => field.classList.remove('is-hit'), 320);
        later(() => drop.el.remove(), 320);
      }
      if (lives <= 0 || (!queue.length && !active.length)) finishGame();
    }

    function finishGame() {
      if (ended) return;
      ended = true;
      stopLoop();
      clearTimers();
      ctx.finish({ score: correctCount * 10, correct: correctCount, total: resolvedCount });
    }

    function step(now) {
      rafId = 0;
      if (ended || !running) return;
      if (!lastTime) lastTime = now;
      let dt = (now - lastTime) / 1000;
      lastTime = now;
      if (dt < 0) dt = 0;
      if (dt > 0.05) dt = 0.05;
      if (field.clientWidth !== fieldWidth || field.clientHeight !== fieldHeight) measureField();
      if (fieldHeight <= 0) {
        rafId = requestAnimationFrame(step);
        return;
      }
      playTime += dt;
      spawnTimer += dt;
      if (queue.length && active.length < MAX_DROPS && spawnTimer >= currentSpawnInterval()) {
        spawnTimer = 0;
        spawnDrop();
      }
      const advance = dt / currentFallDuration();
      for (let i = active.length - 1; i >= 0; i -= 1) {
        const drop = active[i];
        drop.progress += advance;
        if (drop.progress >= 1) {
          missDrop(drop);
          if (ended) return;
          continue;
        }
        positionDrop(drop);
      }
      if (ended) return;
      rafId = requestAnimationFrame(step);
    }

    function shouldRun() {
      return !ended && !userPaused && !document.hidden;
    }

    function startLoop() {
      if (rafId || ended || !running) return;
      lastTime = 0;
      rafId = requestAnimationFrame(step);
    }

    function stopLoop() {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastTime = 0;
    }

    function updateControls() {
      const inputActive = !ended && !userPaused && !document.hidden;
      input.disabled = !inputActive;
      shootBtn.disabled = !inputActive;
      pausedEl.hidden = !(userPaused && !ended);
      pauseBtn.disabled = ended;
      pauseBtn.textContent = userPaused ? 'Tiếp tục' : 'Tạm dừng';
      pauseBtn.setAttribute('aria-label', userPaused ? 'Tiếp tục trò chơi' : 'Tạm dừng trò chơi');
    }

    function syncPause() {
      const next = shouldRun();
      updateControls();
      if (next === running) {
        if (next && !rafId) startLoop();
        return;
      }
      running = next;
      if (running) startLoop();
      else stopLoop();
    }

    function focusInput() {
      if (ended || input.disabled) return;
      try {
        input.focus({ preventScroll: true });
      } catch {
        input.focus();
      }
    }

    function submitGuess() {
      if (ended || userPaused || document.hidden) return;
      const raw = input.value.trim().toLowerCase();
      if (!raw) {
        focusInput();
        return;
      }
      const match = active.find((drop) => drop.word.w.toLowerCase() === raw);
      if (!match) {
        ctx.sfx('wrong');
        feedbackEl.className = 'g-rain-feedback is-bad';
        feedbackEl.textContent = 'Chưa khớp từ nào đang rơi!';
        if (!reducedMotion) {
          input.classList.remove('is-shake');
          void input.offsetWidth;
          input.classList.add('is-shake');
          later(() => input.classList.remove('is-shake'), 320);
        }
        input.select();
        return;
      }
      input.value = '';
      popDrop(match);
      focusInput();
    }

    function onSubmit(event) {
      event.preventDefault();
      submitGuess();
    }

    function onShootPointerDown(event) {
      event.preventDefault();
    }

    function onInputKeyDown(event) {
      if (event.key !== 'Enter' || event.isComposing) return;
      event.preventDefault();
      submitGuess();
    }

    function onPauseClick() {
      if (ended) return;
      userPaused = !userPaused;
      syncPause();
      if (!userPaused) focusInput();
    }

    function onBankClick() {
      if (ended) return;
      bankOpen = !bankOpen;
      bank.hidden = !bankOpen;
      bankBtn.setAttribute('aria-expanded', String(bankOpen));
      bankBtn.textContent = bankOpen ? 'Ẩn ngân hàng từ' : 'Ngân hàng từ';
      if (bankOpen) renderBank();
    }

    function onFieldClick() {
      if (ended || userPaused || document.hidden) return;
      focusInput();
    }

    function onVisibilityChange() {
      syncPause();
    }

    // The on-screen keyboard shrinks only the visual viewport, so CSS media
    // queries do not see it.
    function onResize() {
      const height = window.visualViewport?.height || window.innerHeight;
      wrap.classList.toggle('is-compact', height > 0 && height < 520);
      // iOS pans the page to reveal the input, cutting off the top of the game.
      if (window.visualViewport?.offsetTop > 0 || window.scrollY > 0) window.scrollTo(0, 0);
      measureField();
    }

    function onMotionChange(event) {
      reducedMotion = Boolean(event.matches);
    }

    function cleanup() {
      if (cleanedUp) return;
      cleanedUp = true;
      ended = true;
      running = false;
      stopLoop();
      clearTimers();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('resize', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
      if (mql) {
        if (mql.removeEventListener) mql.removeEventListener('change', onMotionChange);
        else if (mql.removeListener) mql.removeListener(onMotionChange);
      }
      pauseBtn.removeEventListener('click', onPauseClick);
      bankBtn.removeEventListener('click', onBankClick);
      form.removeEventListener('submit', onSubmit);
      shootBtn.removeEventListener('pointerdown', onShootPointerDown);
      input.removeEventListener('keydown', onInputKeyDown);
      field.removeEventListener('click', onFieldClick);
    }

    pauseBtn.addEventListener('click', onPauseClick);
    bankBtn.addEventListener('click', onBankClick);
    form.addEventListener('submit', onSubmit);
    shootBtn.addEventListener('pointerdown', onShootPointerDown);
    input.addEventListener('keydown', onInputKeyDown);
    field.addEventListener('click', onFieldClick);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('resize', onResize);
    if (mql) {
      if (mql.addEventListener) mql.addEventListener('change', onMotionChange);
      else if (mql.addListener) mql.addListener(onMotionChange);
    }

    renderLives();
    renderProgress();
    renderBank();
    onResize();
    if (!allWords.length) {
      later(finishGame, 0);
      return cleanup;
    }
    if (queue.length) spawnDrop();
    syncPause();

    const coarseQuery = typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)')
      : null;
    const coarsePointer = Boolean(coarseQuery && coarseQuery.matches);
    if (!coarsePointer) focusInput();

    return cleanup;
  },
};
