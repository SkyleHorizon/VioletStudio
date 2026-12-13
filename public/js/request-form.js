// Отправка заявки на бэкенд (POST /api/requests).
(() => {
  const form = document.getElementById("brief");
  const button = form.querySelector('button[type="submit"]');
  const label = button.querySelector(".button-label");
  const status = document.getElementById("form-status");
  const fallback = document.getElementById("fallback");
  const idleLabel = label.textContent;
  const idleStatus = status.textContent;

  function say(text, tone = "") {
    status.textContent = text;
    status.dataset.tone = tone;
  }

  function clearErrors() {
    form.querySelectorAll("[aria-invalid]").forEach(field => field.removeAttribute("aria-invalid"));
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

    try {
      const response = await fetch(form.action, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      const result = await response.json().catch(() => ({}));

      if (response.ok) {
        form.reset();
        say("Спасибо! Заявка получена, скоро ответим на вашу почту.", "success");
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
      label.textContent = idleLabel;
    }
  });
})();
