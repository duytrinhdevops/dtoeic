import { h } from '../dom.js';
import { GROUPS } from '../groups.js';

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function render(container, app) {
  container.className = 'page home-page';

  const progress = app.store.get();
  const summaries = (app.topics || []).map((topic) => {
    const words = app.wordsByTopic.get(topic.id) || [];
    const levels = words.map((word) => clamp(Math.trunc(Number(app.level(word)) || 0), 0, 3));
    const remembered = levels.filter((level) => level === 3).length;
    const started = levels.some((level) => level > 0);
    const mastery = clamp(Number(app.store.topicMastery(words)) || 0, 0, 100);
    return { topic, words, levels, remembered, started, mastery };
  });

  const reviewWords = app.reviewWords();
  let action;
  if (Array.isArray(reviewWords) && reviewWords.length > 0) {
    action = h(
      'a',
      { class: 'btn btn-primary today-action', href: '#/game/quiz/review' },
      `Ôn ${reviewWords.length} từ đến hạn`,
    );
  } else {
    const nextTopic = summaries.find((entry) => entry.mastery < 60) || summaries[0];
    if (nextTopic) {
      const hasStarted = summaries.some((entry) => entry.started);
      action = h(
        'a',
        { class: 'btn btn-primary today-action', href: `#/topic/${nextTopic.topic.id}` },
        hasStarted
          ? ['Học tiếp: ', h('span', { class: 'word' }, nextTopic.topic.en)]
          : 'Bắt đầu chủ đề đầu tiên',
      );
    } else {
      action = h(
        'button',
        { class: 'btn btn-primary today-action', type: 'button', disabled: true },
        'Chưa có chủ đề',
      );
    }
  }

  const pageHead = h('header', { class: 'page-head' }, h('h1', { text: 'Hôm nay' }));

  const todayPanel = h(
    'section',
    { class: 'card today-panel', 'aria-labelledby': 'today-title' },
    h(
      'div',
      { class: 'today-copy' },
      h('h2', { class: 'today-title', id: 'today-title', text: 'Hôm nay học gì?' }),
      h(
        'p',
        { class: 'today-stats' },
        h('span', { class: 'today-stat' }, 'Chuỗi ', h('strong', { text: String(progress.streak ?? 0) }), ' ngày'),
        h('span', { class: 'today-stat' }, h('strong', { text: String(progress.xp ?? 0) }), ' XP'),
      ),
    ),
    action,
  );

  const mapLinks = summaries.map((entry) => {
    const total = entry.words.length;
    const label = `${entry.topic.en}: đã nhớ ${entry.remembered}/${total} từ`;
    return h(
      'a',
      {
        class: 'map-topic',
        href: `#/topic/${entry.topic.id}`,
        'aria-label': label,
        title: label,
      },
      h(
        'span',
        { class: 'map-cells', 'aria-hidden': 'true' },
        entry.levels.map((level) =>
          h('span', { class: `map-cell level-${level}`, 'data-level': String(level) }),
        ),
      ),
    );
  });

  const legendItems = [
    ['Chưa học', 0],
    ['Còn yếu', 1],
    ['Đang nhớ', 2],
    ['Đã nhớ', 3],
  ].map(([text, level]) =>
    h(
      'li',
      { class: 'map-legend-item' },
      h('span', { class: `map-swatch level-${level}`, 'aria-hidden': 'true' }),
      h('span', { text }),
    ),
  );

  const mapSection = h(
    'section',
    { class: 'card home-map', 'aria-labelledby': 'home-map-title' },
    h('h2', { class: 'section-title home-map-title', id: 'home-map-title', text: 'Bản đồ 600 từ' }),
    h(
      'div',
      { class: 'map-families' },
      GROUPS.map((group, index) =>
        h(
          'div',
          { class: 'map-family' },
          h('h3', { class: 'map-family-name', text: group.name }),
          h('div', { class: 'map-grid' }, mapLinks.slice(index * 5, index * 5 + 5)),
        ),
      ),
    ),
    h('ul', { class: 'map-legend', 'aria-label': 'Chú giải màu' }, legendItems),
  );

  const startedEntries = summaries.filter((entry) => entry.started);
  const continueEntries = (startedEntries.length > 0 ? startedEntries : summaries).slice(0, 4);
  const continueRows = continueEntries.map((entry) => {
    const total = entry.words.length;
    const fill = h('span');
    fill.style.width = `${entry.mastery}%`;
    return h(
      'a',
      {
        class: 'continue-row',
        href: `#/topic/${entry.topic.id}`,
        'aria-label': `${entry.topic.en}, ${entry.topic.vi}, đã nhớ ${entry.remembered}/${total} từ`,
      },
      h(
        'span',
        { class: 'continue-copy' },
        h('span', { class: 'word continue-en', text: entry.topic.en }),
        h('span', { class: 'muted continue-vi', text: entry.topic.vi }),
      ),
      h(
        'span',
        { class: 'continue-progress' },
        h('span', { class: 'continue-count', text: `${entry.remembered}/${total} từ` }),
        h(
          'span',
          {
            class: 'meter continue-meter',
            role: 'progressbar',
            'aria-label': `${entry.topic.en}: thành thạo ${entry.mastery}%`,
            'aria-valuemin': '0',
            'aria-valuemax': '100',
            'aria-valuenow': String(entry.mastery),
          },
          fill,
        ),
      ),
    );
  });

  const continueSection = h(
    'section',
    { class: 'home-continue', 'aria-labelledby': 'home-continue-title' },
    h('h2', { class: 'section-title', id: 'home-continue-title', text: 'Học tiếp' }),
    continueRows.length > 0
      ? h('div', { class: 'card continue-list' }, continueRows)
      : h('p', { class: 'empty', text: 'Chưa có chủ đề để học.' }),
  );

  container.append(pageHead, todayPanel, mapSection, continueSection);
}
