import { createStore } from './store.js';
import { speak } from './speech.js';

const app = document.getElementById('app');

let storage = null;
try {
  storage = window.localStorage;
} catch {
  storage = null;
}

const store = createStore(storage);

const GAME_DEFS = [
  { id: 'match', title: 'Ghép cặp', icon: '🧩', desc: 'Nối từ tiếng Anh với nghĩa tiếng Việt.' },
  { id: 'quiz', title: 'Trắc nghiệm', icon: '❓', desc: 'Chọn đáp án đúng thật nhanh.' },
  { id: 'listen', title: 'Luyện nghe', icon: '🎧', desc: 'Nghe phát âm và nhận diện từ.' },
  { id: 'scramble', title: 'Xáo chữ', icon: '🔤', desc: 'Sắp xếp các chữ cái thành từ.' },
  { id: 'rain', title: 'Mưa từ', icon: '🌧️', desc: 'Bắt từ đúng trước khi rơi.' },
];

const GAME_LOADERS = {
  match: () => import('./games/match.js'),
  quiz: () => import('./games/quiz.js'),
  listen: () => import('./games/listen.js'),
  scramble: () => import('./games/scramble.js'),
  rain: () => import('./games/rain.js'),
};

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

function appendChildren(node, children) {
  for (const child of children) {
    if (Array.isArray(child)) {
      appendChildren(node, child);
    } else if (child === null || child === undefined || child === false) {
      continue;
    } else if (typeof child === 'object' && typeof child.nodeType === 'number') {
      node.append(child);
    } else {
      node.append(document.createTextNode(String(child)));
    }
  }
}

function h(tag, options = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(options)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') {
      node.className = value;
    } else if (key === 'text') {
      node.textContent = value;
    } else if (key === 'dataset') {
      for (const [dataKey, dataValue] of Object.entries(value)) node.setAttribute(`data-${dataKey}`, String(dataValue));
    } else if (key === 'style') {
      Object.assign(node.style, value);
    } else if (key === 'on') {
      for (const [eventName, listener] of Object.entries(value)) node.addEventListener(eventName, listener);
    } else if (/^on[A-Z]/.test(key) && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === 'aria') {
      for (const [ariaKey, ariaValue] of Object.entries(value)) node.setAttribute(`aria-${ariaKey}`, String(ariaValue));
    } else if (value === true) {
      node.setAttribute(key, '');
    } else if (key in node) {
      try {
        node[key] = value;
      } catch {
        node.setAttribute(key, String(value));
      }
    } else {
      node.setAttribute(key, String(value));
    }
  }
  appendChildren(node, children);
  return node;
}

function searchKey(value) {
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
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
          title: typeof gameModule.title === 'string' && gameModule.title.trim() ? gameModule.title : definition.title,
          icon: typeof gameModule.icon === 'string' && gameModule.icon.trim() ? gameModule.icon : definition.icon,
          desc: typeof gameModule.desc === 'string' && gameModule.desc.trim() ? gameModule.desc : definition.desc,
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

function firstAvailableGameId() {
  return GAME_DEFS.find((game) => state.games.get(game.id)?.available)?.id || GAME_DEFS[0].id;
}

function brandLink() {
  return h(
    'a',
    { class: 'brand', href: '#/', aria: { label: 'TOEIC Quest — về trang chủ' } },
    h('span', { class: 'brand-mark', aria: { hidden: 'true' } }, 'TQ'),
    h('span', {}, 'TOEIC Quest'),
  );
}

function topbar(progress, includeReset = true) {
  const right = h(
    'div',
    { class: 'topbar-right' },
    h('span', { class: 'chip stat-chip' }, '⭐ XP ', h('strong', { text: String(progress.xp) })),
    h('span', { class: 'chip stat-chip' }, '🔥 ', h('strong', { text: String(progress.streak) }), ' ngày'),
  );

  if (includeReset) {
    const resetButton = h(
      'button',
      {
        class: 'btn btn-danger btn-small',
        type: 'button',
        onClick: () => {
          if (typeof window.confirm !== 'function') return;
          if (!window.confirm('Bạn có chắc muốn xóa toàn bộ tiến độ?')) return;
          store.reset();
          renderHome();
        },
      },
      'Xóa tiến độ',
    );
    right.append(resetButton);
  }

  return h('header', { class: 'topbar' }, h('div', { class: 'topbar-left' }, brandLink()), right);
}

function renderTopicCard(topic) {
  const available = isTopicAvailable(topic.id);
  const words = state.wordsByTopic.get(topic.id) || [];
  const mastery = available ? store.topicMastery(words) : 0;
  const fill = h('span', { class: 'mastery-fill' });
  fill.style.width = `${mastery}%`;

  const card = h(
    'button',
    {
      class: 'topic-card',
      type: 'button',
      disabled: !available,
      aria: { label: `${topic.en} — ${topic.vi}${available ? `, thành thạo ${mastery}%` : ', sắp có'}` },
      onClick: () => {
        if (available) navigate(`#/topic/${topic.id}`);
      },
    },
    h(
      'span',
      { class: 'topic-card-head' },
      h(
        'span',
        {},
        h('span', { class: 'topic-number' }, `CHỦ ĐỀ ${String(topic.id).padStart(2, '0')}`),
        h('span', { class: 'topic-title', text: topic.en }),
        h('span', { class: 'topic-vi', text: topic.vi }),
      ),
      available ? null : h('span', { class: 'chip soon-badge' }, 'Sắp có'),
    ),
    h(
      'span',
      { class: 'topic-mastery' },
      h(
        'span',
        { class: 'mastery-label' },
        h('span', {}, 'Thành thạo'),
        h('span', {}, `${mastery}%`),
      ),
      h('span', {
        class: 'mastery-bar',
        role: 'progressbar',
        aria: { label: `${topic.en}: ${mastery}%`, valuemin: 0, valuemax: 100, valuenow: mastery },
      }, fill),
    ),
  );

  return {
    node: card,
    key: searchKey(`${topic.id} ${topic.en} ${topic.vi}`),
  };
}

function renderHome() {
  const progress = store.get();
  const seen = seenWords();
  const reviewWords = buildReviewWords();
  const dueCount = store.dueWords(state.allWords, 12).length;
  const reviewGameId = firstAvailableGameId();
  const reviewAvailable = Boolean(reviewWords) && seen.length >= 8;
  const screen = h('section', { class: 'home-screen' }, topbar(progress));

  let reviewHintText = '';
  if (seen.length < 8) {
    reviewHintText = `Cần ít nhất 8 từ đã học để mở phần ôn tập (hiện có ${seen.length}).`;
  } else if (!reviewWords) {
    reviewHintText = 'Chưa thể tạo bộ ôn tập. Hãy học thêm vài từ nữa nhé.';
  } else if (dueCount > 0) {
    reviewHintText = `Ưu tiên ${dueCount} từ đến hạn, tổng cộng ${reviewWords.length} từ trong phiên ôn.`;
  } else {
    reviewHintText = `Bộ ôn gồm ${reviewWords.length} từ đã học để bạn nhớ lâu hơn.`;
  }

  const reviewButton = h(
    'button',
    {
      class: 'btn btn-primary',
      type: 'button',
      disabled: !reviewAvailable,
      aria: { describedby: 'review-hint' },
      onClick: () => {
        if (!buildReviewWords()) return;
        navigate(`#/game/${state.games.get("quiz").available ? "quiz" : firstAvailableGameId()}/review`);
      },
    },
    'Ôn lại hôm nay',
  );

  const hero = h(
    'div',
    { class: 'hero' },
    h(
      'div',
      {},
      h('span', { class: 'chip' }, '🎯 600 từ TOEIC • 50 chủ đề'),
      h('h1', {}, 'Học từ vựng, chơi là nhớ!'),
      h('p', {}, 'Mỗi chủ đề có 12 từ thiết yếu và 5 trò chơi ngắn. Học đều mỗi ngày để giữ chuỗi lửa nhé.'),
    ),
    h(
      'div',
      { class: 'hero-actions' },
      h(
        'div',
        { class: 'review-wrap' },
        reviewButton,
        h('p', { class: 'review-hint', id: 'review-hint', text: reviewHintText }),
      ),
    ),
  );
  screen.append(hero);

  const searchInput = h('input', {
    class: 'search-box',
    type: 'search',
    placeholder: 'Tìm chủ đề bằng tiếng Anh hoặc tiếng Việt…',
    aria: { label: 'Tìm chủ đề' },
    autocomplete: 'off',
  });
  const topicCount = h('p', { class: 'topic-count' });
  const topicGrid = h('div', { class: 'topic-grid' });
  const allCards = state.topics.map(renderTopicCard);

  function updateTopics() {
    const query = searchKey(searchInput.value);
    const shown = query ? allCards.filter((card) => card.key.includes(query)) : allCards;
    if (shown.length === 0) {
      const message = state.dataError || 'Không tìm thấy chủ đề phù hợp.';
      topicGrid.replaceChildren(h('div', { class: 'empty-state' }, message));
      topicCount.textContent = '0 chủ đề';
      return;
    }
    topicGrid.replaceChildren(...shown.map((card) => card.node));
    topicCount.textContent = query
      ? `Hiển thị ${shown.length} / ${allCards.length} chủ đề`
      : `${allCards.length} chủ đề`;
  }

  searchInput.addEventListener('input', updateTopics);

  const toolbar = h(
    'div',
    { class: 'home-toolbar' },
    h(
      'label',
      { class: 'search-wrap' },
      h('span', { class: 'search-icon', aria: { hidden: 'true' } }, '🔎'),
      searchInput,
    ),
    topicCount,
  );
  screen.append(toolbar, topicGrid);

  updateTopics();
  app.replaceChildren(screen);
}

function screenHeader(title, subtitle, backHash, onBack = null) {
  const backButton = h(
    'button',
    {
      class: 'btn back-btn',
      type: 'button',
      aria: { label: 'Quay lại' },
      onClick: () => {
        if (onBack) onBack();
        else navigate(backHash);
      },
    },
    '← Quay lại',
  );

  return h(
    'header',
    { class: 'screen-header' },
    backButton,
    h(
      'div',
      { class: 'screen-heading' },
      h('h1', { text: title }),
      subtitle ? h('p', { text: subtitle }) : null,
    ),
  );
}

function renderWordCard(word) {
  return h(
    'article',
    { class: 'word-card' },
    h(
      'div',
      { class: 'word-top' },
      h(
        'div',
        { class: 'word-main' },
        h(
          'h2',
          { class: 'word-title' },
          h('span', { text: word.w }),
          word.pos ? h('span', { class: 'word-pos', text: `(${word.pos})` }) : null,
        ),
        word.ipa ? h('div', { class: 'word-ipa', text: word.ipa }) : null,
      ),
      h(
        'button',
        {
          class: 'btn word-speak',
          type: 'button',
          title: `Nghe phát âm ${word.w}`,
          aria: { label: `Nghe phát âm ${word.w}` },
          onClick: () => speak(word.w),
        },
        '🔊',
      ),
    ),
    h('p', { class: 'word-vi', text: word.vi || '' }),
    h(
      'p',
      { class: 'word-example' },
      word.ex || '',
      word.exVi ? h('span', { class: 'word-example-vi', text: word.exVi }) : null,
    ),
  );
}

function renderGameLauncher(topicId) {
  const buttons = GAME_DEFS.map((definition) => {
    const gameState = state.games.get(definition.id);
    const meta = gameState.meta;
    return h(
      'button',
      {
        class: 'btn game-card',
        type: 'button',
        disabled: !gameState.available,
        aria: {
          label: gameState.available
            ? `${meta.title}: ${meta.desc}`
            : `${meta.title}: sắp có`,
        },
        onClick: () => {
          if (gameState.available) navigate(`#/game/${definition.id}/${topicId}`);
        },
      },
      h('span', { class: 'game-icon', aria: { hidden: 'true' } }, meta.icon),
      h('span', { class: 'game-title', text: meta.title }),
      h('span', { class: 'game-desc', text: meta.desc }),
      gameState.available ? null : h('span', { class: 'chip soon-badge' }, 'Sắp có'),
    );
  });

  return h(
    'aside',
    { class: 'game-panel', aria: { label: 'Chọn trò chơi' } },
    h('h2', {}, 'Chơi ngay'),
    h('div', { class: 'game-grid' }, buttons),
  );
}

function renderTopic(topicId) {
  const topic = state.topics.find((item) => item.id === topicId);
  if (!topic) {
    renderMessage('Không tìm thấy chủ đề', 'Chủ đề này không tồn tại hoặc đã bị di chuyển.', '#/');
    return;
  }

  const words = state.wordsByTopic.get(topicId) || [];
  const available = isTopicAvailable(topicId);
  if (!available) {
    renderMessage(
      `${topic.en} — Sắp có`,
      'Bộ từ của chủ đề này chưa sẵn sàng. Bạn hãy quay lại sau nhé.',
      '#/',
    );
    return;
  }

  const mastery = store.topicMastery(words);
  const screen = h(
    'section',
    { class: 'topic-screen' },
    screenHeader(topic.en, topic.vi, '#/'),
    h(
      'div',
      { class: 'topic-summary' },
      h('span', { class: 'chip' }, `📚 ${words.length} từ`),
      h('span', { class: 'chip' }, `📈 Thành thạo ${mastery}%`),
      h('span', { class: 'chip' }, '🎮 5 trò chơi'),
    ),
    h(
      'div',
      { class: 'topic-layout' },
      h('div', { class: 'word-list' }, words.map(renderWordCard)),
      renderGameLauncher(topicId),
    ),
  );
  app.replaceChildren(screen);
}

function invokeCleanup(session, cleanup) {
  if (typeof cleanup !== 'function' || session.cleanupCalled) return;
  session.cleanupCalled = true;
  session.cleanup = null;
  try {
    const result = cleanup();
    if (result && typeof result.catch === 'function') result.catch(() => {});
  } catch {
  }
}

function runCleanup(session) {
  if (!session) return;
  session.active = false;
  if (activeSession === session) activeSession = null;
  const cleanup = session.cleanup;
  if (cleanup) invokeCleanup(session, cleanup);
}

function leaveActiveGame() {
  if (activeSession) runCleanup(activeSession);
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

function startGame(gameId, scope, words, meta, backHash) {
  const gameState = state.games.get(gameId);
  const screen = h(
    'section',
    { class: 'game-screen', dataset: { game: gameId } },
    screenHeader(meta.title, scope === 'review' ? 'Ôn tập tổng hợp' : state.topics.find((topic) => String(topic.id) === scope)?.vi || 'Luyện từ vựng', backHash, () => {
      leaveActiveGame();
      navigate(backHash);
    }),
  );
  const gameRoot = h('div', { class: 'game-root' });
  screen.append(gameRoot);
  app.replaceChildren(screen);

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
    record(wordId, correct) {
      if (!session.active || session.finished || activeSession !== session) return;
      store.record(wordId, Boolean(correct));
      if (!correct) session.missedIds.add(wordId);
    },
    speak(text) {
      return speak(text);
    },
    finish(result) {
      if (!session.active || session.finished || activeSession !== session) return;
      session.finished = true;
      const normalized = normalizeGameResult(result);
      const xpEarned = normalized.correct * 10;
      store.addXp(xpEarned);
      const missed = missedWordsFor(session.missedIds);
      runCleanup(session);

      lastResult = {
        key: `${gameId}/${scope}`,
        gameId,
        scope,
        title: meta.title,
        result: normalized,
        missed,
        xpEarned,
      };
      replaceRoute(`#/result/${gameId}/${scope}`);
      renderResultScreen(lastResult);
    },
  };

  let cleanup;
  try {
    cleanup = gameState.module.mount(gameRoot, context);
  } catch {
    runCleanup(session);
    if (!session.finished) {
      renderMessage('Không thể mở trò chơi', 'Trò chơi gặp lỗi khi khởi động. Hãy chọn trò chơi khác.', backHash);
    }
    return;
  }

  if (typeof cleanup === 'function') {
    if (session.active) session.cleanup = cleanup;
    else invokeCleanup(session, cleanup);
  }
}

function renderGameRoute(gameId, rawScope) {
  const gameState = state.games.get(gameId);
  if (!gameState || !GAME_DEFS.some((game) => game.id === gameId)) {
    renderMessage('Không tìm thấy trò chơi', 'Trò chơi này không tồn tại.', '#/');
    return;
  }

  if (!gameState.available) {
    renderMessage(
      `${gameState.meta.title} — Sắp có`,
      'Trò chơi này sắp có. Hãy chọn một trò chơi khác nhé.',
      rawScope === 'review' ? '#/' : '#/',
    );
    return;
  }

  let scope = rawScope;
  let words;
  let backHash;

  if (scope === 'review') {
    words = buildReviewWords();
    backHash = '#/';
    if (!words) {
      renderMessage('Chưa đủ từ để ôn tập', 'Hãy học ít nhất 8 từ khác nhau để mở phiên ôn tập.', '#/');
      return;
    }
  } else {
    const topicId = Number(scope);
    if (!Number.isInteger(topicId) || String(topicId) !== scope) {
      renderMessage('Đường dẫn không hợp lệ', 'Không tìm thấy chủ đề cho trò chơi này.', '#/');
      return;
    }
    const topic = state.topics.find((item) => item.id === topicId);
    words = state.wordsByTopic.get(topicId);
    backHash = `#/topic/${topicId}`;
    if (!topic || !isTopicAvailable(topicId) || !words || words.length === 0) {
      renderMessage('Chủ đề chưa sẵn sàng', 'Bộ từ của chủ đề này sắp có hoặc chưa tải được.', '#/');
      return;
    }
  }

  startGame(gameId, scope, words, gameState.meta, backHash);
}

function renderResultScreen(data) {
  const { result, title, gameId, scope, missed, xpEarned } = data;
  const percentage = result.total > 0 ? Math.round((result.correct / result.total) * 100) : 0;
  const otherGameHash = scope === 'review' ? '#/' : `#/topic/${scope}`;

  const missedContent = missed.length
    ? h(
        'ul',
        { class: 'missed-list' },
        missed.map((word) =>
          h(
            'li',
            { class: 'missed-item' },
            h('strong', { text: word.w }),
            h('span', { text: word.vi || 'Cần ôn thêm từ này' }),
          ),
        ),
      )
    : h('div', { class: 'empty-state' }, 'Không có từ nào bị sai. Tuyệt vời!');

  const replayButton = h(
    'button',
    {
      class: 'btn btn-primary',
      type: 'button',
      onClick: () => navigate(`#/game/${gameId}/${scope}`),
    },
    'Chơi lại',
  );
  const othersButton = h(
    'button',
    {
      class: 'btn btn-secondary',
      type: 'button',
      onClick: () => navigate(otherGameHash),
    },
    'Chọn game khác',
  );

  const screen = h(
    'section',
    { class: 'result-screen' },
    topbar(store.get(), false),
    h(
      'div',
      { class: 'result-hero' },
      h('span', { class: 'chip' }, `🎮 ${title}`),
      h('h1', {}, 'Hoàn thành!'),
      h(
        'div',
        { class: 'result-score', aria: { label: `Điểm ${result.score}` } },
        h('strong', { text: String(result.score) }),
        h('span', {}, 'Điểm'),
      ),
      h(
        'div',
        { class: 'result-stats' },
        h(
          'div',
          { class: 'result-stat' },
          h('span', {}, 'Trả lời đúng'),
          h('strong', { text: `${result.correct}/${result.total}` }),
        ),
        h(
          'div',
          { class: 'result-stat' },
          h('span', {}, 'XP nhận được'),
          h('strong', { text: `+${xpEarned} XP` }),
        ),
      ),
      h('span', { class: 'chip' }, `🎯 Chính xác ${percentage}%`),
      h('div', { class: 'result-actions' }, replayButton, othersButton),
    ),
    h(
      'div',
      { class: 'result-details card' },
      h('h2', { class: 'section-title' }, `Từ cần ôn lại (${missed.length})`),
      missedContent,
    ),
  );

  app.replaceChildren(screen);
}

function renderResultRoute(gameId, scope) {
  const key = `${gameId}/${scope}`;
  if (lastResult && lastResult.key === key) {
    renderResultScreen(lastResult);
    return;
  }
  renderMessage('Kết quả không còn', 'Kết quả phiên chơi không được lưu. Hãy bắt đầu một trò chơi mới nhé.', '#/');
}

function renderMessage(title, text, backHash = '#/', backLabel = 'Về trang chủ') {
  const screen = h(
    'section',
    { class: 'message-screen' },
    h(
      'div',
      { class: 'card message-card' },
      h('h1', { text: title }),
      h('p', { text }),
      h(
        'button',
        {
          class: 'btn btn-primary',
          type: 'button',
          onClick: () => navigate(backHash),
        },
        backLabel,
      ),
    ),
  );
  app.replaceChildren(screen);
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
  if (parts[0] === 'topic' && parts.length === 2) return { name: 'topic', topicId: parts[1] };
  if (parts[0] === 'game' && parts.length === 3) return { name: 'game', gameId: parts[1], scope: parts[2] };
  if (parts[0] === 'result' && parts.length === 3) return { name: 'result', gameId: parts[1], scope: parts[2] };
  return { name: 'not-found' };
}

function renderRoute() {
  leaveActiveGame();
  const route = parseRoute();
  switch (route.name) {
    case 'home':
      renderHome();
      break;
    case 'topic':
      renderTopic(Number(route.topicId));
      break;
    case 'game':
      renderGameRoute(route.gameId, route.scope);
      break;
    case 'result':
      renderResultRoute(route.gameId, route.scope);
      break;
    default:
      renderMessage('Không tìm thấy trang', 'Đường dẫn này không tồn tại trong TOEIC Quest.', '#/');
  }
}

function navigate(hash) {
  if (window.location.hash === hash) {
    renderRoute();
  } else {
    window.location.hash = hash;
  }
}

async function init() {
  if (!app) return;
  await Promise.all([loadTopics(), loadPacks(), loadGames()]);
  window.addEventListener('hashchange', renderRoute);
  window.addEventListener('pagehide', leaveActiveGame);
  renderRoute();
}

init();
