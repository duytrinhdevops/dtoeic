import { h } from '../dom.js';
import { icon } from '../icons.js';
import { findUsage } from '../sentences.js';
import { speakAll, cancelSpeech } from '../speech.js';
import readings from '../../data/readings1.js';

// Marks every use of the topic's words, in any common form.
function marked(text, words) {
  let parts = [text];
  for (const word of words) {
    parts = parts.flatMap((part) => {
      if (typeof part !== 'string') return [part];
      const out = [];
      let rest = part;
      for (let hit = findUsage(rest, word.w); hit; hit = findUsage(rest, word.w)) {
        out.push(hit[0], h('mark', { class: 'hl', title: word.vi, text: hit[1] }));
        rest = hit[2];
      }
      out.push(rest);
      return out;
    });
  }
  return parts;
}

export function render(container, app) {
  const topics = app.topics || [];
  const match = /^#\/reading\/(\d+)/.exec(window.location.hash);
  const topic = match && topics.find((item) => item.id === Number(match[1]));
  const passages = topic ? readings[topic.id] : null;

  if (!passages) {
    const ready = topics.filter((item) => readings[item.id]);
    container.append(h('section', { class: 'page reading-page' },
      h('header', { class: 'page-head' },
        h('h1', { text: 'Đọc dịch' }),
        h('p', { class: 'muted', text: 'Đọc đoạn tiếng Anh, tự dịch rồi mở nghĩa để đối chiếu.' })),
      h('ul', { class: 'reading-list' }, ready.map((item) =>
        h('li', {}, h('a', { class: 'reading-link card', href: `#/reading/${item.id}` },
          h('span', { class: 'word reading-link-en', text: item.en }),
          h('span', { class: 'muted', text: `${item.vi} · ${readings[item.id].length} bài` }))))),
      h('p', { class: 'muted', text: `Hiện có ${ready.length}/${topics.length} chủ đề, các chủ đề khác sẽ được thêm sau.` })));
    return undefined;
  }

  const words = app.wordsByTopic.get(topic.id) || [];
  const cards = passages.map((passage, index) => {
    const meaning = h('div', { class: 'reading-meaning', id: `reading-vi-${index}`, hidden: true },
      h('p', { class: 'reading-title-vi', text: passage.titleVi }),
      h('p', { text: passage.vi }));
    const toggle = h('button', {
      class: 'btn', type: 'button', 'aria-expanded': 'false', 'aria-controls': meaning.id,
      onClick: () => {
        meaning.hidden = !meaning.hidden;
        toggle.setAttribute('aria-expanded', String(!meaning.hidden));
        toggle.textContent = meaning.hidden ? 'Xem nghĩa' : 'Ẩn nghĩa';
      },
    }, 'Xem nghĩa');
    return h('article', { class: 'card reading-card' },
      h('h2', { class: 'reading-title', lang: 'en', text: `Bài ${index + 1}: ${passage.title}` }),
      h('p', { class: 'reading-en', lang: 'en' }, marked(passage.en, words)),
      h('div', { class: 'reading-actions' },
        h('button', { class: 'btn', type: 'button', onClick: () => speakAll(passage.en) }, icon('speaker', 20), 'Nghe đọc'),
        toggle),
      meaning);
  });

  container.append(h('section', { class: 'page reading-page' },
    h('a', { class: 'btn btn-ghost reading-back', href: '#/reading' }, icon('back', 20), 'Đọc dịch'),
    h('header', { class: 'page-head' },
      h('h1', { class: 'word', lang: 'en', text: topic.en }),
      h('p', { class: 'muted', text: `${topic.vi} · Từ được tô màu là từ mới.` })),
    cards,
    h('button', { class: 'btn', type: 'button', onClick: () => cancelSpeech() }, 'Dừng đọc')));
  return cancelSpeech;
}
