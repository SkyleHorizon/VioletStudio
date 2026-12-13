const form = document.getElementById("brief");
form.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(form);
  const subject = "Заявка на проект — " + data.get("service");
  const body = [
    "Направление: " + data.get("service"),
    data.get("project").trim(),
    "Имя: " + data.get("person").trim(),
    "Почта: " + data.get("email")
  ].join("\r\n\r\n");
  document.getElementById("fallback").hidden = false;
  location.href = "mailto:hello@violet.studio?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
});
