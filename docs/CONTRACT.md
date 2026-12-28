# Contract

## Layout
    server.js                zero-dependency static server (PORT env, default 5173)
    index.html               app shell
    css/base.css             theme + shell
    css/games/<id>.css       one per game
    js/app.js                router, screens, game context
    js/store.js              progress (localStorage)
    js/speech.js             speechSynthesis wrapper
    js/sentences.js          the learner's own sentences (localStorage `toeic-quest-sentences`)
    js/views/words.js        word bank at #/words: pick a word, write a sentence, review it
    js/views/reading.js      translation practice at #/reading and #/reading/<topicId>
    data/readings1.js        topic id -> 5 passages {title,titleVi,en,vi} that use all 12 words
    js/games/<id>.js         one per game
    data/topics.json         the 50 fixed topics (do not edit)
    data/pack1.js .. pack5.js  words; packN holds topic ids (N-1)*10+1 .. N*10

## Data: data/packN.js
    export default [
      { id: 1, words: [
        { w: "agreement", pos: "n", ipa: "/əˈɡriːmənt/", vi: "thỏa thuận",
          ex: "Both sides signed the agreement on Friday.", exVi: "Hai bên đã ký thỏa thuận vào thứ Sáu." },
        ... exactly 12
      ] },
      ... exactly 10 topics, ids in ascending order
    ];
- `w`: lowercase single headword, letters and hyphen only, 3-14 chars, no spaces.
- `pos`: one of n, v, adj, adv.
- `ex` contains `w` exactly as written (same form, whole word, any letter case), so it can be blanked.
- `w` is unique across all five packs. `vi` values are unique inside a topic.

## Loading data (app.js)
`data/topics.json` = [{id, en, vi}]. Import packs with dynamic import(); a pack that fails to load is skipped.
Each word object gets `id = `${topicId}:${w}`` and `topicId`, added at load time by app.js.

## Game module: js/games/<id>.js
Game ids: match, quiz, listen, scramble, rain, cloze, gaps, sprint (the last three share js/games/typed.js, css prefix g-typed-).

    export default {
      id: "quiz",
      title: "Trắc nghiệm",   // Vietnamese
      icon: "❓",
      desc: "…",              // one short Vietnamese line
      mount(root, ctx) { …; return () => { /* clear timers, rAF, listeners */ }; }
    };

`root` is an empty element owned by the game. Game CSS classes are prefixed with `g-<id>-`.

### ctx
    ctx.words      Word[]  the 12 words of the chosen topic, or a mixed review set (>= 8)
    ctx.allWords   Word[]  every loaded word (for wrong options)
    ctx.shuffle(array) -> new shuffled array
    ctx.record(wordId, correct:boolean)   call once per answered word
    ctx.speak(text)                        English pronunciation; safe no-op if unsupported
    ctx.level                              'super' | 'easy' | 'medium' | 'hard'; the shell asks before mounting every game
    ctx.sfx(name)                          correct, wrong, pop, win, lose (js/sfx.js, files in sounds/)
    record() plays correct/wrong itself (pass { sound: false } as 3rd argument to replace it); finish() plays win/lose.
    ctx.finish({ score:number, correct:number, total:number })  call exactly once at the end;
                   the shell then replaces the game with the result screen and calls cleanup
The shell draws the header and back button; games do not. Games do not touch localStorage.

## Shared CSS (defined in css/base.css, usable by games)
Variables: --bg --surface --surface-2 --text --muted --primary --accent --good --bad --radius
Classes: .btn  .btn-primary  .card  .chip

## store.js
    export function createStore(storage)   // storage = localStorage-like {getItem,setItem}
    -> { record(wordId, correct), addXp(n), get(), dueWords(allWords, limit), topicMastery(words), reset() }
- get() -> { xp, streak, lastDay, words: { [wordId]: { right, wrong, box, due } } }
- Leitner box 0..5; correct => box+1, wrong => box 0; due = now + [0,1,2,4,7,14] days.
- streak counts consecutive calendar days with at least one record().
- dueWords: seen words whose due <= now, most overdue first.
- topicMastery(words) -> 0..100 (average box / 5).
- Corrupt or missing stored JSON => fresh state, never throw.
