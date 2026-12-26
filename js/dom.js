// Tiny DOM helpers shared by the shell and views. No innerHTML anywhere.
export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  node.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

// Sentence with the headword wrapped in <mark class="hl">.
export function highlight(sentence, word) {
  const match = new RegExp(`(^|[^a-z-])(${word})($|[^a-z-])`, 'i').exec(sentence);
  if (!match) return [sentence];
  const start = match.index + match[1].length;
  return [sentence.slice(0, start), h('mark', { class: 'hl' }, match[2]), sentence.slice(start + match[2].length)];
}
