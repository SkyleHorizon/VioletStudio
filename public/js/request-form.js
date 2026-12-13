// Форма заявки: тема (новый проект / общий вопрос) и отправка на бэкенд
// (POST /api/requests). Анимацию страницы делает motion.js.
(() => {
  const form = document.getElementById("brief");
  const button = form.querySelector('button[type="submit"]');
  const label = button.querySelector(".button-label");
  const status = document.getElementById("form-status");
  const fallback = document.getElementById("fallback");
  const idleStatus = status.textContent;

  // Тема: новый проект или общий вопрос (request.html?topic=question).
  // У вопроса нет выбора услуги, у поля другое название и пример.
  const TOPICS = {
    project: {
      field: "О проекте",
      placeholder: "Например, нужен визуальный стиль для музыкального фестиваля",
      title: "Заявка на проект — Violet",
      button: "Отправить заявку",
    },
    question: {
      field: "Ваш вопрос",
      placeholder: "Например, сколько длится работа над айдентикой?",
      title: "Вопрос студии — Violet",
      button: "Отправить вопрос",
    },
  };
  const fieldName = form.querySelector(".field-name");
  const textarea = form.elements.project;
  const serviceBox = form.querySelector(".collapse");

  function setTopic(topic, instant) {
    if (!TOPICS[topic]) topic = "project";
    const t = TOPICS[topic];
    form.dataset.topic = topic;
    form.querySelector(`[name="topic"][value="${topic}"]`).checked = true;
    serviceBox.inert = topic !== "project";
    textarea.placeholder = t.placeholder;
    if (!button.disabled) label.textContent = t.button;
    document.title = t.title;
    if (instant || fieldName.textContent === t.field) {
      fieldName.textContent = t.field;
      return;
    }
    // Название поля гаснет и появляется уже новым
    fieldName.classList.add("is-changing");
    setTimeout(() => {
      fieldName.textContent = t.field;
      fieldName.classList.remove("is-changing");
    }, 300);
    history.replaceState(null, "", topic === "project" ? location.pathname : "?topic=" + topic);
  }

  form.addEventListener("change", event => {
    if (event.target.name === "topic") setTopic(event.target.value);
  });
  setTopic(new URLSearchParams(location.search).get("topic"), true);

  function say(text, tone = "") {
    status.textContent = text;
    status.dataset.tone = tone;
  }

  // aria-invalid="false", а не без атрибута: иначе Chrome сам называет
  // читалкам пустую обязательную галочку согласия ошибочной
  function clearErrors() {
    form.querySelectorAll("[aria-invalid]").forEach(field => field.setAttribute("aria-invalid", "false"));
  }

  form.addEventListener("input", () => {
    if (status.dataset.tone) say(idleStatus);
    clearErrors();
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (button.disabled) return;

    clearErrors();
    fallback.hidden = true;
    button.disabled = true;
    label.textContent = "Отправляем…";
    say("");

    const data = Object.fromEntries(new FormData(form));
    if (data.topic === "question") delete data.service; // услуга — только у заявки на проект

    try {
      const response = await fetch(form.action, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(data),
      });
      const result = await response.json().catch(() => ({}));

      if (response.ok) {
        const topic = form.dataset.topic;
        form.reset();
        setTopic(topic, true); // reset() вернул бы переключатель на «Новый проект»
        say(topic === "question"
          ? "Спасибо! Вопрос получен, скоро ответим на вашу почту."
          : "Спасибо! Заявка получена, скоро ответим на вашу почту.", "success");
        return;
      }
      if (response.status === 400 && result.errors) {
        const fields = Object.keys(result.errors);
        fields.forEach(name => form.elements[name]?.setAttribute?.("aria-invalid", "true"));
        say(Object.values(result.errors).join(" "), "error");
        const first = form.elements[fields[0]];
        (first instanceof RadioNodeList ? first[0] : first)?.focus();
        return;
      }
      if (response.status === 429 && result.error) {
        say(result.error, "error");
        return;
      }
      throw new Error(`HTTP ${response.status}`);
    } catch {
      say("Не получилось отправить заявку. Попробуйте ещё раз.", "error");
      fallback.hidden = false;
    } finally {
      button.disabled = false;
      label.textContent = TOPICS[form.dataset.topic].button;
      // Пока шла отправка, кнопка была выключена и потеряла фокус:
      // возвращаем его, чтобы клавиатура не начинала с начала страницы
      if (document.activeElement === document.body) button.focus();
    }
  });
})();
