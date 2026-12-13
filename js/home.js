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

document.querySelectorAll(".work-card").forEach((card) => {
  card.addEventListener("click", (event) => {
    const cover = card.querySelector(".work-cover");
    const bounds = cover.getBoundingClientRect();


    const clickedCover =
      event.detail > 0 && cover.contains(event.target);

    const x = clickedCover
      ? event.clientX - bounds.left
      : bounds.width / 2;

    const y = clickedCover
      ? event.clientY - bounds.top
      : bounds.height / 2;

    cover.querySelector(".work-flash")?.remove();

    const flash = document.createElement("span");
    flash.className = "work-flash";
    flash.setAttribute("aria-hidden", "true");
    flash.style.setProperty("--flash-x", `${x}px`);
    flash.style.setProperty("--flash-y", `${y}px`);

    cover.appendChild(flash);
    setTimeout(() => flash.remove(), 800);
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
}

// Горизонтальная прокрутка портфолио
(() => {
  const track = document.querySelector("#portfolio");
  const [prev, next] = document.querySelectorAll(".works-nav button");
  const cards = [...track.children];
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const step = () => cards[1].offsetLeft - cards[0].offsetLeft;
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
  update();

  let last = 0, sign = 0, total = 0;
  track.addEventListener("wheel", event => {
    if (event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    const direction = Math.sign(event.deltaY);
    if (!direction || atEdge(direction) && (target === null || Math.abs(target - track.scrollLeft) < 1)) return;
    event.preventDefault();
    const now = performance.now();
    if (sign !== direction || now - last > 160) total = 0;
    sign = direction;
    last = now;
    total += Math.abs(event.deltaY) * (event.deltaMode ? 40 : 1);
    if (total >= 35) {
      move(direction);
      total = Math.abs(event.deltaY) >= 80 || event.deltaMode ? 0 : -220;
    }
  }, { passive:false });

  track.addEventListener("keydown", event => {
    if (!["ArrowLeft","ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    const adjacent = cards[cards.indexOf(event.target) + (event.key === "ArrowRight" ? 1 : -1)];
    adjacent?.focus();
  });
})();
