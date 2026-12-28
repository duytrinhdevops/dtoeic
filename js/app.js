import { createStore } from './store.js';
import { speak } from './speech.js';
import * as sfx from './sfx.js';
import { icon } from './icons.js';
import { h } from './dom.js';

const appRoot = document.getElementById('app');

let storage = null;
try {
  storage = window.localStorage;
} catch {
  storage = null;
}

const store = createStore(storage);
const THEME_KEY = 'toeic-quest-theme';
const LEVEL_KEY = 'toeic-quest-level';
const LEVELS = [
  ['super', 'Siêu dễ', 'Ít từ, nhiều thời gian, nhiều gợi ý'],
  ['easy', 'Dễ', 'Nhẹ nhàng để làm quen'],
  ['medium', 'Trung bình', 'Mức chuẩn'],
  ['hard', 'Khó', 'Ít thời gian, ít trợ giúp'],
];

function readLevel() {
  try {
    const value = storage?.getItem(LEVEL_KEY);
    return LEVELS.some(([id]) => id === value) ? value : 'medium';
  } catch {
    return 'medium';
  }
}

const GAME_DEFS = [
  { id: 'match', title: 'Ghép cặp', desc: 'Nối từ tiếng Anh với nghĩa tiếng Việt.' },
  { id: 'quiz', title: 'Trắc nghiệm', desc: 'Chọn đáp án đúng thật nhanh.' },
  { id: 'listen', title: 'Luyện nghe', desc: 'Nghe phát âm và nhận diện từ.' },
  { id: 'scramble', title: 'Xáo chữ', desc: 'Sắp xếp các chữ cái thành từ.' },
  { id: 'rain', title: 'Mưa từ', desc: 'Bắt từ đúng trước khi rơi.' },
  { id: 'cloze', title: 'Điền vào câu', desc: 'Gõ từ còn thiếu trong câu.' },
  { id: 'gaps', title: 'Điền chữ thiếu', desc: 'Đoán từ từ vài chữ cái.' },
  { id: 'sprint', title: 'Gõ nhanh', desc: 'Gõ thật nhiều từ trong 90 giây.' },
];

const GAME_LOADERS = {
  match: () => import('./games/match.js'),
  quiz: () => import('./games/quiz.js'),
  listen: () => import('./games/listen.js'),
  scramble: () => import('./games/scramble.js'),
  rain: () => import('./games/rain.js'),
  cloze: () => import('./games/typed.js').then((m) => ({ default: m.cloze })),
  gaps: () => import('./games/typed.js').then((m) => ({ default: m.gaps })),
  sprint: () => import('./games/typed.js').then((m) => ({ default: m.sprint })),
};

const VIEW_LOADERS = {
  home: () => import('./views/home.js'),
  topics: () => import('./views/topics.js'),
  topic: () => import('./views/topic.js'),
  words: () => import('./views/words.js'),
  reading: () => import('./views/reading.js'),
  progress: () => import('./views/progress.js'),
  result: () => import('./views/result.js'),
};

const NAV_ITEMS = [
  { route: 'home', href: '#/', label: 'Hôm nay', icon: 'today' },
  { route: 'topics', href: '#/topics', label: 'Chủ đề', icon: 'topics' },
  { route: 'words', href: '#/words', label: 'Đặt câu', icon: 'words' },
  { route: 'reading', href: '#/reading', label: 'Đọc dịch', icon: 'reading' },
  { route: 'progress', href: '#/progress', label: 'Tiến độ', icon: 'progress' },
];

const state = {
  topics: [],
  wordsByTopic: new Map(),
  allWords: [],
  wordById: new Map(),
  packOk: new Map(),
  games: new Map(GAME_DEFS.map((game) => [game.id, { available: false, module: null, meta: { ...game } }])),
  dataError: '',
};

let activeSession = null;
let lastResult = null;
let activeViewCleanup = null;
let routeRequest = 0;
let focusListenersAttached = false;
let shellMain = null;
let navLinks = [];
let themeButtons = [];
let streakViews = [];

const app = {
  topics: state.topics,
  wordsByTopic: state.wordsByTopic,
  allWords: state.allWords,
  store,
  games: [],
  reviewWords: () => buildReviewWords(),
  speak: (text) => speak(text),
  navigate: (hash) => navigate(hash),
  refresh: () => renderRoute({ focusHeading: false }),
  updateChrome: () => updateChrome(),
  level: (word) => wordLevel(word),
  lastResult: null,
};

function currentTheme() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function renderThemeButtons() {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  const labelText = next === 'dark' ? 'Giao diện tối' : 'Giao diện sáng';
  const ariaLabel = next === 'dark' ? 'Chuyển sang giao diện tối' : 'Chuyển sang giao diện sáng';

  themeButtons.forEach(({ button, iconHost, label }) => {
    button.setAttribute('aria-label', ariaLabel);
    button.setAttribute('title', ariaLabel);
    label.textContent = labelText;
    iconHost.replaceChildren(icon(next === 'dark' ? 'moon' : 'sun'));
  });
}

function toggleTheme() {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try {
    storage?.setItem(THEME_KEY, next);
  } catch {
  }
  renderThemeButtons();
}

function createThemeToggle(className) {
  const iconHost = h('span', { class: 'theme-toggle-icon' }, icon(currentTheme() === 'dark' ? 'sun' : 'moon'));
  const label = h('span', { class: 'theme-toggle-label' });
  const button = h(
    'button',
    {
      class: className,
      type: 'button',
      title: 'Chuyển giao diện',
      'aria-label': 'Chuyển giao diện',
      onClick: toggleTheme,
    },
    iconHost,
    label,
  );
  themeButtons.push({ button, iconHost, label });
  return button;
}

function createBrand() {
  return h(
    'a',
    { class: 'brand', href: '#/', 'aria-label': 'DTOEIC — về trang chủ' },
    h('img', { class: 'brand-mark', src: 'apple-touch-icon.png', alt: '', width: '36', height: '36' }),
    h('span', { class: 'brand-name' }, 'DTOEIC'),
  );
}

function createNavLink(item, tabStyle) {
  const link = h(
    'a',
    { class: tabStyle ? 'tab-link' : 'nav-link', href: item.href, 'data-route': item.route },
    icon(item.icon),
    h('span', { text: item.label }),
  );
  navLinks.push(link);
  return link;
}

function createStreakDisplay() {
  const value = h('strong', { text: '0' });
  const node = h(
    'div',
    { class: 'streak-display', 'aria-label': 'Chuỗi ngày học: 0 ngày' },
    icon('flame'),
    h('span', {}, value, ' ngày'),
  );
  streakViews.push({ node, value });
  return node;
}

function updateChrome() {
  const progress = store.get();
  streakViews.forEach(({ node, value }) => {
    value.textContent = String(progress.streak);
    node.setAttribute('aria-label', `Chuỗi ngày học: ${progress.streak} ngày`);
  });
}

function updateNavigation(route) {
  let active = null;
  if (route.name === 'home') active = 'home';
  else if (route.name === 'topics' || route.name === 'topic') active = 'topics';
  else if (route.name === 'progress') active = 'progress';
  else if (route.name === 'words') active = 'words';
  else if (route.name === 'reading') active = 'reading';

  navLinks.forEach((link) => {
    if (link.dataset.route === active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}

function buildShell() {
  navLinks = [];
  themeButtons = [];
  streakViews = [];

  const sidebar = h(
    'aside',
    { class: 'sidebar' },
    createBrand(),
    h(
      'nav',
      { class: 'sidebar-nav', 'aria-label': 'Điều hướng chính' },
      NAV_ITEMS.map((item) => createNavLink(item, false)),
    ),
    h('div', { class: 'sidebar-foot' }, createStreakDisplay(), createThemeToggle('nav-link theme-toggle')),
  );

  const topbar = h(
    'header',
    { class: 'topbar' },
    createBrand(),
    h('div', { class: 'topbar-actions' }, createStreakDisplay(), createThemeToggle('btn btn-ghost theme-toggle')),
  );

  shellMain = h(
    'main',
    { id: 'main-content', class: 'main-content', tabindex: '-1' },
    h('p', { class: 'loading-text' }, 'Đang chuẩn bị nội dung…'),
  );

  const tabbar = h(
    'nav',
    { class: 'tabbar', 'aria-label': 'Điều hướng nhanh' },
    NAV_ITEMS.map((item) => createNavLink(item, true)),
  );

  appRoot.replaceChildren(sidebar, topbar, shellMain, tabbar);
  const skipLink = document.querySelector('.skip-link');
  if (skipLink) {
    skipLink.addEventListener('click', (event) => {
      event.preventDefault();
      window.scrollTo(0, 0);
      try {
        shellMain.focus({ preventScroll: true });
      } catch {
        shellMain.focus();
      }
    });
  }
  renderThemeButtons();
  updateChrome();
}

function shuffleArray(items) {
  const result = Array.isArray(items) ? items.slice() : [];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [result[index], result[randomIndex]] = [result[randomIndex], result[index]];
  }
  return result;
}

async function loadTopics() {
  try {
    const response = await fetch(new URL('../data/topics.json', import.meta.url));
    if (!response.ok) throw new Error('Không tải được dữ liệu chủ đề');
    const rawTopics = await response.json();
    if (!Array.isArray(rawTopics)) throw new Error('Dữ liệu chủ đề không hợp lệ');
    state.topics = rawTopics
      .filter((topic) => topic && Number.isInteger(Number(topic.id)))
      .map((topic) => ({
        id: Number(topic.id),
        en: typeof topic.en === 'string' ? topic.en : '',
        vi: typeof topic.vi === 'string' ? topic.vi : '',
      }));
  } catch {
    state.topics = [];
    state.dataError = 'Không tải được danh sách chủ đề. Hãy thử tải lại trang.';
  }
}

async function loadPacks() {
  const packLoaders = [
    () => import('../data/pack1.js'),
    () => import('../data/pack2.js'),
    () => import('../data/pack3.js'),
    () => import('../data/pack4.js'),
    () => import('../data/pack5.js'),
  ];

  const results = await Promise.all(
    packLoaders.map(async (loader) => {
      try {
        const imported = await loader();
        if (!Array.isArray(imported?.default)) throw new Error('Pack không hợp lệ');
        const topics = [];
        for (const rawTopic of imported.default) {
          const topicId = Number(rawTopic?.id);
          if (!Number.isInteger(topicId) || !Array.isArray(rawTopic.words)) continue;
          const words = rawTopic.words
            .filter((word) => word && typeof word.w === 'string' && word.w)
            .map((word) => ({ ...word, id: `${topicId}:${word.w}`, topicId }));
          topics.push({ id: topicId, words });
        }
        return { ok: true, topics };
      } catch {
        return { ok: false, topics: [] };
      }
    }),
  );

  state.packOk.clear();
  state.wordsByTopic.clear();
  state.allWords = [];
  state.wordById.clear();

  results.forEach((result, index) => {
    state.packOk.set(index + 1, result.ok);
    if (!result.ok) return;
    for (const topic of result.topics) {
      state.wordsByTopic.set(topic.id, topic.words);
      for (const word of topic.words) {
        state.allWords.push(word);
        state.wordById.set(word.id, word);
      }
    }
  });
}

async function loadGames() {
  await Promise.all(
    GAME_DEFS.map(async (definition) => {
      const gameState = state.games.get(definition.id);
      try {
        const imported = await GAME_LOADERS[definition.id]();
        const gameModule = imported?.default;
        if (!gameModule || typeof gameModule.mount !== 'function') return;
        gameState.module = gameModule;
        gameState.available = true;
        gameState.meta = {
          id: definition.id,
          title:
            typeof gameModule.title === 'string' && gameModule.title.trim()
              ? gameModule.title
              : definition.title,
          desc:
            typeof gameModule.desc === 'string' && gameModule.desc.trim()
              ? gameModule.desc
              : definition.desc,
        };
      } catch {
        gameState.available = false;
      }
    }),
  );
}

function isTopicAvailable(topicId) {
  const packNumber = Math.ceil(topicId / 10);
  return state.packOk.get(packNumber) === true && (state.wordsByTopic.get(topicId)?.length || 0) > 0;
}

function seenWords() {
  const progress = store.get();
  return state.allWords.filter((word) => Object.prototype.hasOwnProperty.call(progress.words, word.id));
}

function buildReviewWords() {
  const due = store.dueWords(state.allWords, 12);
  const seen = seenWords();
  if (seen.length < 8) return null;

  const review = due.slice(0, 12);
  if (review.length >= 8) return review;

  const used = new Set(review.map((word) => word.id));
  for (const word of seen) {
    if (review.length >= 8) break;
    if (used.has(word.id)) continue;
    used.add(word.id);
    review.push(word);
  }
  return review.length >= 8 ? review : null;
}

function wordLevel(word) {
  const wordId = typeof word === 'string' ? word : word?.id;
  if (!wordId) return 0;
  const entry = store.get().words[wordId];
  if (!entry) return 0;
  if (entry.box >= 3) return 3;
  if (entry.box === 2) return 2;
  return 1;
}

function syncApp() {
  app.topics = state.topics;
  app.wordsByTopic = state.wordsByTopic;
  app.allWords = state.allWords;
  app.games = GAME_DEFS.map((definition) => {
    const gameState = state.games.get(definition.id);
    return {
      id: definition.id,
      title: gameState?.meta?.title || definition.title,
      desc: gameState?.meta?.desc || definition.desc,
      available: Boolean(gameState?.available),
    };
  });
  app.lastResult = lastResult;
}

function normalizeGameResult(result) {
  const correctValue = Number(result?.correct);
  const totalValue = Number(result?.total);
  const scoreValue = Number(result?.score);
  const correct = Number.isFinite(correctValue) ? Math.max(0, Math.trunc(correctValue)) : 0;
  const total = Number.isFinite(totalValue) ? Math.max(0, Math.trunc(totalValue)) : 0;
  const score = Number.isFinite(scoreValue) ? scoreValue : correct;
  return { score, correct, total };
}

function missedWordsFor(missedIds) {
  return [...missedIds].map((wordId) => state.wordById.get(wordId) || { id: wordId, w: wordId, vi: '' });
}

function replaceRoute(hash) {
  try {
    window.history.replaceState(null, '', hash);
  } catch {
    window.location.hash = hash;
  }
}

function syncAppHeight() {
  const viewportHeight = window.visualViewport?.height;
  const height =
    Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : window.innerHeight;
  if (Number.isFinite(height) && height > 0) {
    document.documentElement.style.setProperty('--app-vh', `${Math.round(height)}px`);
  }
}

function removeFocusListeners() {
  if (!focusListenersAttached) return;
  window.removeEventListener('resize', syncAppHeight);
  window.visualViewport?.removeEventListener('resize', syncAppHeight);
  focusListenersAttached = false;
}

function enterFocusMode() {
  removeFocusListeners();
  document.documentElement.dataset.focus = 'true';
  syncAppHeight();
  window.addEventListener('resize', syncAppHeight);
  window.visualViewport?.addEventListener('resize', syncAppHeight);
  focusListenersAttached = true;
}

function exitFocusMode() {
  removeFocusListeners();
  document.documentElement.removeAttribute('data-focus');
  document.documentElement.style.removeProperty('--app-vh');
}

function focusHeadingElement(heading, shouldScroll) {
  if (shouldScroll) window.scrollTo(0, 0);
  if (!heading) return;
  if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
  try {
    heading.focus({ preventScroll: true });
  } catch {
    heading.focus();
  }
}

function focusRouteHeading() {
  const heading = shellMain?.querySelector('h1');
  if (heading) {
    focusHeadingElement(heading, true);
    return;
  }
  if (shellMain) {
    window.scrollTo(0, 0);
    try {
      shellMain.focus({ preventScroll: true });
    } catch {
      shellMain.focus();
    }
  }
}

function renderEmpty(title, message, href = '#/', linkLabel = 'Về trang chủ') {
  if (!shellMain) return;
  shellMain.replaceChildren(
    h(
      'section',
      { class: 'page' },
      h(
        'div',
        { class: 'empty' },
        h('h1', { class: 'section-title', text: title }),
        h('p', { text: message }),
        h('a', { class: 'btn btn-primary', href }, linkLabel),
      ),
    ),
  );
}

function renderViewFailure() {
  renderEmpty(
    'Không thể hiển thị trang',
    'Nội dung trang này chưa sẵn sàng. Bạn hãy thử lại hoặc quay về trang chủ.',
    '#/',
  );
}

function callCleanup(cleanup) {
  if (typeof cleanup !== 'function') return;
  try {
    const result = cleanup();
    if (result && typeof result.catch === 'function') result.catch(() => {});
  } catch {
  }
}

function runActiveViewCleanup() {
  const cleanup = activeViewCleanup;
  activeViewCleanup = null;
  callCleanup(cleanup);
}

function invokeCleanup(session, cleanup) {
  if (typeof cleanup !== 'function' || session.cleanupCalled) return;
  session.cleanupCalled = true;
  session.cleanup = null;
  callCleanup(cleanup);
}

function runCleanup(session) {
  if (!session) return;
  const wasActive = activeSession === session;
  session.active = false;
  if (wasActive) activeSession = null;
  if (session.cleanup) invokeCleanup(session, session.cleanup);
  if (wasActive) exitFocusMode();
}

function leaveActiveGame() {
  if (activeSession) runCleanup(activeSession);
}

function startGame(gameId, scope, words, meta, backHash) {
  const gameState = state.games.get(gameId);

  enterFocusMode();
  const closeButton = h(
    'button',
    {
      class: 'btn btn-ghost focus-close',
      type: 'button',
      'aria-label': 'Thoát',
      title: 'Thoát',
      onClick: () => {
        leaveActiveGame();
        navigate(backHash);
      },
    },
    icon('close'),
  );
  const title = h('h1', { class: 'focus-title', tabindex: '-1', text: meta.title });
  const gameRoot = h('div', { class: 'game-root' });
  const muteButton = h('button', { class: 'btn btn-ghost focus-close focus-mute', type: 'button' });
  const renderMute = () => {
    const label = sfx.isMuted() ? 'Bật âm thanh hiệu ứng' : 'Tắt âm thanh hiệu ứng';
    muteButton.replaceChildren(icon(sfx.isMuted() ? 'mute' : 'speaker'));
    muteButton.setAttribute('aria-label', label);
    muteButton.setAttribute('title', label);
  };
  // Keeps the phone keyboard open while toggling.
  muteButton.addEventListener('pointerdown', (event) => event.preventDefault());
  muteButton.addEventListener('click', () => {
    sfx.setMuted(!sfx.isMuted());
    renderMute();
  });
  renderMute();
  // Shown during play; goes back to the level picker.
  const levelButton = h('button', {
    class: 'btn btn-ghost focus-level',
    type: 'button',
    title: 'Chọn lại mức độ (chơi lại)',
    onClick: () => {
      leaveActiveGame();
      renderRoute();
    },
  });
  levelButton.hidden = true;
  const screen = h(
    'section',
    { class: 'focus-screen' },
    h('header', { class: 'focus-bar' }, closeButton, title, levelButton, muteButton),
    gameRoot,
  );
  shellMain.replaceChildren(screen);
  focusHeadingElement(title, true);

  const gameWords = words.slice();
  const session = {
    active: true,
    finished: false,
    cleanup: null,
    cleanupCalled: false,
    missedIds: new Set(),
  };
  activeSession = session;

  const context = {
    words: gameWords,
    allWords: state.allWords.slice(),
    shuffle: shuffleArray,
    level: readLevel(),
    // sound: false when the game plays its own effect for this answer.
    record(wordId, correct, { sound = true } = {}) {
      if (!session.active || session.finished || activeSession !== session) return;
      store.record(wordId, Boolean(correct));
      if (!correct) session.missedIds.add(wordId);
      if (sound) sfx.play(correct ? 'correct' : 'wrong');
    },
    speak(text) {
      return speak(text);
    },
    sfx(name) {
      if (session.active && activeSession === session) sfx.play(name);
    },
    finish(result) {
      if (!session.active || session.finished || activeSession !== session) return;
      session.finished = true;
      const normalized = normalizeGameResult(result);
      const xpEarned = normalized.correct * 10;
      store.addXp(xpEarned);
      // Delayed so it does not cover the last answer's effect.
      sfx.play(normalized.correct * 2 >= normalized.total && normalized.correct > 0 ? 'win' : 'lose', 0.4);
      const missed = missedWordsFor(session.missedIds);
      runCleanup(session);

      lastResult = {
        gameId,
        scope,
        title: meta.title,
        result: normalized,
        missed,
        xpEarned,
      };
      replaceRoute(`#/result/${gameId}/${scope}`);
      renderRoute();
    },
  };

  // Runs inside the tap on a level, so the game may start audio right away.
  function begin(levelId, levelName) {
    if (!session.active) return false;
    context.level = levelId;
    try {
      storage?.setItem(LEVEL_KEY, levelId);
    } catch {}
    levelButton.textContent = levelName;
    levelButton.setAttribute('aria-label', `Mức ${levelName}. Chọn lại mức độ`);
    levelButton.hidden = false;
    gameRoot.replaceChildren();

    let cleanup;
    try {
      cleanup = gameState.module.mount(gameRoot, context);
    } catch {
      runCleanup(session);
      if (!session.finished) {
        renderEmpty(
          'Không thể mở trò chơi',
          'Trò chơi gặp lỗi khi khởi động. Hãy chọn trò chơi khác.',
          backHash,
        );
        focusRouteHeading();
      }
      return true;
    }

    if (typeof cleanup === 'function') {
      if (session.active) session.cleanup = cleanup;
      else invokeCleanup(session, cleanup);
    }
    return true;
  }

  const last = readLevel();
  const choices = LEVELS.map(([id, name, hint]) =>
    h(
      'button',
      {
        class: `btn level-choice${id === last ? ' btn-primary' : ''}`,
        type: 'button',
        onClick: () => begin(id, name),
      },
      h('strong', {}, name),
      h('span', {}, hint),
    ),
  );
  gameRoot.replaceChildren(
    h('div', { class: 'level-picker' }, h('h2', {}, 'Chọn mức độ'), ...choices),
  );
  return true;
}

function renderGameRoute(gameId, rawScope) {
  const gameState = state.games.get(gameId);
  if (!gameState || !GAME_DEFS.some((game) => game.id === gameId)) {
    renderEmpty('Không tìm thấy trò chơi', 'Trò chơi này không tồn tại.', '#/');
    return false;
  }

  if (!gameState.available) {
    renderEmpty(
      `${gameState.meta.title} — Sắp có`,
      'Trò chơi này sắp có. Hãy chọn một trò chơi khác nhé.',
      '#/',
    );
    return false;
  }

  let words;
  let backHash;
  if (rawScope === 'review') {
    words = buildReviewWords();
    backHash = '#/';
    if (!words) {
      renderEmpty(
        'Chưa đủ từ để ôn tập',
        'Hãy học ít nhất 8 từ khác nhau để mở phiên ôn tập.',
        '#/',
      );
      return false;
    }
  } else {
    const topicId = Number(rawScope);
    if (!Number.isInteger(topicId) || String(topicId) !== rawScope) {
      renderEmpty('Đường dẫn không hợp lệ', 'Không tìm thấy chủ đề cho trò chơi này.', '#/');
      return false;
    }
    const topic = state.topics.find((item) => item.id === topicId);
    words = state.wordsByTopic.get(topicId);
    backHash = `#/topic/${topicId}`;
    if (!topic || !isTopicAvailable(topicId) || !words || words.length === 0) {
      renderEmpty(
        'Chủ đề chưa sẵn sàng',
        'Bộ từ của chủ đề này sắp có hoặc chưa tải được.',
        '#/',
      );
      return false;
    }
  }

  return startGame(gameId, rawScope, words, gameState.meta, backHash);
}

function parseRoute() {
  const raw = (window.location.hash || '#/').replace(/^#\/?/, '');
  let parts;
  try {
    parts = raw
      .split('?')[0]
      .split('/')
      .filter(Boolean)
      .map((part) => decodeURIComponent(part));
  } catch {
    return { name: 'not-found' };
  }

  if (parts.length === 0) return { name: 'home' };
  if (parts.length === 1 && parts[0] === 'topics') return { name: 'topics' };
  if (parts.length === 1 && parts[0] === 'progress') return { name: 'progress' };
  if (parts.length === 1 && parts[0] === 'words') return { name: 'words' };
  if (parts[0] === 'reading' && parts.length <= 2) return { name: 'reading' };
  if (parts[0] === 'topic' && parts.length === 2) return { name: 'topic', topicId: parts[1] };
  if (parts[0] === 'game' && parts.length === 3) {
    return { name: 'game', gameId: parts[1], scope: parts[2] };
  }
  if (parts[0] === 'result' && parts.length === 3) {
    return { name: 'result', gameId: parts[1], scope: parts[2] };
  }
  return { name: 'not-found' };
}

async function renderViewRoute(route, requestId, focusHeading) {
  const loader = VIEW_LOADERS[route.name];
  if (!loader) {
    renderViewFailure();
    if (focusHeading) focusRouteHeading();
    return;
  }

  try {
    const imported = await loader();
    if (requestId !== routeRequest) return;
    const view = imported?.render ? imported : imported?.default;
    if (!view || typeof view.render !== 'function') throw new Error('View không hợp lệ');
    const host = h('div');
    shellMain.replaceChildren(host);
    const cleanup = view.render(host, app);
    if (requestId !== routeRequest) {
      callCleanup(cleanup);
      return;
    }
    activeViewCleanup = typeof cleanup === 'function' ? cleanup : null;
  } catch {
    if (requestId !== routeRequest) return;
    activeViewCleanup = null;
    renderViewFailure();
  }

  if (requestId !== routeRequest) return;
  if (focusHeading) focusRouteHeading();
}

async function renderRoute({ focusHeading = true } = {}) {
  runActiveViewCleanup();
  leaveActiveGame();
  exitFocusMode();

  const requestId = ++routeRequest;
  const route = parseRoute();
  syncApp();

  if (route.name === 'result') {
    app.lastResult =
      lastResult && lastResult.gameId === route.gameId && lastResult.scope === route.scope
        ? lastResult
        : null;
  }

  updateNavigation(route);
  updateChrome();

  if (route.name === 'home' || route.name === 'topics' || route.name === 'topic' || route.name === 'progress' || route.name === 'words' || route.name === 'reading' || route.name === 'result') {
    shellMain.replaceChildren();
    await renderViewRoute(route, requestId, focusHeading);
    return;
  }

  if (route.name === 'game') {
    const started = renderGameRoute(route.gameId, route.scope);
    if (!started && focusHeading) focusRouteHeading();
    return;
  }

  renderEmpty('Không tìm thấy trang', 'Đường dẫn này không tồn tại trong DTOEIC.', '#/');
  if (focusHeading) focusRouteHeading();
}

function navigate(hash) {
  const target = typeof hash === 'string' && hash ? hash : '#/';
  if (window.location.hash === target) renderRoute();
  else window.location.hash = target;
}

async function init() {
  if (!appRoot) return;
  buildShell();
  await Promise.all([loadTopics(), loadPacks(), loadGames()]);
  syncApp();
  updateChrome();
  window.addEventListener('hashchange', () => renderRoute());
  window.addEventListener('pagehide', leaveActiveGame);
  await renderRoute();
}

init();
