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

function normalizeOption(value) {
  return String(value).trim().toLowerCase();
}

function blankExample(word) {
  const escaped = String(word.w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(^|[^a-z-])${escaped}($|[^a-z-])`, "i");
  return word.ex.replace(pattern, (_, left, right) => `${left}_____${right}`);
}

export default {
  id: "quiz",
  title: "Trắc nghiệm",
  icon: "quiz",
  desc: "Chọn đáp án đúng cho nghĩa từ và câu ví dụ.",
  mount(root, ctx) {
    const QUESTION_MS = { super: 40000, easy: 25000, hard: 8000 }[ctx.level] || 15000;
    const WRONG_OPTIONS = { super: 1, easy: 2 }[ctx.level] || 3;
    const REVEAL_MS = 1000;
    const questions = ctx.shuffle(ctx.words || []);
    const total = questions.length;

    let index = 0;
    let score = 0;
    let correctCount = 0;
    let streak = 0;
    let currentWord = null;
    let currentOptions = [];
    let locked = true;
    let finished = false;
    let disposed = false;
    let timerTimeout = null;
    let timerRaf = null;
    let nextTimer = null;
    let deadline = 0;

    if (total === 0) {
      finished = true;
      ctx.finish({ score: 0, correct: 0, total: 0 });
      return () => {
        disposed = true;
      };
    }

    const container = makeElement("section", "g-quiz");
    const top = makeElement("div", "g-quiz-top");
    const progress = makeElement("span", "g-quiz-progress");
    const meta = makeElement("div", "g-quiz-meta");

    function makeStat(labelText) {
      const stat = makeElement("span", "g-quiz-stat");
      const label = makeElement("span", "g-quiz-stat-label", `${labelText} `);
      const value = makeElement("span", "g-quiz-stat-value", "0");
      stat.append(label, value);
      meta.append(stat);
      return value;
    }

    const scoreValue = makeStat("Điểm");
    const comboValue = makeStat("Combo");
    comboValue.textContent = "x1";
    top.append(progress, meta);

    const timerBar = makeElement("div", "g-quiz-timer");
    timerBar.setAttribute("role", "progressbar");
    timerBar.setAttribute("aria-label", "Thời gian làm bài");
    timerBar.setAttribute("aria-valuemin", "0");
    timerBar.setAttribute("aria-valuemax", String(QUESTION_MS / 1000));
    timerBar.setAttribute("aria-valuenow", String(QUESTION_MS / 1000));
    const timerFill = makeElement("div", "g-quiz-timer-fill");
    timerBar.append(timerFill);

    const card = makeElement("div", "g-quiz-card");
    const content = makeElement("div", "g-quiz-content");
    const feedback = makeElement("p", "g-quiz-feedback");
    feedback.setAttribute("aria-live", "polite");
    card.append(content, feedback);
    container.append(top, timerBar, card);
    root.append(container);

    function stopTimer() {
      if (timerTimeout !== null) {
        clearTimeout(timerTimeout);
        timerTimeout = null;
      }
      if (timerRaf !== null) {
        if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(timerRaf);
        timerRaf = null;
      }
    }

    function startTimer() {
      stopTimer();
      deadline = Date.now() + QUESTION_MS;
      timerFill.style.transform = "scaleX(1)";
      timerBar.setAttribute("aria-valuenow", String(QUESTION_MS / 1000));

      const update = () => {
        if (disposed || locked || finished) return;
        const remaining = Math.max(0, deadline - Date.now());
        timerFill.style.transform = `scaleX(${remaining / QUESTION_MS})`;
        timerBar.setAttribute("aria-valuenow", String(Math.ceil(remaining / 1000)));
        if (remaining > 0 && typeof requestAnimationFrame === "function") {
          timerRaf = requestAnimationFrame(update);
        }
      };

      if (typeof requestAnimationFrame === "function") timerRaf = requestAnimationFrame(update);
      timerTimeout = setTimeout(() => {
        timerTimeout = null;
        answer(-1);
      }, QUESTION_MS);
    }

    function buildWrongLabels(word, mode) {
      const field = mode === "meaning" ? "vi" : "w";
      const labels = [];
      const used = new Set([normalizeOption(word[field])]);
      const sources = [ctx.shuffle(ctx.words || []), ctx.shuffle(ctx.allWords || [])];

      for (const source of sources) {
        for (const candidate of source) {
          if (!candidate || typeof candidate[field] !== "string") continue;
          if (candidate.id === word.id) continue;
          const label = candidate[field];
          const key = normalizeOption(label);
          if (!key || used.has(key)) continue;
          used.add(key);
          labels.push(label);
          if (labels.length === WRONG_OPTIONS) break;
        }
        if (labels.length === WRONG_OPTIONS) break;
      }
      return labels;
    }

    function updateStats() {
      scoreValue.textContent = String(score);
      comboValue.textContent = `x${Math.min(1 + streak, 5)}`;
    }

    function renderQuestion() {
      const word = questions[index];
      const mode = index % 2 === 0 ? "meaning" : "blank";
      currentWord = word;
      clearElement(content);
      clearElement(feedback);
      feedback.className = "g-quiz-feedback";
      progress.textContent = `Câu ${index + 1}/${total}`;
      updateStats();

      const prompt = makeElement(
        "p",
        "g-quiz-prompt",
        mode === "meaning" ? "Nghĩa của từ này là gì?" : "Điền từ còn thiếu vào câu sau"
      );
      prompt.prepend(icon("quiz", 20));
      content.append(prompt);

      if (mode === "meaning") {
        content.append(makeElement("div", "g-quiz-word", word.w));
      } else {
        content.append(makeElement("p", "g-quiz-sentence", blankExample(word)));
        content.append(makeElement("p", "g-quiz-exvi", `Gợi ý: ${word.exVi}`));
      }

      const field = mode === "meaning" ? "vi" : "w";
      const correctLabel = word[field];
      const choices = [{ text: correctLabel, correct: true }];
      for (const label of buildWrongLabels(word, mode)) {
        choices.push({ text: label, correct: false });
      }

      currentOptions = ctx.shuffle(choices).map((choice, optionIndex) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "g-quiz-option";
        if (mode === "blank") button.classList.add("g-quiz-option--word");
        button.dataset.optionIndex = String(optionIndex);
        button.setAttribute("aria-label", choice.text);

        const key = makeElement("span", "g-quiz-key", String(optionIndex + 1));
        const text = makeElement("span", "g-quiz-option-text", choice.text);
        button.append(key, text);
        return { button, text: choice.text, correct: choice.correct };
      });

      const options = makeElement("div", "g-quiz-options");
      options.setAttribute("role", "group");
      options.setAttribute("aria-label", "Các lựa chọn");
      for (const option of currentOptions) options.append(option.button);
      content.append(options);

      locked = false;
      startTimer();
    }

    function finishGame() {
      if (finished) return;
      finished = true;
      locked = true;
      stopTimer();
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

    function answer(selectedIndex) {
      if (locked || finished || disposed || !currentWord) return;
      locked = true;
      stopTimer();

      const selected = selectedIndex >= 0 ? currentOptions[selectedIndex] || null : null;
      const isCorrect = Boolean(selected && selected.correct);
      const multiplier = Math.min(1 + streak, 5);
      let points = 0;

      if (isCorrect) {
        points = 100 * multiplier;
        score += points;
        correctCount += 1;
        streak += 1;
      } else {
        streak = 0;
      }

      ctx.record(currentWord.id, isCorrect);

      const correctOption = currentOptions.find((option) => option.correct);
      for (const option of currentOptions) {
        option.button.disabled = true;
        if (option.correct) option.button.classList.add("g-quiz-option--correct");
        if (selected && option === selected && !option.correct) {
          option.button.classList.add("g-quiz-option--wrong");
        }
      }

      updateStats();
      if (isCorrect) {
        feedback.textContent = `Chính xác! +${points} điểm (x${multiplier})`;
        feedback.className = "g-quiz-feedback g-quiz-feedback--good";
      } else if (selectedIndex < 0) {
        timerFill.style.transform = "scaleX(0)";
        feedback.textContent = `Hết giờ! Đáp án đúng: ${correctOption ? correctOption.text : ""}`;
        feedback.className = "g-quiz-feedback g-quiz-feedback--bad";
      } else {
        feedback.textContent = `Chưa đúng. Đáp án đúng: ${correctOption ? correctOption.text : ""}`;
        feedback.className = "g-quiz-feedback g-quiz-feedback--bad";
      }

      nextTimer = setTimeout(nextQuestion, REVEAL_MS);
    }

    function findOption(target) {
      let node = target;
      while (node && node !== root) {
        if (node.classList && node.classList.contains("g-quiz-option")) return node;
        node = node.parentElement;
      }
      return null;
    }

    function onRootClick(event) {
      if (locked || finished || disposed) return;
      const button = findOption(event.target);
      if (!button || !button.dataset) return;
      const optionIndex = Number(button.dataset.optionIndex);
      if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= currentOptions.length) {
        return;
      }
      answer(optionIndex);
    }

    function onDocumentKeyDown(event) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      if (typeof event.key !== "string" || event.key.length !== 1) return;
      const number = Number(event.key);
      if (!Number.isInteger(number) || number < 1 || number > 4) return;
      if (number > currentOptions.length) return;
      answer(number - 1);
    }

    root.addEventListener("click", onRootClick);
    document.addEventListener("keydown", onDocumentKeyDown);
    renderQuestion();

    return () => {
      disposed = true;
      locked = true;
      stopTimer();
      if (nextTimer !== null) {
        clearTimeout(nextTimer);
        nextTimer = null;
      }
      root.removeEventListener("click", onRootClick);
      document.removeEventListener("keydown", onDocumentKeyDown);
    };
  }
};
