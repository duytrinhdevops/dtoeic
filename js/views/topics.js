import { h } from '../dom.js';
import { icon } from '../icons.js';
import { GROUPS } from '../groups.js';

function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function topicSquares(app, topic) {
  const words = app.wordsByTopic?.get(topic.id) || [];
  const levels = Array.from({ length: 12 }, (_, index) => {
    const word = words[index];
    if (!word) return 0;
    return typeof app.level === 'function' ? app.level(word) : 0;
  });
  const remembered = levels.filter((level) => level === 3).length;

  return {
    remembered,
    node: h(
      'span',
      { class: 'topic-row-progress' },
      h(
        'span',
        { class: 'topic-squares', 'aria-hidden': 'true' },
        levels.map((level) => h('span', { class: `topic-square topic-level-${level}` })),
      ),
      h('span', { class: 'topic-row-count', text: `${remembered}/12` }),
    ),
  };
}

function topicRow(app, topic) {
  const progress = topicSquares(app, topic);
  return h(
    'a',
    {
      class: 'topic-row',
      href: `#/topic/${topic.id}`,
      'aria-label': `${topic.en}, ${topic.vi}: đã nhớ ${progress.remembered}/12 từ`,
    },
    h(
      'span',
      { class: 'topic-row-copy' },
      h('span', { class: 'word topic-row-en', text: topic.en }),
      h('span', { class: 'topic-row-vi muted', text: topic.vi }),
    ),
    progress.node,
  );
}

export function render(container, app) {
  const topics = Array.isArray(app?.topics) ? app.topics : [];
  let activeGroup = null;

  const searchInput = h('input', {
    id: 'topics-search',
    class: 'topics-search-input',
    type: 'search',
    placeholder: 'Tìm chủ đề...',
    autocomplete: 'off',
    spellcheck: 'false',
  });
  const filters = h('div', {
    class: 'topics-filters',
    role: 'group',
    'aria-label': 'Lọc theo nhóm chủ đề',
  });
  const groupsHost = h('div', { class: 'topics-groups' });

  const chipButtons = [];
  const makeFilter = (label, groupName) => {
    const button = h(
      'button',
      {
        class: 'topics-filter',
        type: 'button',
        'aria-pressed': groupName === null ? 'true' : 'false',
        onClick: () => {
          activeGroup = groupName;
          for (const chip of chipButtons) {
            chip.button.setAttribute('aria-pressed', chip.group === activeGroup ? 'true' : 'false');
          }
          updateGroups();
        },
      },
      label,
    );
    chipButtons.push({ button, group: groupName });
    return button;
  };

  function updateGroups() {
    const query = normalizeText(searchInput.value);
    const nodes = [];
    let matchCount = 0;

    for (const group of GROUPS) {
      if (activeGroup !== null && activeGroup !== group.name) continue;
      const topicIds = new Set(group.topicIds.map(Number));
      const matches = topics.filter((topic) => {
        if (!topicIds.has(Number(topic.id))) return false;
        if (!query) return true;
        return normalizeText(topic.en).includes(query) || normalizeText(topic.vi).includes(query);
      });

      if (matches.length === 0) continue;
      matchCount += matches.length;
      const headingId = `topics-group-${Number(group.topicIds[0])}`;
      nodes.push(
        h(
          'section',
          { class: 'topics-group', 'aria-labelledby': headingId },
          h('h2', { class: 'section-title', id: headingId, text: group.name }),
          h('div', { class: 'topics-grid' }, matches.map((topic) => topicRow(app, topic))),
        ),
      );
    }

    if (matchCount === 0) {
      nodes.push(h('p', { class: 'empty topics-empty', text: 'Không tìm thấy chủ đề phù hợp.' }));
    }
    groupsHost.replaceChildren(...nodes);
  }

  searchInput.addEventListener('input', updateGroups);
  filters.append(makeFilter('Tất cả', null), ...GROUPS.map((group) => makeFilter(group.name, group.name)));

  const page = h(
    'section',
    { class: 'page topics-page' },
    h(
      'header',
      { class: 'page-head topics-head' },
      h('h1', { text: 'Chủ đề' }),
      h('p', { class: 'muted', text: 'Tìm chủ đề theo tên tiếng Anh hoặc tiếng Việt.' }),
    ),
    h(
      'div',
      { class: 'topics-controls' },
      h('label', { class: 'topics-sr-only', for: 'topics-search', text: 'Tìm chủ đề' }),
      h(
        'div',
        { class: 'topics-search' },
        h('span', { class: 'topics-search-icon', 'aria-hidden': 'true' }, icon('search', 20)),
        searchInput,
      ),
      filters,
    ),
    groupsHost,
  );

  updateGroups();
  container.append(page);
}
