import { icon } from "../icons.js";

function makeElement(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function formatTime(totalSeconds) {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export default {
  id: "match",
  title: "Lật thẻ ghép cặp",
  icon: "match",
  desc: "Lật hai thẻ để ghép từ tiếng Anh với nghĩa tiếng Việt.",
  mount(root, ctx) {
    const MAX_PAIRS = { super: 4, easy: 6, hard: 10 }[ctx.level] || 8;
    const words = ctx.shuffle(ctx.words || []).slice(0, MAX_PAIRS);
    const totalPairs = words.length;

    let moves = 0;
    let matchedPairs = 0;
    let correctCount = 0;
    let firstCard = null;
    let locked = false;
    let finished = false;
    let disposed = false;
    let startedAt = null;
    let clockTimer = null;
    let mismatchTimer = null;

    if (totalPairs === 0) {
      finished = true;
      ctx.finish({ score: 0, correct: 0, total: 0 });
      return () => {
        disposed = true;
      };
    }

    const seenSides = new Map();
    const mismatchedAfterBothSeen = new Set();
    const cardByButton = new Map();
    const cardEntries = [];

    for (const word of words) {
      cardEntries.push({
        word,
        side: "en",
        text: word.w,
        matched: false,
        flipped: false
      });
      cardEntries.push({
        word,
        side: "vi",
        text: word.vi,
        matched: false,
        flipped: false
      });
    }

    const container = makeElement("section", "g-match");
    const stats = makeElement("div", "g-match-stats");

    function makeStat(labelText, initialValue) {
      const stat = makeElement("div", "g-match-stat");
      const label = makeElement("span", "g-match-stat-label", `${labelText}: `);
      const value = makeElement("span", "g-match-stat-value", initialValue);
      stat.append(label, value);
      stats.append(stat);
      return value;
    }

    const movesValue = makeStat("Lượt lật", "0");
    const timeValue = makeStat("Thời gian", "00:00");
    const grid = makeElement("div", "g-match-grid");
    const status = makeElement("p", "g-match-status");
    status.setAttribute("aria-live", "polite");

    for (const card of ctx.shuffle(cardEntries)) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "g-match-card";
      button.setAttribute("aria-label", "Thẻ úp");
      button.setAttribute("aria-pressed", "false");

      const inner = makeElement("span", "g-match-card-inner");
      const front = makeElement("span", "g-match-card-face g-match-card-front");
      front.append(icon("match", 22));

      const back = makeElement("span", "g-match-card-face g-match-card-back");
      const text = makeElement("span", "g-match-card-text", card.text);
      back.append(text);

      inner.append(front, back);
      button.append(inner);
      grid.append(button);
      card.button = button;
      cardByButton.set(button, card);
    }

    container.append(stats, grid, status);
    root.append(container);

    function updateClock() {
      if (startedAt === null) {
        timeValue.textContent = "00:00";
        return;
      }
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      timeValue.textContent = formatTime(elapsed);
    }

    function startClock() {
      if (startedAt !== null) return;
      startedAt = Date.now();
      updateClock();
      clockTimer = setInterval(updateClock, 1000);
    }

    function openLabel(card) {
      return card.side === "en" ? `Tiếng Anh: ${card.word.w}` : `Tiếng Việt: ${card.word.vi}`;
    }

    function revealCard(card) {
      card.flipped = true;
      card.button.classList.add("g-match-card--flipped");
      card.button.setAttribute("aria-pressed", "true");
      card.button.setAttribute("aria-label", openLabel(card));
    }

    function hideCard(card) {
      card.flipped = false;
      card.button.classList.remove("g-match-card--flipped", "g-match-card--wrong");
      card.button.setAttribute("aria-pressed", "false");
      card.button.setAttribute("aria-label", "Thẻ úp");
    }

    function markSeen(card) {
      const seen = seenSides.get(card.word.id) || { en: false, vi: false };
      seen[card.side] = true;
      seenSides.set(card.word.id, seen);
    }

    function findCard(target) {
      let node = target;
      while (node && node !== root) {
        if (node.classList && node.classList.contains("g-match-card")) {
          return cardByButton.get(node) || null;
        }
        node = node.parentElement;
      }
      return null;
    }

    function finishGame() {
      if (finished) return;
      finished = true;
      locked = true;
      if (clockTimer !== null) {
        clearInterval(clockTimer);
        clockTimer = null;
      }
      if (mismatchTimer !== null) {
        clearTimeout(mismatchTimer);
        mismatchTimer = null;
      }
      const elapsedSeconds = startedAt === null ? 0 : Math.floor((Date.now() - startedAt) / 1000);
      timeValue.textContent = formatTime(elapsedSeconds);
      const score = Math.max(0, 1000 - moves * 20 - elapsedSeconds * 2);
      ctx.finish({ score, correct: correctCount, total: totalPairs });
    }

    function onRootClick(event) {
      if (locked || finished || disposed) return;
      const card = findCard(event.target);
      if (!card || card.flipped || card.matched) return;

      startClock();
      revealCard(card);
      markSeen(card);

      if (!firstCard) {
        firstCard = card;
        return;
      }

      const previousCard = firstCard;
      firstCard = null;
      locked = true;
      moves += 1;
      movesValue.textContent = String(moves);

      if (previousCard.word.id === card.word.id) {
        previousCard.matched = true;
        card.matched = true;
        previousCard.button.classList.add("g-match-card--matched");
        card.button.classList.add("g-match-card--matched");
        matchedPairs += 1;

        const hadMismatchAfterBothSeen = mismatchedAfterBothSeen.has(card.word.id);
        if (!hadMismatchAfterBothSeen) correctCount += 1;
        ctx.record(card.word.id, !hadMismatchAfterBothSeen, { sound: false });
        ctx.sfx('correct');
        ctx.speak(card.word.w);
        status.textContent = hadMismatchAfterBothSeen
          ? `Đã ghép: ${card.word.w} (đã lật nhầm trước đó)`
          : `Đã ghép: ${card.word.w}`;

        if (matchedPairs === totalPairs) {
          finishGame();
          return;
        }
        locked = false;
        return;
      }

      for (const wordId of [previousCard.word.id, card.word.id]) {
        const seen = seenSides.get(wordId);
        if (seen && seen.en && seen.vi) mismatchedAfterBothSeen.add(wordId);
      }

      previousCard.button.classList.add("g-match-card--wrong");
      card.button.classList.add("g-match-card--wrong");
      status.textContent = "Chưa khớp, hãy thử lại.";
      ctx.sfx("wrong");

      mismatchTimer = setTimeout(() => {
        mismatchTimer = null;
        if (disposed || finished) return;
        hideCard(previousCard);
        hideCard(card);
        firstCard = null;
        locked = false;
        status.textContent = "";
      }, 700);
    }

    root.addEventListener("click", onRootClick);

    return () => {
      disposed = true;
      locked = true;
      if (clockTimer !== null) {
        clearInterval(clockTimer);
        clockTimer = null;
      }
      if (mismatchTimer !== null) {
        clearTimeout(mismatchTimer);
        mismatchTimer = null;
      }
      root.removeEventListener("click", onRootClick);
    };
  }
};
