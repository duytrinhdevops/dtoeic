import { h, highlight } from '../dom.js';
import { icon } from '../icons.js';

function resolveTopicId(container, app) {
  const explicitCandidates = [
    app?.route?.topicId,
    app?.currentRoute?.topicId,
    app?.topicId,
    container?.dataset?.topicId,
  ];
  for (const value of explicitCandidates) {
    if (value !== null && value !== undefined && value !== '') return Number(value);
  }

  const hash = globalThis.location?.hash || '';
  const parts = hash.replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean);
  if (parts[0] !== 'topic' || !parts[1]) return NaN;
  try {
    return Number(decodeURIComponent(parts[1]));
  } catch {
    return NaN;
  }
}

function createWordEntry(word, app) {
  const meaning = h('p', { class: 'word-meaning', lang: 'vi', text: word.vi });
  const exampleParts = word.w ? highlight(word.ex || '', word.w) : [word.ex || ''];
  const example = h('p', { class: 'word-example', lang: 'en' }, exampleParts);
  const exampleVi = h('p', { class: 'word-example-vi', lang: 'vi', text: word.exVi });
  const reveal = h(
    'button',
    {
      class: 'btn btn-small btn-block word-reveal',
      type: 'button',
      hidden: true,
      'aria-label': `Hiện nghĩa của ${word.w}`,
    },
    'Hiện nghĩa',
  );
  const speak = h(
    'button',
    {
      class: 'btn word-speak',
      type: 'button',
      'aria-label': `Phát âm ${word.w}`,
      onClick: () => {
        if (typeof app?.speak === 'function') app.speak(word.w);
      },
    },
    icon('speaker', 20),
  );
  const entry = h(
    'li',
    { class: 'word-entry', tabindex: -1 },
    h(
      'div',
      { class: 'word-entry-top' },
      h(
        'div',
        { class: 'word-entry-heading' },
        h('h3', { class: 'word word-headword', lang: 'en', text: word.w }),
        h('span', { class: 'word-pos', lang: 'en', text: word.pos }),
        h('span', { class: 'word-ipa', lang: 'en', text: word.ipa }),
      ),
      speak,
    ),
    meaning,
    example,
    exampleVi,
    reveal,
  );

  function revealEntry() {
    if (!entry.classList.contains('is-hidden')) return;
    const restoreFocus = document.activeElement === reveal;
    entry.classList.remove('is-hidden');
    meaning.hidden = false;
    exampleVi.hidden = false;
    reveal.hidden = true;
    if (restoreFocus) entry.focus({ preventScroll: true });
  }

  reveal.addEventListener('click', revealEntry);
  entry.addEventListener('click', (event) => {
    if (!entry.classList.contains('is-hidden') || event.target.closest?.('button, a')) return;
    revealEntry();
  });

  return { entry, meaning, exampleVi, reveal };
}

function gameCard(game, topic) {
  const content = [
    h('span', { class: 'practice-game-icon', 'aria-hidden': 'true' }, icon(game.id, 20)),
    h(
      'span',
      { class: 'practice-game-copy' },
      h('span', { class: 'practice-game-title', text: game.title }),
      h('span', { class: 'practice-game-desc', text: game.desc }),
    ),
  ];

  if (game.available) {
    return h('a', { class: 'practice-game', href: `#/game/${game.id}/${topic.id}` }, content);
  }
  return h(
    'button',
    {
      class: 'practice-game practice-game-unavailable',
      type: 'button',
      disabled: true,
      'aria-disabled': 'true',
    },
    content,
  );
}

function pagerLink(topic, direction) {
  const isPrevious = direction === 'previous';
  const label = isPrevious ? 'Chủ đề trước' : 'Chủ đề tiếp theo';
  const arrow = icon('back', 18);
  if (!isPrevious) arrow.classList.add('topic-pager-next-icon');

  return h(
    'a',
    {
      class: `topic-pager-link topic-pager-${isPrevious ? 'previous' : 'next'}`,
      href: `#/topic/${topic.id}`,
      rel: isPrevious ? 'prev' : 'next',
      'aria-label': `${label}: ${topic.en}`,
    },
    arrow,
    h(
      'span',
      { class: 'topic-pager-copy' },
      h('span', { class: 'topic-pager-label', text: label }),
      h('span', { class: 'word topic-pager-name', lang: 'en', text: topic.en }),
    ),
  );
}

function notFoundPage() {
  return h(
    'section',
    { class: 'page topic-page' },
    h(
      'a',
      { class: 'topic-back', href: '#/topics' },
      icon('back', 20),
      h('span', { text: 'Chủ đề' }),
    ),
    h(
      'div',
      { class: 'empty topic-empty' },
      h('p', { text: 'Không tìm thấy chủ đề này.' }),
      h('a', { class: 'btn', href: '#/topics', text: 'Về danh sách chủ đề' }),
    ),
  );
}

export function render(container, app) {
  const topicId = resolveTopicId(container, app);
  const topics = Array.isArray(app?.topics) ? app.topics : [];
  const topic = topics.find((item) => Number(item.id) === topicId);

  if (!topic) {
    container.append(notFoundPage());
    return;
  }

  const words = app.wordsByTopic?.get(topic.id) || [];
  const games = Array.isArray(app.games) ? app.games : [];
  const practiceTitleId = `practice-title-${topic.id}`;
  const listId = `topic-word-list-${topic.id}`;
  const entries = words.map((word) => createWordEntry(word, app));
  let meaningsHidden = false;

  const listNode = entries.length
    ? h('ol', { class: 'word-list', id: listId }, entries.map((state) => state.entry))
    : h('div', { class: 'empty', id: listId, text: 'Chưa có từ vựng cho chủ đề này.' });

  const toggle = h(
    'button',
    {
      class: 'btn btn-small topic-meaning-toggle',
      type: 'button',
      'aria-pressed': 'false',
      'aria-controls': listId,
      disabled: entries.length === 0,
      onClick: () => {
        meaningsHidden = !meaningsHidden;
        for (const state of entries) {
          state.entry.classList.toggle('is-hidden', meaningsHidden);
          state.meaning.hidden = meaningsHidden;
          state.exampleVi.hidden = meaningsHidden;
          state.reveal.hidden = !meaningsHidden;
        }
        toggle.setAttribute('aria-pressed', meaningsHidden ? 'true' : 'false');
        toggle.textContent = meaningsHidden ? 'Hiện nghĩa' : 'Che nghĩa';
      },
    },
    'Che nghĩa',
  );

  const practicePanel = h(
    'aside',
    { class: 'practice-panel card', 'aria-labelledby': practiceTitleId },
    h('h2', { class: 'section-title', id: practiceTitleId, text: 'Luyện tập' }),
    games.length
      ? h('div', { class: 'practice-grid' }, games.map((game) => gameCard(game, topic)))
      : h('p', { class: 'muted', text: 'Chưa có trò chơi nào.' }),
  );

  const wordListSection = h(
    'section',
    { class: 'word-list-section' },
    h(
      'div',
      { class: 'word-list-head' },
      h('h2', { class: 'section-title', text: 'Từ vựng' }),
      toggle,
    ),
    listNode,
  );

  const topicIndex = topics.indexOf(topic);
  const previousTopic = topicIndex > 0 ? topics[topicIndex - 1] : null;
  const nextTopic = topicIndex >= 0 && topicIndex < topics.length - 1 ? topics[topicIndex + 1] : null;

  const page = h(
    'section',
    { class: 'page topic-page' },
    h(
      'header',
      { class: 'page-head topic-head' },
      h(
        'a',
        { class: 'topic-back', href: '#/topics' },
        icon('back', 20),
        h('span', { text: 'Chủ đề' }),
      ),
      h('h1', { class: 'word topic-title', lang: 'en', text: topic.en }),
      h('p', { class: 'topic-subtitle muted', lang: 'vi', text: topic.vi }),
    ),
    h('div', { class: 'topic-layout' }, practicePanel, wordListSection),
    previousTopic || nextTopic
      ? h(
          'nav',
          { class: 'topic-pager', 'aria-label': 'Chuyển chủ đề' },
          previousTopic ? pagerLink(previousTopic, 'previous') : null,
          nextTopic ? pagerLink(nextTopic, 'next') : null,
        )
      : null,
  );

  container.append(page);
}
