document.querySelectorAll(".button").forEach((button) => {
  button.addEventListener("click", (event) => {
    const bounds = button.getBoundingClientRect();
    const size = Math.hypot(bounds.width, bounds.height) * 2;
    const ripple = document.createElement("span");

    const x = event.detail === 0
      ? bounds.width / 2
      : event.clientX - bounds.left;

    const y = event.detail === 0
      ? bounds.height / 2
      : event.clientY - bounds.top;

    ripple.className = "ripple";
    ripple.setAttribute("aria-hidden", "true");
    ripple.style.width = `${size}px`;
    ripple.style.height = `${size}px`;
    ripple.style.left = `${x - size / 2}px`;
    ripple.style.top = `${y - size / 2}px`;

    button.appendChild(ripple);
    setTimeout(() => ripple.remove(), 750);
  });
});

// Плавное магнитное притяжение шара с инерцией
const art = document.querySelector(".art");
const sphere = art?.querySelector(".sphere");

if (art && sphere) {
  const strength = 44; // Максимум 22 px по каждой оси
  const inertia = 240; // Больше значение — мягче движение
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  let x = 0, y = 0;
  let targetX = 0, targetY = 0;
  let frame = null;
  let lastTime = null;

  function render() {
    sphere.style.setProperty("--magnet-x", `${x}px`);
    sphere.style.setProperty("--magnet-y", `${y}px`);
  }

  function animate(time) {
    const dt = lastTime === null ? 16.67 : Math.min(time - lastTime, 50);
    lastTime = time;
    const smoothing = 1 - Math.exp(-dt / inertia);

    x += (targetX - x) * smoothing;
    y += (targetY - y) * smoothing;

    if (Math.abs(targetX - x) < 0.03 && Math.abs(targetY - y) < 0.03) {
      x = targetX;
      y = targetY;
      render();
      frame = null;
      lastTime = null;
      return;
    }

    render();
    frame = requestAnimationFrame(animate);
  }

  function startAnimation() {
    if (frame === null && !reducedMotion.matches) {
      frame = requestAnimationFrame(animate);
    }
  }

  function resetMagnet() {
    targetX = targetY = 0;
    startAnimation();
  }

  art.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch" || reducedMotion.matches) return;
    const bounds = art.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;

    const clamp = (v) => Math.max(-0.5, Math.min(0.5, v));
    targetX = clamp((event.clientX - bounds.left) / bounds.width - 0.5) * strength;
    targetY = clamp((event.clientY - bounds.top) / bounds.height - 0.5) * strength;
    startAnimation();
  });

  art.addEventListener("pointerleave", resetMagnet);
  art.addEventListener("pointercancel", resetMagnet);
  window.addEventListener("blur", resetMagnet);

  reducedMotion.addEventListener("change", () => {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    lastTime = null;
    x = y = targetX = targetY = 0;
    render();
  });

  // Удержали курсор на шаре (hold в настройках анимации): вспышка и две
  // волны света. Событие "violet:hold" присылает motion.js
  art.addEventListener("violet:hold", () => {
    art.classList.remove("is-ignited");
    art.querySelectorAll(".ignite-wave").forEach((wave) => wave.remove());
    void art.offsetWidth; // перезапуск анимации при повторном удержании
    art.classList.add("is-ignited");
    for (let i = 0; i < 2; i++) {
      const wave = document.createElement("span");
      wave.className = "ignite-wave";
      wave.style.width = sphere.offsetWidth + "px";
      sphere.after(wave);
    }
    setTimeout(() => {
      art.classList.remove("is-ignited");
      art.querySelectorAll(".ignite-wave").forEach((wave) => wave.remove());
    }, 1700);
  });
}

// Горизонтальная прокрутка портфолио
(() => {
  const track = document.querySelector("#portfolio");
  const [prev, next] = document.querySelectorAll(".works-nav button");
  const cards = [...track.children];
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  // Карточки, скрытые фильтром направлений (motion.js), не считаем
  const shown = () => cards.filter(card => !card.hidden);
  const step = () => {
    const [a, b] = shown();
    return a && b ? b.offsetLeft - a.offsetLeft : track.clientWidth;
  };
  const limit = () => track.scrollWidth - track.clientWidth;
  const atEdge = direction => direction > 0
    ? track.scrollLeft >= limit() - 1
    : track.scrollLeft <= 1;

  function update() {
    prev.disabled = atEdge(-1);
    next.disabled = atEdge(1);
  }

  let target = null;
  function move(direction) {
    const width = step();
    const index = Math.round((target ?? track.scrollLeft) / width);
    target = Math.max(0, Math.min(limit(), (index + direction) * width));
    track.scrollTo({ left: target, behavior: motion.matches ? "instant" : "smooth" });
  }

  prev.onclick = () => move(-1);
  next.onclick = () => move(1);
  track.addEventListener("scroll", update);
  track.addEventListener("scrollend", () => { target = null; });
  track.addEventListener("pointerdown", () => { target = null; });
  new ResizeObserver(() => { target = null; update(); }).observe(track);
  // Фильтр поменял набор карточек
  track.addEventListener("violet:filter", () => { target = null; update(); });
  update();

  // Вертикальное колесо не перехватываем: оно прокручивает страницу.
  // Горизонтальный свайп тачпада, Shift+колесо и стрелки (когда лента
  // в фокусе) браузер листает сам, scroll-snap выравнивает по карточкам.
})();
