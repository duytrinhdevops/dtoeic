import { h } from '../dom.js';
import { GROUPS } from '../groups.js';

const TOTAL_WORDS = 600;
const WORDS_PER_TOPIC = 12;

function wordLevel(app, word) {
  if (typeof app?.level !== 'function') return 0;
  const level = app.level(word);
  return Number.isInteger(level) && level >= 0 && level <= 3 ? level : 0;
}

function statCard(label, value) {
  return h(
    'div',
    { class: 'card progress-stat' },
    h('span', { class: 'progress-stat-label', text: label }),
    h('strong', { class: 'progress-stat-value', text: value }),
  );
}

function familyProgress(group, words, app) {
  const topicIds = new Set(group.topicIds.map(Number));
  const total = group.topicIds.length * WORDS_PER_TOPIC;
  const remembered = words.filter(
    (word) => topicIds.has(Number(word.topicId)) && wordLevel(app, word) === 3,
  ).length;
  const percent = total > 0 ? Math.round((remembered / total) * 100) : 0;
  const fill = h('span');
  fill.style.width = `${percent}%`;

  return h(
    'div',
    { class: 'progress-family' },
    h(
      'div',
      { class: 'progress-family-head' },
      h('span', { class: 'progress-family-name', text: group.name }),
      h('span', { class: 'progress-family-count', text: `${remembered}/${total} từ` }),
    ),
    h(
      'div',
      {
        class: 'meter',
        role: 'progressbar',
        'aria-label': `${group.name}: đã nhớ ${remembered}/${total} từ`,
        'aria-valuemin': '0',
        'aria-valuemax': '100',
        'aria-valuenow': String(percent),
      },
      fill,
    ),
  );
}

function reviewItem(word) {
  return h(
    'li',
    { class: 'progress-review-item' },
    h('span', { class: 'word progress-review-word', lang: 'en', text: word.w }),
    h('span', { class: 'progress-review-meaning', lang: 'vi', text: word.vi }),
  );
}

export function render(container, app) {
  const progress = app?.store?.get?.() || {};
  const words = Array.isArray(app?.allWords) ? app.allWords : [];
  const streak = Number.isFinite(Number(progress.streak)) ? Math.max(0, Number(progress.streak)) : 0;
  const xp = Number.isFinite(Number(progress.xp)) ? Math.max(0, Number(progress.xp)) : 0;
  const seenCount = words.filter((word) => wordLevel(app, word) > 0).length;
  const rememberedCount = words.filter((word) => wordLevel(app, word) === 3).length;
  const reviewWords = words
    .filter((word) => wordLevel(app, word) === 1)
    .slice(0, 10);

  const resetButton = h(
    'button',
    {
      class: 'btn btn-danger',
      type: 'button',
      onClick: () => {
        if (typeof globalThis.confirm !== 'function') return;
        if (!globalThis.confirm('Bạn có chắc muốn xóa toàn bộ tiến độ?')) return;
        app.store.reset();
        if (typeof app?.refresh === 'function') app.refresh();
      },
    },
    'Xóa tiến độ',
  );

  const page = h(
    'section',
    { class: 'page progress-page' },
    h(
      'header',
      { class: 'page-head progress-head' },
      h('h1', { text: 'Tiến độ' }),
      h('p', { class: 'muted', text: 'Theo dõi những từ bạn đã học và ghi nhớ.' }),
    ),
    h(
      'section',
      { class: 'progress-stats', 'aria-label': 'Tổng quan tiến độ' },
      statCard('Chuỗi ngày', `${streak} ngày`),
      statCard('Điểm XP', String(xp)),
      statCard('Từ đã học', `${seenCount}/${TOTAL_WORDS}`),
      statCard('Từ đã nhớ', `${rememberedCount}/${TOTAL_WORDS}`),
    ),
    h(
      'section',
      { class: 'card progress-family-card' },
      h('h2', { class: 'section-title', text: 'Theo nhóm chủ đề' }),
      h(
        'div',
        { class: 'progress-families' },
        GROUPS.map((group) => familyProgress(group, words, app)),
      ),
    ),
    h(
      'section',
      { class: 'card progress-review-card' },
      h('h2', { class: 'section-title', text: 'Cần ôn thêm' }),
      reviewWords.length
        ? h('ul', { class: 'progress-review-list' }, reviewWords.map(reviewItem))
        : h('p', { class: 'empty progress-empty', text: 'Không có từ nào cần ôn thêm.' }),
    ),
    h('div', { class: 'progress-reset-row' }, resetButton),
  );

  container.append(page);
}
