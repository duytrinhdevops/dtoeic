import { icon } from "../icons.js";

function makeElement(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function clearElement(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

export default {
  id: "listen",
  title: "Nghe đoán",
  icon: "listen",
  desc: "Nghe phát âm và gõ lại từ tiếng Anh.",
  mount(root, ctx) {
    const MAX_WORDS = { super: 5, easy: 8, hard: 12 }[ctx.level] || 10;
    const REVEAL_MS = 1000;
    const words = ctx.shuffle(ctx.words || []).slice(0, MAX_WORDS);
    const total = words.length;
    const hasSpeech =
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      Boolean(window.speechSynthesis);

    let index = 0;
    let score = 0;
    let correctCount = 0;
    let locked = false;
    let finished = false;
    let disposed = false;
    let hintUsed = false;
    let nextTimer = null;

    if (total === 0) {
      finished = true;
      ctx.finish({ score: 0, correct: 0, total: 0 });
      return () => {
        disposed = true;
      };
    }

    const container = makeElement("section", "g-listen");
    const top = makeElement("div", "g-listen-top");
    const progress = makeElement("span", "g-listen-progress");
    const scoreStat = makeElement("span", "g-listen-stat");
    const scoreLabel = makeElement("span", "g-listen-stat-label", "Điểm: ");
    const scoreValue = makeElement("span", "g-listen-stat-value", "0");
    scoreStat.append(scoreLabel, scoreValue);
    top.append(progress, scoreStat);

    const card = makeElement("div", "g-listen-card");
    const audioIcon = makeElement("div", "g-listen-audio-icon");
    audioIcon.append(icon("speaker", 28));
    audioIcon.setAttribute("aria-hidden", "true");
    const prompt = makeElement("p", "g-listen-prompt", "Nghe và nhập từ tiếng Anh");

    const controls = makeElement("div", "g-listen-controls");
    const replayButton = makeElement("button", "g-listen-replay");
    replayButton.type = "button";
    replayButton.append(icon("speaker", 20), "Nghe lại");
    replayButton.setAttribute("aria-keyshortcuts", "R");
    replayButton.title = "Phím tắt: R";
    const hintButton = makeElement("button", "g-listen-hint", "Gợi ý");
    hintButton.type = "button";
    controls.append(replayButton, hintButton);

    const cue = makeElement("div", "g-listen-cue");
    cue.hidden = true;
    cue.setAttribute("aria-live", "polite");

    const form = makeElement("form", "g-listen-form");
    const input = document.createElement("input");
    input.type = "text";
    input.className = "g-listen-input";
    input.placeholder = "Nhập từ tiếng Anh...";
    input.setAttribute("aria-label", "Nhập từ tiếng Anh");
    input.setAttribute("autocomplete", "off");
    input.setAttribute("autocapitalize", "off");
    input.setAttribute("autocorrect", "off");
    input.setAttribute("spellcheck", "false");
    const submitButton = makeElement("button", "g-listen-submit", "Kiểm tra");
    submitButton.type = "submit";
    form.append(input, submitButton);

    const feedback = makeElement("p", "g-listen-feedback");
    feedback.setAttribute("aria-live", "polite");

    card.append(audioIcon, prompt, controls, cue, form, feedback);
    container.append(top, card);
    root.append(container);

    function renderQuestion() {
      const word = words[index];
      locked = false;
      hintUsed = false;
      progress.textContent = `Câu ${index + 1}/${total}`;
      scoreValue.textContent = String(score);
      input.value = "";
      input.readOnly = false;
      input.classList.remove("g-listen-input--correct", "g-listen-input--wrong");
      submitButton.disabled = false;
      feedback.textContent = "";
      feedback.className = "g-listen-feedback";
      replayButton.hidden = !hasSpeech;
      hintButton.hidden = !hasSpeech || ctx.level === 'hard';
      replayButton.disabled = !hasSpeech;
      hintButton.disabled = false;
      clearElement(cue);
      cue.className = "g-listen-cue";

      if (!hasSpeech) {
        prompt.textContent = "Không phát được âm thanh. Hãy đoán từ từ nghĩa và phiên âm.";
        cue.hidden = false;
        cue.classList.add("g-listen-cue--fallback");
        cue.append(
          makeElement("span", "g-listen-cue-meaning", `Nghĩa: ${word.vi}`),
          makeElement("span", "g-listen-cue-ipa", `Phiên âm: ${word.ipa}`)
        );
      } else {
        prompt.textContent = "Nghe và nhập từ tiếng Anh";
        cue.hidden = true;
        ctx.speak(word.w);
      }
      input.focus({ preventScroll: true });
    }

    function finishGame() {
      if (finished) return;
      finished = true;
      locked = true;
      if (nextTimer !== null) {
        clearTimeout(nextTimer);
        nextTimer = null;
      }
      ctx.finish({ score, correct: correctCount, total });
    }

    function nextQuestion() {
      nextTimer = null;
      if (disposed || finished) return;
      index += 1;
      if (index >= total) {
        finishGame();
        return;
      }
      renderQuestion();
    }

    function onReplay() {
      if (locked || finished || disposed || !hasSpeech) return;
      ctx.speak(words[index].w);
    }

    function onHint() {
      if (locked || finished || disposed || hintUsed || !hasSpeech) return;
      hintUsed = true;
      hintButton.disabled = true;
      const word = words[index];
      cue.hidden = false;
      cue.className = "g-listen-cue g-listen-cue--hint";
      clearElement(cue);
      cue.append(
        makeElement("span", "g-listen-cue-meaning", `Nghĩa: ${word.vi}`),
        makeElement("span", "g-listen-cue-points", "Điểm câu này: 50")
      );
    }

    function onSubmit(event) {
      event.preventDefault();
      if (locked || finished || disposed) return;
      const answer = input.value.trim().toLowerCase();
      if (!answer) {
        feedback.textContent = "Hãy nhập một từ tiếng Anh.";
        feedback.className = "g-listen-feedback g-listen-feedback--bad";
        input.focus();
        return;
      }

      locked = true;
      const word = words[index];
      const isCorrect = answer === word.w.toLowerCase();
      const points = isCorrect ? (hintUsed ? 50 : 100) : 0;
      if (isCorrect) {
        score += points;
        correctCount += 1;
      }
      ctx.record(word.id, isCorrect);

      input.readOnly = true;
      submitButton.disabled = true;
      replayButton.disabled = true;
      hintButton.disabled = true;
      input.classList.add(isCorrect ? "g-listen-input--correct" : "g-listen-input--wrong");
      feedback.textContent = isCorrect
        ? `Chính xác! +${points} điểm`
        : `Chưa đúng. Đáp án đúng là: ${word.w}`;
      feedback.className = `g-listen-feedback g-listen-feedback--${isCorrect ? "good" : "bad"}`;
      scoreValue.textContent = String(score);
      nextTimer = setTimeout(nextQuestion, REVEAL_MS);
    }

    function onDocumentKeyDown(event) {
      if (locked || finished || disposed || !hasSpeech) return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      if (typeof event.key !== "string" || event.key.toLowerCase() !== "r") return;
      const active = document.activeElement;
      const editing =
        active &&
        (active.tagName === "INPUT" ||
          active.tagName === "TEXTAREA" ||
          active.isContentEditable);
      if (editing) return;
      event.preventDefault();
      onReplay();
    }

    replayButton.addEventListener("click", onReplay);
    hintButton.addEventListener("click", onHint);
    form.addEventListener("submit", onSubmit);
    document.addEventListener("keydown", onDocumentKeyDown);
    renderQuestion();

    return () => {
      disposed = true;
      locked = true;
      if (nextTimer !== null) {
        clearTimeout(nextTimer);
        nextTimer = null;
      }
      replayButton.removeEventListener("click", onReplay);
      hintButton.removeEventListener("click", onHint);
      form.removeEventListener("submit", onSubmit);
      document.removeEventListener("keydown", onDocumentKeyDown);
    };
  }
};
