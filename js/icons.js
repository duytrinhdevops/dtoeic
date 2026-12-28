// Stroke icons, 24x24, currentColor. icon('home') -> <svg>.
const NS = 'http://www.w3.org/2000/svg';
const PATHS = {
  words: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  reading: 'M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v14',
  today: 'M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10',
  topics: 'M4 5h7v6H4zM13 5h7v6h-7zM4 13h7v6H4zM13 13h7v6h-7z',
  progress: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19',
  moon: 'M20 14.5A8.5 8.5 0 019.500 4a8.5 8.5 0 1010.500 10.500z',
  flame: 'M12 3c1 4 6 5.500 6 11a6 6 0 01-12 0c0-2.500 1.500-4 2.500-5 0 2 1 3 2 3 1.500-2 .500-6 1.500-9z',
  speaker: 'M4 9h4l5-4v14l-5-4H4zM16.500 8.500a5 5 0 010 7M19 6a8.500 8.500 0 010 12',
  back: 'M15 5l-7 7 7 7',
  close: 'M6 6l12 12M18 6L6 18',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4',
  check: 'M5 13l4 4L19 7',
  heart: 'M12 20s-8-5-8-11a4.500 4.500 0 018-2.500A4.500 4.500 0 0120 9c0 6-8 11-8 11z',
  match: 'M4 4h7v9H4zM13 11h7v9h-7z',
  quiz: 'M9 6h11M9 12h11M9 18h11M4 6h.010M4 12h.010M4 18h.010',
  listen: 'M4 15v-3a8 8 0 0116 0v3M4 15h3v5H5a1 1 0 01-1-1zM20 15h-3v5h2a1 1 0 001-1z',
  scramble: 'M4 7h4l8 10h4M4 17h4l2.500-3M13.500 10L16 7h4M18 4l3 3-3 3M18 14l3 3-3 3',
  mute: 'M4 9h4l5-4v14l-5-4H4zM17 9l5 6M22 9l-5 6',
  cloze: 'M4 7h16M4 12h5M15 12h5M9 15h6M4 17h2',
  gaps: 'M4 6h4v6M10 18h4M16 18h4M4 18h4M14 6h6M17 6v6',
  sprint: 'M13 2L5 14h6l-1 8 9-13h-6z',
  rain: 'M7 15a4 4 0 01-.500-8A6 6 0 0118 8.500a3.500 3.500 0 01-.500 6.500M9 18l-1 3M13 18l-1 3M17 18l-1 3',
};
export function icon(name, size = 22) {
  const svg = document.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'icon' })) svg.setAttribute(k, v);
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', PATHS[name] || PATHS.topics);
  svg.append(path);
  return svg;
}
