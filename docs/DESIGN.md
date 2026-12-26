# Redesign spec

A calm, professional English-learning site used daily on a phone AND on a computer. Both must be first-class.

## Rules
- Colours, spacing, radii, fonts only from css/tokens.css (already written; do not edit). No gradients, no glow, no emoji as icons (use js/icons.js), no ALL-CAPS labels, no decorative eyebrow text, no "A · B" meta strings.
- UI text is Vietnamese, sentence case. English headwords and topic names use var(--font-word).
- Body 16px (inputs >= 16px so iOS does not zoom). Tap targets >= 44px. :hover effects only inside @media (hover:hover).
- Widths 320, 360, 390, 768, 1024, 1440 and a phone in landscape (844x390): no horizontal scroll, nothing hidden behind the tab bar or notch (env(safe-area-inset-*)).
- Visible :focus-visible; WCAG AA contrast in light and dark; honour prefers-reduced-motion.
- Already written, do not edit: css/tokens.css, js/dom.js (h, highlight), js/icons.js (icon), js/groups.js (GROUPS).

## Layout
    >= 960px                                   < 960px
    +---------+------------------------+       +----------------------+
    | brand   | page (max 1040px,      |       | brand    streak theme|  .topbar (56px, sticky)
    | Hôm nay |  left aligned,         |       | page                 |  padding 16px
    | Chủ đề  |  padding 32px)         |       |                      |
    | Tiến độ |                        |       | Hôm nay Chủ đề Tiến độ| .tabbar fixed bottom
    | streak  |                        |       +----------------------+
    | theme   |                        |
    +---------+------------------------+
Focus mode (route game): no sidebar, topbar or tabbar. One slim bar (close button, title) and the game centred,
max 640px wide, filling var(--app-vh); html[data-focus="true"].

## Files
index.html links, in order: css/tokens.css, css/base.css, css/views/{home,topics,topic,progress,result}.css,
css/games/{match,quiz,listen,scramble,rain}.css. Also viewport "width=device-width, initial-scale=1, viewport-fit=cover",
manifest.webmanifest, icon.svg, apple-mobile-web-app meta.

## base.css provides (views and games rely on these)
.btn (44px+, outline style: surface bg, line border) .btn-primary (solid) .btn-ghost .btn-danger .btn-block
.card (surface, 1px line, var(--radius), padding var(--s4); shadow var(--shadow))
.chip (pill, 14px)  .page (display:grid; gap:var(--s5))  .page-head (h1 24px phone / 30px desktop + optional p.muted)
.section-title (18px)  .muted  .word (var(--font-word))  .hl (background var(--marker), color var(--on-marker), radius 3px)
.meter (8px track var(--lvl-0)) with child span (var(--lvl-3))  .empty (centred muted message)  .icon (flex:none)

## Routes and views
Routes: #/ (home), #/topics, #/topic/<id>, #/progress, #/game/<gameId>/<scope>, #/result/<gameId>/<scope>.
Each view module: `export function render(container, app) { container.append(...) }` — container is an empty <main>.
Optional return value: a cleanup function called before the next route. The root element has class "page <view>-page".

`app` object (built by app.js):
    app.topics            [{id,en,vi}]                  app.wordsByTopic   Map<id, Word[]>
    app.allWords          Word[]  (600)                  app.store          see docs/CONTRACT.md (get, dueWords, topicMastery, reset)
    app.games             [{id,title,desc,available}]    in order match, quiz, listen, scramble, rain; icon(game.id)
    app.reviewWords()     Word[] | null (null until 8 words are seen)
    app.speak(text)       app.navigate(hash)             app.refresh()      re-render current route
    app.level(word)       0 unseen, 1 box 0-1, 2 box 2, 3 box 3+
    app.lastResult        {gameId, scope, title, result:{score,correct,total}, missed:Word[], xpEarned} | null

## Views
home.js — "Hôm nay"
  1. Today panel: heading "Hôm nay học gì?", one primary button: review ("Ôn N từ đến hạn" -> #/game/quiz/review) when app.reviewWords(),
     otherwise "Bắt đầu chủ đề đầu tiên" / "Học tiếp: <topic>" (first topic with mastery < 60) -> #/topic/<id>. Streak and XP as plain text beside it.
  2. THE signature: word map. Card titled "Bản đồ 600 từ": every word is one small square coloured var(--lvl-0..3) by app.level,
     grouped per topic (12 squares), one <a href="#/topic/id"> per topic with aria-label "Contracts: đã nhớ 3/12 từ" and title.
     CSS grid auto-fill so it fits 320px up to desktop (e.g. topic blocks of 6x2 squares, 8-12px each). Legend under it:
     Chưa học, Còn yếu, Đang nhớ, Đã nhớ.
  3. "Học tiếp" — up to 4 topics already started (else the first 4) as compact rows with .meter.
topics.js — "Chủ đề": search input (accent-insensitive Vietnamese and English), horizontally scrollable filter chips
  ("Tất cả" + GROUPS, aria-pressed), list grouped by family: 1 column phone, 2 at >=720px, 3 at >=1200px. Each row is a link:
  English name (.word), Vietnamese name, 12 tiny level squares, "3/12".
topic.js — back link "Chủ đề", heading (en .word, vi), "Luyện tập" panel with the 5 games (icon, title, desc; phone: 2 columns,
  the 5th spans both; desktop: sticky right column 300px), then the word list as dictionary entries separated by lines (not cards):
  headword .word 22px, pos in italics, ipa, speak button (44px, icon speaker, aria-label), Vietnamese meaning, example with
  highlight(ex, w) and exVi. A toggle button "Che nghĩa" hides meanings and exVi (tap an entry to reveal it). Previous / next topic links.
progress.js — "Tiến độ": four figures (streak days, XP, seen words /600, remembered words /600 = level 3), per family a labelled
  .meter of remembered words, "Cần ôn thêm" list (up to 10 seen words at level 1), and at the bottom "Xóa tiến độ" (btn-danger, confirm()).
result.js — reads app.lastResult (if null: .empty with a link home). Score, "correct/total câu đúng", XP, missed words with meaning
  and speak button, buttons "Chơi lại" (#/game/g/scope) and "Chọn game khác" (#/topic/scope, or #/ for review).

## Games in focus mode
Each game must fit inside var(--app-vh) minus the 56px bar on a 360x640 phone without page scroll (match may scroll on very
small screens), with large touch targets; desktop keeps keyboard shortcuts and shows them as a small hint only under
@media (hover:hover). Feedback uses --good/--good-soft and --bad/--bad-soft plus text, never colour alone.
