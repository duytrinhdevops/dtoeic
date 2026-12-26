import { h } from '../dom.js';
import { icon } from '../icons.js';

function numericValue(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function missedWordItem(word, app) {
  const headword = String(word?.w || '');
  const meaning = String(word?.vi || '');
  const speakButton = h(
    'button',
    {
      class: 'btn result-speak',
      type: 'button',
      'aria-label': `Phát âm ${headword}`,
      onClick: () => {
        if (typeof app?.speak === 'function') app.speak(headword);
      },
    },
    icon('speaker', 20),
  );

  return h(
    'li',
    { class: 'result-missed-item' },
    h(
      'div',
      { class: 'result-missed-copy' },
      h('strong', { class: 'word result-missed-word', lang: 'en', text: headword }),
      h('span', { class: 'result-missed-meaning', lang: 'vi', text: meaning }),
    ),
    speakButton,
  );
}

function emptyResultPage() {
  return h(
    'section',
    { class: 'page result-page' },
    h(
      'div',
      { class: 'empty result-empty' },
      h('p', { text: 'Không có kết quả để hiển thị.' }),
      h('a', { class: 'btn btn-primary', href: '#/', text: 'Về trang chủ' }),
    ),
  );
}

export function render(container, app) {
  const lastResult = app?.lastResult;
  if (!lastResult) {
    container.append(emptyResultPage());
    return;
  }

  const result = lastResult.result || {};
  const score = numericValue(result.score);
  const correct = numericValue(result.correct);
  const total = numericValue(result.total);
  const xpEarned = numericValue(lastResult.xpEarned);
  const missed = Array.isArray(lastResult.missed) ? lastResult.missed : [];
  const gameId = String(lastResult.gameId || '');
  const scope = String(lastResult.scope || '');
  const title = typeof lastResult.title === 'string' ? lastResult.title.trim() : '';
  const replayHref = `#/game/${encodeURIComponent(gameId)}/${encodeURIComponent(scope)}`;
  const otherGameHref = scope === 'review' ? '#/' : `#/topic/${encodeURIComponent(scope)}`;

  const missedSection = h(
    'section',
    { class: 'card result-missed' },
    h('h2', { class: 'section-title', text: 'Từ cần ôn lại' }),
    missed.length
      ? h(
          'ul',
          { class: 'result-missed-list' },
          missed.map((word) => missedWordItem(word, app)),
        )
      : h('p', { class: 'empty result-missed-empty', text: 'Không có từ nào bị sai.' }),
  );

  const page = h(
    'section',
    { class: 'page result-page' },
    h(
      'header',
      { class: 'page-head result-head' },
      h('h1', { text: 'Kết quả' }),
      title ? h('p', { class: 'muted', text: title }) : null,
    ),
    h(
      'section',
      { class: 'card result-summary', 'aria-label': 'Tóm tắt kết quả' },
      h(
        'div',
        { class: 'result-score-wrap' },
        h('span', { class: 'result-score-label', text: 'Điểm' }),
        h('strong', { class: 'result-score-value', text: String(score) }),
      ),
      h(
        'div',
        { class: 'result-facts' },
        h(
          'p',
          { class: 'result-fact result-accuracy' },
          h('strong', { text: `${correct}/${total}` }),
          ' câu đúng',
        ),
        h(
          'p',
          { class: 'result-fact result-xp' },
          h('strong', { text: `+${xpEarned}` }),
          ' XP',
        ),
      ),
    ),
    missedSection,
    h(
      'div',
      { class: 'result-actions' },
      h('a', { class: 'btn btn-primary', href: replayHref, text: 'Chơi lại' }),
      h('a', { class: 'btn', href: otherGameHref, text: 'Chọn game khác' }),
    ),
  );

  container.append(page);
}
