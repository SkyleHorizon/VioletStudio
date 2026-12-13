/* ================================================================
   VIOLET MOTION — общий движок анимации для всех страниц сайта.

   Подключение в <head> каждой страницы (пути — от папки public/):
     <link rel="stylesheet" href="css/motion.css">
     <script src="js/motion.js"></script>
   Объёмная сцена главной — отдельный файл js/hero3d.js, его страница
   подключает сразу после motion.js.

   Скрипт обычный, не модуль, поэтому работает и при открытии файла
   с диска, и с сервера (backend/app.py отдаёт папку public/).
   Движок запускается, когда страница разобрана целиком.
   Разметка не нужна: прелоадер, курсор и след движок создаёт сам.

   Настройки страницы — объект window.VIOLET_MOTION в самой странице
   (его можно объявить в любом месте до конца <body>):

   loader     прелоадер; false — страница без него. Объект:
     note         подпись на входном экране
     title        заголовок входного экрана (по умолчанию "Violet Studio")
     letters      буквы, которые сменяют друг друга (по умолчанию "VIOLET")
     minDuration  сколько минимум длится первая загрузка, мс (2400)
     maxDuration  дольше этого прелоадер не ждёт, мс (8000)
     gate         false — без входного экрана
   menu       полноэкранное меню; кнопка «Меню» встаёт в конец шапки.
              Работает и при «уменьшении движения», только без анимации.
              Объект:
     items        пункты [подпись, ссылка], например ["Проекты", "#works"]
     place        куда поставить кнопку (по умолчанию ".navigation")
     email        почта сбоку
     note         подпись внизу
   filter     фильтр проектов: кнопка и полноэкранный слой с направлениями.
              Работает и при «уменьшении движения», только без анимации.
              Направления карточки пишутся в её data-tags через запятую.
              Объект:
     list         список карточек, например "#portfolio"
     place        перед каким элементом поставить кнопку
     count        элемент со счётчиком «… / 06»: число в конце обновится
     tags         порядок направлений в слое (по умолчанию как в карточках)
     all          пункт «все» (по умолчанию «Все проекты»)
     title, note  подпись сверху и внизу слоя
   transition шторка при переходе на другую страницу сайта. Включена
              сама; название в шторке берётся из пунктов меню.
              false — выключить; { title: "…" } — название, если
              страницы нет в меню (по умолчанию «Violet»)
   reveal     что и как проявлять; каждый пункт — объект:
     s          CSS-селектор
     type       split   — текст по словам
                chars   — текст по буквам
                up      — подъём с проявлением
                fade    — проявление
                zoom    — приближение из размытия
                clip    — шторка снизу
                expand  — раскрытие из центра
                line    — граница прорисовывается слева направо
                          (занимает ::before элемента)
     delay      задержка, мс
     stagger    шаг задержки между соседними элементами, мс
     mod        через сколько элементов шаг начинается заново
     intro      true — проявить сразу после прелоадера, а не при прокрутке
     r          скругление шторки для clip и expand, например "24px"
     innerZoom  true — у clip содержимое ещё и уменьшается
     side       "bottom" — для line, если граница снизу, а не сверху
   parallax   [селектор, сила]: плюс — отстаёт от прокрутки, минус — обгоняет
   magnetic   селекторы кнопок, которые тянутся за курсором
   hover      дополнительные селекторы, над которыми курсор увеличивается
              (ссылки, кнопки и подписи увеличивают его и так)
   labels     [селектор, подпись, вид]: курсор становится кругом с текстом;
              вид "view" — тёмный стеклянный круг (для «Смотреть»)
   drag       селекторы лент с прокруткой вбок: их можно тянуть мышью,
              курсор показывает стрелки и «Тянуть»
   hold       [селектор, подпись, мс]: нажать и держать; вокруг курсора
              заполняется кольцо (по умолчанию 1200 мс), потом элемент
              получает событие "violet:hold"
   marquee    селектор ленты бегущей строки
   grain      зерно плёнки поверх всей страницы: true или объект
     strength     сила (по умолчанию 1)
     size         сторона плитки шума, px (по умолчанию 128)
     fps          сколько раз в секунду зерно меняется (12)
              На сенсорных экранах зерно неподвижное.

   Прелоадер считает настоящую загрузку: шрифты, картинки и саму
   страницу. Входной экран с кнопками «Войти» и «Войти без звука»
   показывается один раз за сессию, дальше идёт короткий прелоадер.

   Для других скриптов есть window.VioletMotion:
     VioletMotion.wait(promise, weight)
                    прелоадер дождётся promise, например загрузки
                    3D-сцены; weight — доля в счётчике, по умолчанию 1
                    (у шрифтов 2, у страницы 3)
     VioletMotion.sound
                    true, если посетитель вошёл со звуком
     событие "violet:enter" на document, в e.detail.sound — выбор
                    приходит прямо из нажатия кнопки входа
     событие "violet:sound" — звук включили или выключили (e.detail.on)
     VioletMotion.play("tick" | "whoosh" | "chime")
                    короткий звук интерфейса, если звук включён
     VioletMotion.velocity
                    скорость прокрутки, сглаженная: пиксели за кадр
                    при 60 кадрах в секунду, плюс — вниз

   Звук (раздел 4) синтезируется в браузере, файлов не нужно.
   Кнопка «Звук» стоит в левом нижнем углу. Выключить его на странице:
     sound: false  в window.VIOLET_MOTION
   ================================================================ */


/* ---------- 1. Включение до первой отрисовки ----------
   Класс .motion прячет блоки до их появления, .is-loading закрывает
   страницу до прелоадера. Если движок не запустится за 4 секунды,
   страница вернётся в обычный вид. */
(function () {
  var root = document.documentElement;
  // VioletMotion.wait можно вызывать сразу, даже до запуска движка
  var api = window.VioletMotion = window.VioletMotion || {};
  api.queue = api.queue || [];
  api.wait = api.wait || function (promise, weight) {
    api.queue.push([promise, weight]);
    return promise;
  };
  try { api.sound = sessionStorage.getItem("violet-sound") === "on"; } catch (e) { api.sound = false; }
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  root.classList.add("motion", "is-loading");
  setTimeout(function () {
    if (!window.__violetMotion) root.classList.remove("motion", "is-loading");
  }, 4000);
})();


/* ---------- 2. След за курсором ---------- */
;(function () {
  function start() {
    if (document.getElementById('violet-tail')) return;
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.id = 'violet-tail';
    svg.setAttribute('aria-hidden','true');
    svg.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147483646;overflow:hidden';
    svg.innerHTML = '<g fill="none" stroke-linecap="round" stroke="#cfabff">' +
      Array.from({length: 8}, (_,i) =>
        '<path stroke-width="'+(1.6-i*.13)+'" opacity=".17" stroke-dasharray="'+(8+i*8)+' 100000"/>'
      ).join('') + '</g>';
    svg.style.filter = 'drop-shadow(0 0 2px #b683ff66)';
    const paths = svg.querySelectorAll('path');
    const test = document.createElement('button');
    test.type = 'button';
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    test.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:2147483647;padding:9px 14px;border-radius:22px;border:1px solid #cf98ff;background:#36145c;color:white;font:14px Arial;cursor:pointer';
    document.body.append(svg,test);
    let active, frame, last, x, y;
    const chain = [];
    function stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      chain.length = 0;

      svg.style.opacity = '0';
    }
    function setup() {
      stop();
      active = !reduced.matches;
      test.textContent = 'Включить след';
      test.hidden = active;
    }
    function draw(time) {
      frame = 0;
      if (!chain.length) {
        for (let i=0;i<8;i++) chain.push({x,y});
        last = time - 16;
      }
      const k = 1 - Math.exp(-Math.max(1,Math.min(50,time-last))/21);
      last = time;
      let d = 'M'+x+' '+y, length = 0;
      chain[0] = {x,y};
      for (let i=1;i<chain.length;i++) {
        const a=chain[i-1], b=chain[i];
        b.x += (a.x-b.x)*k;
        b.y += (a.y-b.y)*k;
        length += Math.hypot(a.x-b.x,a.y-b.y);
        d += ' Q'+a.x+' '+a.y+' '+(a.x+b.x)/2+' '+(a.y+b.y)/2;
      }
      paths.forEach(path => path.setAttribute('d',d));
      svg.style.opacity = Math.min(.88,length/16);
      if (length > .25) frame = requestAnimationFrame(draw);
    }
    test.addEventListener('click', () => {
      stop();
      active = true;
      test.hidden = true;
    });
    window.addEventListener('mousemove', event => {
      if (!active) return;
      x = event.clientX;
      y = event.clientY;
      if (!chain.length) draw(performance.now());
      else if (!frame) frame = requestAnimationFrame(draw);
    }, true);
    document.documentElement.addEventListener('mouseleave',stop);
    window.addEventListener('blur',stop);
    reduced.addEventListener('change',setup);
    setup();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',start);
  else start();
})();


/* ---------- 3. Движок ---------- */
(function () {
  function init() {
    const CONFIG = window.VIOLET_MOTION || {};
    const api = window.VioletMotion;
    const root = document.documentElement;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
    const $$ = (s) => [...document.querySelectorAll(s)];
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const ease = (dt, ms) => 1 - Math.exp(-dt / ms);
    // Без motion.css анимация не нужна: страница остаётся обычной
    const cssReady = getComputedStyle(root).getPropertyValue("--ease-out").trim() !== "";
    const plain = () => {
      root.classList.remove("motion", "is-loading");
      api.wait = (promise) => promise;
      api.queue.length = 0;
      window.__violetMotion = true;
    };

    if (!cssReady) { plain(); return; }

    // Кому каждый кадр нужна прокрутка: цикл кадров читает scrollY один
    // раз и передаёт его сюда. Своё чтение scrollY в событии scroll
    // заставляет браузер лишний раз пересчитывать стили посреди кадра.
    const perFrame = [];
    const looping = !reduced && root.classList.contains("motion");

    // Меню — это навигация, поэтому оно есть и при «уменьшении движения»
    if (CONFIG.menu) createMenu(CONFIG.menu);
    // Фильтр проектов тоже работает всегда, анимация — только при .motion
    if (CONFIG.filter) createFilter(CONFIG.filter);

    if (reduced || !root.classList.contains("motion")) { plain(); return; }

    /* Разбивка текста на слова или буквы */
    function split(el, chars) {
      if (el.classList.contains("split")) return;
      let i = 0;
      const walk = (node) => {
        for (const child of [...node.childNodes]) {
          if (child.nodeType === Node.TEXT_NODE) {
            const frag = document.createDocumentFragment();
            for (const token of child.textContent.split(/(\s+)/)) {
              if (!token) continue;
              if (!token.trim()) { frag.append(" "); continue; }
              for (const unit of chars ? [...token] : [token]) {
                const outer = document.createElement("span");
                const inner = document.createElement("span");
                outer.className = "w";
                inner.className = "w-i";
                inner.textContent = unit;
                inner.style.setProperty("--i", i++);
                outer.append(inner);
                frag.append(outer);
              }
            }
            child.replaceWith(frag);
          } else if (child.nodeType === Node.ELEMENT_NODE && child.tagName !== "BR") {
            walk(child);
          }
        }
      };
      walk(el);
      el.classList.add("split");

      // Градиентный текст (background-clip: text) переносим на каждое слово,
      // иначе он пропадает у сдвинутых элементов.
      for (const node of el.querySelectorAll(":not(.w):not(.w-i)")) {
        const cs = getComputedStyle(node);
        if (cs.backgroundImage === "none") continue;
        if (![cs.backgroundClip, cs.webkitBackgroundClip].includes("text")) continue;
        for (const word of node.querySelectorAll(".w-i")) {
          word.style.backgroundImage = cs.backgroundImage;
          word.style.webkitBackgroundClip = "text";
          word.style.backgroundClip = "text";
          word.style.color = "transparent";
          word.style.webkitTextFillColor = "transparent";
        }
        node.style.background = "none";
      }
    }

    /* Линия рисуется того же цвета и толщины, что и граница элемента */
    function prepareLine(el, bottom) {
      const cs = getComputedStyle(el);
      const width = parseFloat(bottom ? cs.borderBottomWidth : cs.borderTopWidth);
      if (width > 0) {
        el.style.setProperty("--line-width", width + "px");
        el.style.setProperty("--line-color", bottom ? cs.borderBottomColor : cs.borderTopColor);
      }
      el.classList.add("rv-line");
      if (bottom) el.classList.add("rv-line--bottom");
    }

    /* Подготовка элементов к проявлению */
    const intro = [];
    const observed = [];
    for (const item of CONFIG.reveal || []) {
      const { s, type, stagger = 0, delay = 0, mod = Infinity, r } = item;
      $$(s).forEach((el, index) => {
        el.style.setProperty("--d", delay + (index % mod) * stagger + "ms");
        if (r) el.style.setProperty("--r", r);
        if (type === "split" || type === "chars") {
          split(el, type === "chars");
        } else if (type === "line") {
          prepareLine(el, item.side === "bottom");
        } else {
          if ((type === "up" || type === "zoom") && getComputedStyle(el).display === "inline") {
            el.classList.add("rv-inline");
          }
          if (item.innerZoom) for (const child of el.children) child.classList.add("rv-child");
          el.classList.add("rv-" + type);
        }
        (item.intro ? intro : observed).push(el);
      });
    }

    /* Плавная прокрутка колесом */
    const scroll = { current: scrollY, target: scrollY, active: false };
    const maxScroll = () => root.scrollHeight - innerHeight;

    function innerScrollable(node, dy) {
      for (; node && node !== document.body && node !== root; node = node.parentElement) {
        const oy = getComputedStyle(node).overflowY;
        if ((oy === "auto" || oy === "scroll") && node.scrollHeight > node.clientHeight + 1) {
          const can = dy > 0
            ? node.scrollTop + node.clientHeight < node.scrollHeight - 1
            : node.scrollTop > 0;
          if (can) return true;
        }
      }
      return false;
    }

    // Слушаем на window: обработчики вложенных элементов (например,
    // горизонтальной ленты проектов) срабатывают раньше и могут отменить событие.
    addEventListener("wheel", (e) => {
      if (e.defaultPrevented || e.ctrlKey) return;
      if (root.classList.contains("is-loading")) { e.preventDefault(); return; }
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (innerScrollable(e.target, e.deltaY)) return;
      e.preventDefault();
      // под открытым меню или фильтром страница стоит
      if (root.classList.contains("menu-open") || root.classList.contains("filter-open")) return;
      const unit = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? innerHeight : 1;
      if (!scroll.active) scroll.current = scroll.target = scrollY;
      scroll.target = clamp(scroll.target + e.deltaY * unit, 0, maxScroll());
      scroll.active = true;
    }, { passive: false });

    // Пока идёт прелоадер, клавиши тоже не прокручивают страницу под ним
    const scrollKeys = ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "];
    addEventListener("keydown", (e) => {
      if (!root.classList.contains("is-loading") || !scrollKeys.includes(e.key)) return;
      if (e.key === " " && e.target.closest?.("button, input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
    });

    addEventListener("scroll", () => {
      if (!scroll.active) scroll.current = scroll.target = scrollY;
    }, { passive: true });

    // Куда встаёт раздел при переходе по якорю: на 20px ниже верха экрана
    const sectionY = (target) => clamp(target.getBoundingClientRect().top + scrollY - 20, 0, maxScroll());

    // Пришли по ссылке с другой страницы (index.html#works): пока прелоадер
    // закрывает страницу, ставим раздел туда же, куда ведёт плавная прокрутка
    function alignToHash() {
      const id = decodeURIComponent(location.hash.slice(1));
      const target = id && document.getElementById(id);
      if (target) scrollTo(0, sectionY(target));
    }

    // Ссылки на разделы этой же страницы: "#works" или "index.html#works"
    document.addEventListener("click", (e) => {
      const link = e.target.closest?.("a[href]");
      if (!link || e.defaultPrevented) return;
      if (!link.getAttribute("href").includes("#")) return;
      if (link.href.split("#")[0] !== location.href.split("#")[0]) return;
      const id = decodeURIComponent(link.hash.slice(1));
      const target = id ? document.getElementById(id) : null;
      if (id && !target) return;
      e.preventDefault();
      scroll.current = scrollY;
      scroll.target = target ? sectionY(target) : 0;
      scroll.active = true;
      // Фокус переезжает туда же, куда едет страница: следующий Tab
      // пойдёт по этому разделу, а не с начала страницы
      if (target) {
        if (!target.matches("a[href], button, input, select, textarea, [tabindex]")) {
          target.setAttribute("tabindex", "-1");
          target.classList.add("v-target");
        }
        target.focus({ preventScroll: true });
      }
    });

    // Фокус с клавиатуры пришёл в блок, который ещё проявляется: он
    // показывается сразу, без своей задержки, иначе рамка фокуса
    // обводит пустое место
    document.addEventListener("focusin", (e) => {
      for (let el = e.target; el && el !== document.body; el = el.parentElement) {
        if (!el.matches(".rv-up, .rv-fade, .rv-zoom, .rv-clip, .rv-expand")) continue;
        el.style.setProperty("--d", "0ms");
        el.classList.add("is-in", "rv-focus");
      }
    });

    /* Параллакс */
    const layers = (CONFIG.parallax || []).flatMap(([s, speed]) =>
      $$(s).map((el) => ({ el, speed, y: 0 })));
    let parallaxAt = null;

    function parallax(force) {
      if (!layers.length || (!force && scrollY === parallaxAt)) return;
      parallaxAt = scrollY;
      const vh = innerHeight;
      const next = layers.map((layer) => {
        const rect = layer.el.getBoundingClientRect();
        const top = rect.top - layer.y;
        if (top > vh * 1.5 || top + rect.height < -vh * 0.5) return layer.y;
        return clamp(-(top + rect.height / 2 - vh / 2) * layer.speed, -140, 140);
      });
      layers.forEach((layer, i) => {
        layer.y = next[i];
        layer.el.style.translate = `0 ${layer.y.toFixed(1)}px`;
      });
    }

    /* Магнитные кнопки. magnetize возвращает функцию, которая снимает магнит. */
    const magnets = [];

    function magnetize(el) {
      if (!fine) return () => {};
      const m = { el, x: 0, y: 0, tx: 0, ty: 0 };
      const move = (e) => {
        if (e.pointerType !== "mouse") return;
        const rect = el.getBoundingClientRect();
        m.tx = (e.clientX - (rect.left - m.x + rect.width / 2)) * 0.32;
        m.ty = (e.clientY - (rect.top - m.y + rect.height / 2)) * 0.32;
      };
      const reset = () => { m.tx = m.ty = 0; };
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerleave", reset);
      magnets.push(m);
      return () => {
        el.removeEventListener("pointermove", move);
        el.removeEventListener("pointerleave", reset);
        const i = magnets.indexOf(m);
        if (i >= 0) magnets.splice(i, 1);
      };
    }

    new Set((CONFIG.magnetic || []).flatMap((s) => $$(s))).forEach((el) => magnetize(el));

    /* Курсор */
    function createCursor() {
      if (!fine) return null;
      const el = document.createElement("div");
      el.className = "cursor";
      el.setAttribute("aria-hidden", "true");
      el.innerHTML = '<div class="cursor-ring">' +
        '<svg class="cursor-hold" viewBox="0 0 124 124"><circle class="cursor-hold-track" cx="62" cy="62" r="58"/>' +
        '<circle class="cursor-hold-fill" cx="62" cy="62" r="58" pathLength="1"/></svg>' +
        '<div class="cursor-shape"><i class="cursor-arrow cursor-arrow--l"></i><span class="cursor-label"></span>' +
        '<i class="cursor-arrow cursor-arrow--r"></i></div></div><div class="cursor-dot"></div>';
      document.body.append(el);
      root.classList.add("has-cursor");

      const ring = el.querySelector(".cursor-ring");
      const dot = el.querySelector(".cursor-dot");
      const label = el.querySelector(".cursor-label");
      const interactive = ['a', 'button', 'label', 'select', 'summary', '[tabindex]:not([tabindex="-1"])',
        ...(CONFIG.hover || [])].join(", ");
      const textField = 'textarea, input:not([type="radio"]):not([type="checkbox"])';
      const dragSel = (CONFIG.drag || []).join(", ");
      const holds = CONFIG.hold || [];
      const p = { mx: 0, my: 0, rx: 0, ry: 0, seen: false };
      const hold = { el: null, ms: 1200, p: 0, pressing: false, lockUntil: 0 };
      const drag = { el: null, active: false, x: 0, start: 0, v: 0, t: 0, suppress: false, snap: "" };
      const find = (list, t) => list.find(([s]) => t.closest(s));

      addEventListener("pointermove", (e) => {
        if (e.pointerType !== "mouse") return;
        p.mx = e.clientX;
        p.my = e.clientY;
        if (!p.seen) { p.rx = p.mx; p.ry = p.my; p.seen = true; }
        el.classList.add("is-visible");
      }, { passive: true });

      root.addEventListener("mouseleave", () => el.classList.remove("is-visible"));
      addEventListener("blur", () => { el.classList.remove("is-visible"); hold.pressing = false; });
      addEventListener("pointerdown", () => el.classList.add("is-down"));
      addEventListener("pointerup", () => el.classList.remove("is-down"));

      /* Состояние курсора по элементу под ним:
         удержание (hold) > подпись (labels) > увеличение над ссылкой.
         Над лентой (drag) по бокам появляются стрелки. */
      function refresh(t) {
        if (drag.active) return;
        const holdHit = t && find(holds, t);
        const labelled = t && !holdHit && find(CONFIG.labels || [], t);
        const dragEl = t && dragSel ? t.closest(dragSel) : null;
        const text = holdHit ? holdHit[1] : labelled ? labelled[1] : dragEl ? "Тянуть" : "";
        if (performance.now() >= hold.lockUntil && text) label.textContent = text;
        if (!holdHit) hold.pressing = false;
        hold.el = holdHit ? t.closest(holdHit[0]) : null;
        if (holdHit) hold.ms = holdHit[2] || 1200;
        el.classList.toggle("is-hold", !!holdHit);
        el.classList.toggle("is-label", !!text);
        el.classList.toggle("is-view", !!labelled && labelled[2] === "view");
        el.classList.toggle("is-drag", !!dragEl);
        el.classList.toggle("is-text", !!t?.closest(textField));
        el.classList.toggle("is-hover", !text && !!t?.closest(interactive));
      }
      document.addEventListener("pointerover", (e) => {
        if (e.pointerType && e.pointerType !== "mouse") return;
        refresh(e.target instanceof Element ? e.target : null);
      });

      /* Удержание: кольцо заполняется, пока кнопка мыши нажата.
         Когда кольцо полное, элемент получает событие "violet:hold". */
      addEventListener("pointerdown", (e) => {
        if (e.pointerType === "mouse" && e.button === 0 && hold.el) hold.pressing = true;
      });
      addEventListener("mousedown", (e) => { if (hold.el && e.button === 0) e.preventDefault(); }); // без выделения текста
      const letGo = () => { hold.pressing = false; };
      addEventListener("pointerup", letGo);
      addEventListener("pointercancel", letGo);

      function holdFrame(dt, now) {
        if (now < hold.lockUntil) return;
        const before = hold.p;
        hold.p = hold.pressing ? Math.min(1, hold.p + dt / hold.ms) : Math.max(0, hold.p - dt / 350);
        if (hold.p !== before) el.style.setProperty("--p", hold.p.toFixed(3));
        if (hold.p < 1 || !hold.pressing) return;
        hold.pressing = false;
        hold.lockUntil = now + 800;
        el.classList.add("is-done");
        label.textContent = "✦";
        hold.el?.dispatchEvent(new CustomEvent("violet:hold", { bubbles: true }));
        api.play?.("chime");
        setTimeout(() => {
          el.classList.remove("is-done");
          hold.p = 0;
          el.style.setProperty("--p", "0");
          refresh(document.elementFromPoint(p.mx, p.my));
        }, 800);
      }

      /* Перетаскивание ленты мышью: с инерцией и доводкой до карточки */
      if (dragSel) {
        document.addEventListener("pointerdown", (e) => {
          const box = e.target.closest?.(dragSel);
          if (!box || e.pointerType !== "mouse" || e.button !== 0) return;
          drag.el = box;
          drag.x = e.clientX;
          drag.start = box.scrollLeft;
          drag.v = 0;
          drag.t = e.timeStamp;
        });
        addEventListener("pointermove", (e) => {
          const box = drag.el;
          if (!box) return;
          const dx = e.clientX - drag.x;
          if (!drag.active) {
            if (Math.abs(dx) < 6) return;
            drag.active = true;
            drag.snap = box.style.scrollSnapType;
            box.style.scrollSnapType = "none";
            box.setPointerCapture?.(e.pointerId);
            root.classList.add("is-dragging");
            el.classList.add("is-dragging");
            label.textContent = "Тянуть";
          }
          const left = drag.start - dx;
          const dt = Math.max(1, e.timeStamp - drag.t);
          drag.v = drag.v * 0.6 + ((left - box.scrollLeft) / dt) * 0.4; // px/мс, плюс — вперёд
          drag.t = e.timeStamp;
          box.scrollLeft = left;
        });
        const endDrag = () => {
          const box = drag.el;
          drag.el = null;
          if (!box || !drag.active) return;
          drag.active = false;
          drag.suppress = true;
          setTimeout(() => { drag.suppress = false; }, 0);
          root.classList.remove("is-dragging");
          el.classList.remove("is-dragging");
          // Куда лента доехала бы по инерции — к ближайшей карточке
          const projected = box.scrollLeft + drag.v * 260;
          const max = box.scrollWidth - box.clientWidth;
          const r = box.getBoundingClientRect();
          const stops = [...box.children].filter((c) => !c.hidden).map((c) => clamp(box.scrollLeft + c.getBoundingClientRect().left - r.left, 0, max));
          const goal = stops.reduce((a, b) => (Math.abs(b - projected) < Math.abs(a - projected) ? b : a), 0);
          let done = false;
          const restore = () => { if (done) return; done = true; box.style.scrollSnapType = drag.snap; };
          box.addEventListener("scrollend", restore, { once: true });
          setTimeout(restore, 900);
          box.scrollTo({ left: goal, behavior: "smooth" });
          refresh(document.elementFromPoint(p.mx, p.my));
        };
        addEventListener("pointerup", endDrag);
        addEventListener("pointercancel", endDrag);
        // После перетаскивания карточка не должна сработать как нажатие
        document.addEventListener("click", (e) => {
          if (!drag.suppress) return;
          e.preventDefault();
          e.stopImmediatePropagation();
          drag.suppress = false;
        }, true);
      }

      return (dt, now) => {
        const k = ease(dt, 85);
        p.rx += (p.mx - p.rx) * k;
        p.ry += (p.my - p.ry) * k;
        ring.style.transform = `translate3d(${p.rx.toFixed(1)}px, ${p.ry.toFixed(1)}px, 0)`;
        dot.style.transform = `translate3d(${p.mx}px, ${p.my}px, 0)`;
        holdFrame(dt, now);
      };
    }
    const cursor = createCursor();

    /* Зерно плёнки поверх всей страницы. Шум рисуется один раз в небольшую
       плитку; слой с ней чуть больше экрана и несколько раз в секунду
       прыгает на случайное место — крупинки «кипят», как на плёнке.
       Наложение обычное, без режимов смешивания: с ними видеокарта при
       каждой прокрутке пересчитывает весь экран, и на встроенной графике
       прокрутка начинает дёргаться. Светлые крупинки сильнее тёмных:
       на тёмном фоне видны только светлые, а на белом тексте — только
       тёмные, и слабые тёмные не рябят в буквах.
       На сенсорных экранах слой не больше экрана и стоит. */
    function createGrain(opts) {
      const o = { strength: 1, size: 128, fps: 12, ...(typeof opts === "object" ? opts : {}) };
      const size = Math.max(32, Math.round(o.size));
      const tile = document.createElement("canvas");
      tile.width = tile.height = size;
      const ctx = tile.getContext("2d");
      if (!ctx) return;
      const img = ctx.createImageData(size, size);
      const d = img.data;
      const light = clamp(40 * o.strength, 0, 255);
      const dark = clamp(12 * o.strength, 0, 255);
      for (let i = 0; i < d.length; i += 4) {
        // Сумма трёх случайных чисел — почти нормальный шум: много слабых
        // крупинок и мало сильных
        const n = (Math.random() + Math.random() + Math.random()) / 1.5 - 1;
        d[i] = d[i + 1] = d[i + 2] = n > 0 ? 255 : 0;
        d[i + 3] = Math.abs(n) * (n > 0 ? light : dark);
      }
      ctx.putImageData(img, 0, 0);
      const el = document.createElement("div");
      el.className = "grain";
      el.setAttribute("aria-hidden", "true");
      el.style.setProperty("--grain", size + "px");
      el.style.backgroundImage = `url(${tile.toDataURL()})`;
      document.body.append(el);
      if (!fine || !el.animate) { el.classList.add("is-still"); return; }
      const frames = [];
      for (let i = 0; i < 10; i++) {
        const x = -Math.round(Math.random() * size), y = -Math.round(Math.random() * size);
        frames.push({ transform: `translate3d(${x}px, ${y}px, 0)`, easing: "steps(1, end)" });
      }
      frames.push({ transform: frames[0].transform });
      el.animate(frames, { duration: Math.round(10000 / Math.max(1, o.fps)), iterations: Infinity });
    }
    if (CONFIG.grain) createGrain(CONFIG.grain);

    /* Бегущая строка */
    const track = CONFIG.marquee && document.querySelector(CONFIG.marquee);
    let mqX = 0, mqDir = 1, mqWidth = 0;

    function fillMarquee() {
      if (!track || !track.firstElementChild) return;
      mqWidth = track.firstElementChild.offsetWidth;
      if (!mqWidth) return;
      while ((track.children.length - 1) * mqWidth < innerWidth) {
        track.append(track.firstElementChild.cloneNode(true));
      }
    }

    /* Общий цикл анимации */
    let last = performance.now(), lastY = scrollY, velocity = 0;
    let loaderTick = null; // кадр прелоадера, пока он на экране

    function frame(now) {
      const dt = clamp(now - last, 1, 64);
      last = now;

      if (scroll.active) {
        if (Math.abs(scrollY - scroll.current) > 3) {
          // Прокрутили чем-то другим: клавиатурой, ползунком
          scroll.active = false;
          scroll.current = scroll.target = scrollY;
        } else {
          scroll.target = clamp(scroll.target, 0, maxScroll());
          scroll.current += (scroll.target - scroll.current) * ease(dt, 105);
          if (Math.abs(scroll.target - scroll.current) < 0.4) {
            scroll.current = scroll.target;
            scroll.active = false;
          }
          scrollTo(0, scroll.current);
        }
      }

      const v = (scrollY - lastY) * 16.67 / dt;
      lastY = scrollY;
      for (const task of perFrame) task(lastY);
      velocity += (v - velocity) * ease(dt, 90);
      if (Math.abs(velocity) < 0.01) velocity = 0;
      api.velocity = velocity;

      parallax(false);

      for (const m of magnets) {
        if (Math.abs(m.tx - m.x) + Math.abs(m.ty - m.y) < 0.05) continue;
        const k = ease(dt, 120);
        m.x += (m.tx - m.x) * k;
        m.y += (m.ty - m.y) * k;
        m.el.style.translate = `${m.x.toFixed(2)}px ${m.y.toFixed(2)}px`;
      }

      loaderTick?.(now, dt);
      cursor?.(dt, now);

      if (track && mqWidth) {
        if (Math.abs(velocity) > 0.5) mqDir = velocity > 0 ? 1 : -1;
        mqX -= (0.6 + Math.min(Math.abs(velocity), 60) * 0.3) * mqDir * dt / 16.67;
        mqX = ((mqX % mqWidth) - mqWidth) % mqWidth;
        const skew = clamp(-velocity * 0.3, -12, 12);
        track.style.transform = `translate3d(${mqX.toFixed(2)}px, 0, 0) skewX(${skew.toFixed(2)}deg)`;
      }

      requestAnimationFrame(frame);
    }

    /* Прелоадер и входной экран
       Шаг 1: буквы сменяют друг друга, счётчик идёт за настоящей загрузкой.
       Шаг 2, только при первом заходе за сессию: искра и кнопки входа. */
    function runLoader(done) {
      // Пришли со шторкой с другой страницы сайта: вместо прелоадера она и уходит
      const arrival = readArrival();
      if (arrival) { arrive(arrival, done); return; }

      if (CONFIG.loader === false) {
        api.wait = (promise) => promise;
        api.queue.length = 0;
        alignToHash();
        root.classList.remove("is-loading");
        done();
        return;
      }

      const opts = { ...CONFIG.loader };
      const store = (key, value) => {
        try {
          if (value === undefined) return sessionStorage.getItem(key);
          sessionStorage.setItem(key, value);
        } catch {}
        return null;
      };
      const entered = store("violet-entered") === "1";
      const gate = opts.gate !== false && !entered;
      const minDuration = entered ? 500 : Math.max(100, opts.minDuration ?? 2400);
      const maxDuration = Math.max(minDuration, opts.maxDuration ?? 8000);
      const letters = [...(opts.letters ?? "VIOLET")];

      /* Разметка */
      const el = document.createElement("div");
      el.className = "loader";
      el.setAttribute("aria-hidden", "true");
      el.innerHTML = `
        <div class="loader-center">
          <div class="loader-mark" aria-hidden="true">
            <div class="loader-letters-mask"><div class="loader-letters"></div></div>
            <div class="loader-spark">${sparkSVG("loader-spark")}</div>
          </div>
          <p class="loader-title" id="loader-title"></p>
          <p class="loader-note" id="loader-note"></p>
          <div class="loader-actions">
            <button type="button" class="loader-enter">Войти<span aria-hidden="true">→</span></button>
          </div>
        </div>
        <button type="button" class="loader-silent">Войти без звука</button>
        <span class="loader-count" aria-hidden="true">000</span>
        <span class="loader-bar" aria-hidden="true"></span>`;

      const $ = (s) => el.querySelector(s);
      const strip = $(".loader-letters");
      const spark = $(".loader-spark");
      const enterButton = $(".loader-enter");
      const count = $(".loader-count");
      const bar = $(".loader-bar");
      $(".loader-title").textContent = opts.title ?? "Violet Studio";
      if (opts.note) $(".loader-note").textContent = opts.note;
      else $(".loader-note").remove();
      for (const char of letters.concat(letters.slice(0, 1))) {
        const span = document.createElement("span");
        span.textContent = char;
        strip.append(span);
      }
      document.body.prepend(el);

      // Лента букв: каждая стоит 60% своего времени, потом уезжает вверх.
      // В конце ленты повтор первой буквы, поэтому круг бесшовный.
      let lettersAnim = null;
      if (letters.length > 1 && strip.animate) {
        const n = letters.length;
        const at = (i) => `translateY(${(-i * 100) / (n + 1)}%)`;
        const frames = [];
        for (let i = 0; i < n; i++) {
          frames.push({ offset: i / n, transform: at(i) });
          frames.push({ offset: (i + 0.6) / n, transform: at(i), easing: "cubic-bezier(.77,0,.18,1)" });
        }
        frames.push({ offset: 1, transform: at(n) });
        lettersAnim = strip.animate(frames, { duration: n * 400, iterations: Infinity });
      }

      /* Настоящая загрузка: у каждой задачи свой вес в счётчике */
      let total = 0, loaded = 0;
      function waitFor(promise, weight) {
        const w = Number(weight) > 0 ? Number(weight) : 1;
        total += w;
        Promise.resolve(promise).catch(() => {}).then(() => { loaded += w; });
        return promise;
      }
      void el.offsetWidth; // раскладка запускает загрузку шрифтов, после неё их можно ждать
      if (document.fonts) waitFor(document.fonts.ready, 2);
      // Текст прелоадера появляется уже своим шрифтом, но не позже чем через 0,7 с
      Promise.race([document.fonts?.ready, new Promise((resolve) => setTimeout(resolve, 700))])
        .then(() => el.classList.add("is-ready"));
      if (document.readyState !== "complete") {
        waitFor(new Promise((resolve) => addEventListener("load", resolve, { once: true })), 3);
      }
      for (const img of document.images) {
        if (img.complete || img.loading === "lazy") continue;
        waitFor(new Promise((resolve) => {
          img.addEventListener("load", resolve, { once: true });
          img.addEventListener("error", resolve, { once: true });
        }), 1);
      }
      api.queue.splice(0).forEach(([promise, weight]) => waitFor(promise, weight));
      api.wait = waitFor;

      let phase = "loading", shown = 0, number = 0, release = null, unmagnet = null;
      const sp = { x: 0, y: 0, tx: 0, ty: 0 };
      const start = performance.now();
      // Страховка: если кадры не идут (фоновая вкладка), всё равно идём дальше
      const watchdog = setTimeout(complete, maxDuration + 1500);

      loaderTick = (now, dt) => {
        if (phase === "loading") {
          // Счётчик не обгоняет ни загрузку, ни плавную кривую по времени
          const elapsed = now - start;
          const t = clamp(elapsed / minDuration, 0, 1);
          const real = elapsed >= maxDuration || !total ? 1 : loaded / total;
          const target = Math.min(real, 1 - (1 - t) * (1 - t));
          shown += (target - shown) * ease(dt, 90);
          if (target === 1 && shown > 0.995) shown = 1;
          const next = Math.floor(shown * 100);
          if (next !== number) count.textContent = String((number = next)).padStart(3, "0");
          bar.style.scale = `${shown.toFixed(4)} 1`;
          if (shown === 1) complete();
        } else if (phase === "gate" && Math.abs(sp.tx - sp.x) + Math.abs(sp.ty - sp.y) > 0.05) {
          // Искра чуть тянется к курсору
          const k = ease(dt, 220);
          sp.x += (sp.tx - sp.x) * k;
          sp.y += (sp.ty - sp.y) * k;
          spark.style.translate = `${sp.x.toFixed(2)}px ${sp.y.toFixed(2)}px`;
        }
      };

      function complete() {
        if (phase !== "loading") return;
        clearTimeout(watchdog);
        api.wait = (promise) => promise;
        count.textContent = "100";
        bar.style.scale = "1 1";
        if (gate) openGate();
        else leave();
      }

      function openGate() {
        phase = "gate";
        el.classList.add("is-gate");
        el.removeAttribute("aria-hidden");
        el.setAttribute("role", "dialog");
        el.setAttribute("aria-modal", "true");
        el.setAttribute("aria-labelledby", "loader-title");
        if (opts.note) el.setAttribute("aria-describedby", "loader-note");
        // Пока открыт входной экран, остальная страница недоступна
        release = isolate([el]);
        enterButton.focus({ preventScroll: true });
        unmagnet = magnetize(enterButton);
        setTimeout(() => lettersAnim?.cancel(), 700);
      }

      function enter(sound) {
        if (phase !== "gate") return;
        api.sound = sound;
        store("violet-sound", sound ? "on" : "off");
        // Событие идёт прямо из нажатия, поэтому браузер разрешит включить звук
        document.dispatchEvent(new CustomEvent("violet:enter", { detail: { sound } }));
        leave();
      }

      function leave() {
        if (phase === "leaving") return;
        phase = "leaving";
        clearTimeout(watchdog);
        release?.();
        if (el.contains(document.activeElement)) document.activeElement.blur();
        unmagnet?.();
        document.removeEventListener("keydown", onKey);
        alignToHash(); // шторка ещё закрыта, прыжка не видно
        el.classList.add("is-leaving");
        root.classList.remove("is-loading");
        store("violet-entered", "1");
        setTimeout(done, 450);
        setTimeout(() => { el.remove(); loaderTick = null; }, 1500);
      }

      const onKey = (e) => { if (e.key === "Escape") enter(false); };
      document.addEventListener("keydown", onKey);
      enterButton.addEventListener("click", () => enter(true));
      $(".loader-silent").addEventListener("click", () => enter(false));
      enterButton.addEventListener("pointerenter", () => el.classList.add("is-excited"));
      enterButton.addEventListener("pointerleave", () => el.classList.remove("is-excited"));
      el.addEventListener("pointermove", (e) => {
        if (phase !== "gate" || e.pointerType !== "mouse") return;
        const rect = spark.getBoundingClientRect();
        sp.tx = clamp((e.clientX - (rect.left + rect.width / 2 - sp.x)) * 0.06, -18, 18);
        sp.ty = clamp((e.clientY - (rect.top + rect.height / 2 - sp.y)) * 0.06, -18, 18);
      });
      el.addEventListener("pointerleave", () => { sp.tx = sp.ty = 0; });
    }

    /* Фильтр проектов: кнопка рядом со списком и полноэкранный слой
       с направлениями. Направления карточки — в data-tags через запятую. */
    function createFilter(opts) {
      const list = document.querySelector(opts.list);
      if (!list) return;
      const cards = [...list.children];
      const tagsOf = (card) => (card.dataset.tags || "").split(",").map((s) => s.trim()).filter(Boolean);
      const tags = (opts.tags || [...new Set(cards.flatMap(tagsOf))])
        .filter((tag) => cards.some((card) => tagsOf(card).includes(tag)));
      const allLabel = opts.all || "Все проекты";
      const countEl = opts.count ? document.querySelector(opts.count) : null;
      const countText = countEl?.textContent || "";
      const pad = (n) => String(n).padStart(2, "0");
      const plural = (n) => {
        const a = n % 10, b = n % 100;
        const word = a === 1 && b !== 11 ? "проект" : a >= 2 && a <= 4 && (b < 12 || b > 14) ? "проекта" : "проектов";
        return n + " " + word;
      };
      const matches = (card, tag) => !tag || tagsOf(card).includes(tag);
      const total = (tag) => cards.filter((card) => matches(card, tag)).length;
      let current = null, isOpen = false, release = null, running = [];

      /* Кнопка */
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "filter-toggle";
      toggle.setAttribute("aria-haspopup", "dialog");
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-controls", "works-filter");
      toggle.innerHTML = '<span class="filter-toggle-icon" aria-hidden="true"><i></i><i></i><i></i></span>' +
        '<span class="filter-toggle-text" aria-hidden="true"></span><span class="filter-toggle-num" aria-hidden="true"></span>';
      const place = opts.place ? document.querySelector(opts.place) : null;
      (place || list).before(toggle);

      // Для экранных читалок: сколько проектов осталось
      const status = document.createElement("p");
      status.className = "v-sr";
      status.setAttribute("aria-live", "polite");
      list.after(status);

      /* Слой с направлениями */
      const panel = document.createElement("div");
      panel.className = "filter";
      panel.id = "works-filter";
      panel.setAttribute("role", "dialog");
      panel.setAttribute("aria-modal", "true");
      panel.setAttribute("aria-labelledby", "filter-title");
      panel.innerHTML = `<div class="filter-inner">
        <div class="filter-head"><p class="filter-title" id="filter-title"></p>
          <button type="button" class="filter-close">Закрыть<span class="filter-close-icon" aria-hidden="true"></span></button></div>
        <ul class="filter-list"></ul>
        <p class="filter-hint"></p></div>`;
      panel.querySelector(".filter-title").textContent = opts.title || "Направления";
      const hint = panel.querySelector(".filter-hint");
      if (opts.note) hint.textContent = opts.note;
      else hint.remove();
      const options = ["", ...tags].map((tag, row) => {
        const li = document.createElement("li");
        li.style.setProperty("--row", row);
        const button = document.createElement("button");
        button.type = "button";
        button.className = "filter-option";
        button.dataset.tag = tag;
        const n = total(tag);
        button.setAttribute("aria-label", `${tag || allLabel}: ${plural(n)}`);
        const label = document.createElement("span");
        label.className = "filter-label";
        label.setAttribute("aria-hidden", "true");
        label.append(chars(tag || allLabel, true));
        const num = document.createElement("span");
        num.className = "filter-num";
        num.setAttribute("aria-hidden", "true");
        // Цифры рисует CSS (::after из data-n): тогда видимый текст кнопки
        // совпадает с её названием, и голосовое управление её находит
        num.dataset.n = pad(n);
        button.append(label, num);
        li.append(button);
        panel.querySelector(".filter-list").append(li);
        return button;
      });
      document.body.append(panel);

      function open() {
        if (isOpen || root.classList.contains("is-loading")) return;
        isOpen = true;
        root.style.setProperty("--scrollbar", innerWidth - root.clientWidth + "px");
        root.classList.add("filter-open");
        panel.scrollTop = 0;
        panel.classList.add("is-open");
        toggle.setAttribute("aria-expanded", "true");
        release = isolate([panel]);
        (options.find((b) => b.dataset.tag === current) || options[0]).focus({ preventScroll: true });
        api.play?.("whoosh");
      }

      function close(focusToggle = true) {
        if (!isOpen) return;
        isOpen = false;
        root.classList.remove("filter-open");
        panel.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
        release?.();
        release = null;
        if (focusToggle) toggle.focus({ preventScroll: true });
        api.play?.("whoosh-out");
      }

      function apply(tag) {
        if (tag === current) return;
        const first = current === null;
        current = tag;
        const n = total(tag);
        options.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tag === tag)));
        toggle.querySelector(".filter-toggle-text").textContent = tag || allLabel;
        toggle.querySelector(".filter-toggle-num").dataset.n = pad(n);
        toggle.setAttribute("aria-label", `Фильтр проектов: ${tag || allLabel}, ${plural(n)}`);
        toggle.classList.toggle("is-filtered", !!tag);
        if (countEl) countEl.textContent = countText.replace(/\d+\s*$/, pad(n));
        if (first) return;
        status.textContent = `Показано: ${plural(n)}` + (tag ? `, ${tag.toLowerCase()}` : "");
        swap((card) => matches(card, tag));
      }

      /* Смена карточек: лишние гаснут, оставшиеся переезжают на новые
         места (FLIP), появившиеся поднимаются по очереди */
      function swap(show) {
        running.forEach((a) => a.cancel());
        running = [];
        const animate = root.classList.contains("motion") && !!list.animate;
        const outs = cards.filter((c) => !c.hidden && !show(c));
        const ins = cards.filter((c) => c.hidden && show(c));
        const stays = cards.filter((c) => !c.hidden && show(c));

        const rearrange = () => {
          running.forEach((a) => a.cancel());
          running = [];
          const before = new Map(stays.map((c) => [c, c.getBoundingClientRect()]));
          outs.forEach((c) => { c.hidden = true; });
          ins.forEach((c) => { c.hidden = false; });
          list.scrollTo({ left: 0, behavior: "instant" });
          list.dispatchEvent(new CustomEvent("violet:filter", { bubbles: true }));
          if (!animate) return;
          stays.forEach((c) => {
            const a = before.get(c), b = c.getBoundingClientRect();
            const dx = a.left - b.left, dy = a.top - b.top;
            if (Math.abs(dx) + Math.abs(dy) < 1) return;
            running.push(c.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }],
              { duration: 750, easing: "cubic-bezier(.65,0,.2,1)" }));
          });
          ins.forEach((c, i) => running.push(c.animate(
            [{ opacity: 0, transform: "translateY(48px) scale(.96)" }, { opacity: 1, transform: "none" }],
            { duration: 800, delay: 150 + i * 90, easing: "cubic-bezier(.2,.7,.2,1)", fill: "backwards" })));
        };

        if (!animate || !outs.length) { rearrange(); return; }
        running = outs.map((c) => c.animate([{ opacity: 1 }, { opacity: 0, transform: "scale(.94)" }],
          { duration: 300, easing: "cubic-bezier(.5,0,.75,0)", fill: "forwards" }));
        const mine = running;
        Promise.all(mine.map((a) => a.finished)).then(() => {
          if (running === mine) rearrange();
        }, () => {});
      }

      toggle.addEventListener("click", () => (isOpen ? close() : open()));
      panel.querySelector(".filter-close").addEventListener("click", () => close());
      panel.addEventListener("click", (e) => {
        const option = e.target.closest?.(".filter-option");
        if (!option) return;
        apply(option.dataset.tag);
        close();
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && isOpen) close();
      });
      addEventListener("pageshow", (e) => { if (e.persisted && isOpen) close(false); });
      apply("");
    }

    /* Переходы между страницами
       Уход: шторка поднимается снизу, в ней искра и название страницы,
       куда идём; потом обычный переход по ссылке. Приход: новая страница
       открывается под той же шторкой, и когда загрузится, шторка уходит вверх.
       Сайт открывается и с диска (file://), поэтому страницы не подменяются
       скриптом, а шторка накрывает обычный переход. */
    const TRANSITION_KEY = "violet-transition";
    const pageKey = (url) => url.pathname + url.search;

    function curtain(title) {
      const el = document.createElement("div");
      el.className = "curtain";
      el.setAttribute("aria-hidden", "true");
      // Середина внутри панели и едет ей навстречу: на экране она стоит,
      // а скруглённый край панели её открывает и закрывает
      el.innerHTML = `<div class="curtain-panel"><div class="curtain-center">
        <div class="curtain-spark">${sparkSVG("curtain-spark")}</div>
        <p class="curtain-title"></p></div></div>`;
      el.querySelector(".curtain-title").append(chars(title));
      document.body.append(el);
      return el;
    }

    // Название страницы, куда ведёт ссылка: из пунктов меню, иначе «Violet»
    function titleFor(url) {
      const items = (CONFIG.menu?.items || []).map(([label, href]) => [label, new URL(href, location.href)]);
      const same = items.filter(([, u]) => u.pathname === url.pathname);
      return (same.find(([, u]) => u.hash === url.hash) || same.find(([, u]) => !u.hash) || [CONFIG.transition?.title || "Violet"])[0];
    }

    function readArrival() {
      if (CONFIG.transition === false) return null;
      let info = null;
      try {
        info = JSON.parse(sessionStorage.getItem(TRANSITION_KEY) || "null");
        sessionStorage.removeItem(TRANSITION_KEY);
      } catch {}
      if (!info || info.to !== pageKey(location) || Date.now() - info.t > 10000) return null;
      return info;
    }

    function arrive(info, done) {
      const el = curtain(info.title);
      el.classList.add("is-covered");
      // Ждём то же, что и прелоадер: шрифты, загрузку страницы и задачи из VioletMotion.wait
      const waits = [document.fonts?.ready];
      if (document.readyState !== "complete") waits.push(new Promise((r) => addEventListener("load", r, { once: true })));
      api.queue.splice(0).forEach(([promise]) => waits.push(promise));
      api.wait = (promise) => { waits.push(promise); return promise; };
      // Список собираем через такт: скрипты страницы (например, 3D-сцена)
      // запускаются сразу после движка и тоже успевают попросить подождать
      const ready = new Promise((r) => setTimeout(r, 0))
        .then(() => Promise.all(waits.map((p) => Promise.resolve(p).catch(() => {}))));
      const atLeast = new Promise((r) => setTimeout(r, 300));
      const atMost = new Promise((r) => setTimeout(r, 6000));
      Promise.race([Promise.all([ready, atLeast]), atMost]).then(() => {
        api.wait = (promise) => promise;
        alignToHash(); // шторка ещё закрывает страницу
        root.classList.remove("is-loading");
        uncover(el);
        setTimeout(done, 380);
      });
    }

    function uncover(el) {
      el.classList.remove("is-in", "is-covered");
      el.classList.add("is-leaving");
      setTimeout(() => el.remove(), 1400);
    }

    function setupTransitions() {
      if (CONFIG.transition === false) return;
      let busy = false;
      document.addEventListener("click", (e) => {
        const link = e.target.closest?.("a[href]");
        if (!link) return;
        if (busy) { e.preventDefault(); return; }
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        if ((link.target && link.target !== "_self") || link.hasAttribute("download")) return;
        const url = new URL(link.href, location.href);
        if (!/^(https?|file):$/.test(url.protocol) || url.origin !== location.origin) return;
        if (pageKey(url) === pageKey(location)) return; // разделы этой же страницы — плавная прокрутка
        if (root.classList.contains("is-loading")) return;
        e.preventDefault();
        busy = true;
        const title = titleFor(url);
        try { sessionStorage.setItem(TRANSITION_KEY, JSON.stringify({ to: pageKey(url), title, t: Date.now() })); } catch {}
        const el = curtain(title);
        void el.offsetWidth;
        el.classList.add("is-in");
        api.play?.("whoosh");
        setTimeout(() => { location.href = url.href; }, 950);
      });
      // Вернулись кнопкой «Назад» на страницу, которую закрыла шторка
      addEventListener("pageshow", (e) => {
        if (!e.persisted) return;
        busy = false;
        document.querySelectorAll(".curtain").forEach(uncover);
      });
    }

    /* Искра ✳ из восьми лучей; id — приставка для градиентов */
    function sparkSVG(id) {
      const rays = Array.from({ length: 8 }, (_, k) =>
        `<path class="spark-ray" pathLength="1" style="--k:${k}" transform="rotate(${k * 45})" d="M0 -13V${k % 2 ? -34 : -46}"/>`).join("");
      return `
        <svg viewBox="-50 -50 100 100" focusable="false">
          <defs>
            <linearGradient id="${id}-ray" gradientUnits="userSpaceOnUse" x1="0" y1="-13" x2="0" y2="-46">
              <stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#c58cff"/>
            </linearGradient>
            <radialGradient id="${id}-core">
              <stop offset=".35" stop-color="#fff"/><stop offset="1" stop-color="#d9b8ff"/>
            </radialGradient>
          </defs>
          <g fill="none" stroke="url(#${id}-ray)" stroke-width="7" stroke-linecap="round">${rays}</g>
          <circle class="spark-core" r="6.5" fill="url(#${id}-core)"/>
        </svg>`;
    }

    /* Всё на странице, кроме keep и их предков, становится недоступным
       (inert). Возвращает функцию, которая всё возвращает как было. */
    function isolate(keep) {
      const path = new Set();
      for (const el of keep) {
        for (let node = el; node && node !== document.body; node = node.parentElement) path.add(node);
      }
      const marked = [];
      const walk = (parent) => {
        for (const child of parent.children) {
          if (keep.includes(child)) continue;
          if (path.has(child)) { walk(child); continue; }
          if (!(child instanceof HTMLElement) || child.tagName === "SCRIPT" || child.inert) continue;
          child.inert = true;
          marked.push(child);
        }
      };
      walk(document.body);
      return () => marked.forEach((node) => { node.inert = false; });
    }
    api.isolate = isolate; // для окон других скриптов (галерея «Мир»)

    /* Текст по буквам для прокрутки: слово не переносится по частям,
       при copy у каждой буквы есть копия снизу (её рисует CSS) */
    function chars(text, copy) {
      const frag = document.createDocumentFragment();
      let i = 0;
      text.split(" ").forEach((word, index) => {
        if (index) frag.append(" ");
        const box = document.createElement("span");
        box.className = "ch-word";
        for (const char of word) {
          const outer = document.createElement("span");
          const inner = document.createElement("span");
          outer.className = "ch";
          inner.className = "ch-i";
          inner.textContent = char;
          if (copy) inner.dataset.ch = char;
          inner.style.setProperty("--i", i++);
          outer.append(inner);
          box.append(outer);
        }
        frag.append(box);
      });
      return frag;
    }

    /* Меню
       Кнопка встаёт в конец шапки, а когда шапка уезжает вверх,
       остаётся в углу экрана. Панель раскрывается кругом от кнопки.
       Здесь нельзя трогать остальной движок: при «уменьшении движения»
       меню создаётся, а движок дальше не запускается. */
    function createMenu(opts) {
      const place = document.querySelector(opts.place || ".navigation");
      const items = opts.items || [];
      if (!place || !items.length) return;
      const page = (href) => href.split(/[?#]/)[0];

      /* Кнопка */
      const slot = document.createElement("span");
      slot.className = "menu-slot";
      slot.innerHTML = `
        <button class="menu-toggle" type="button" aria-label="Меню" aria-expanded="false" aria-controls="site-menu">
          <span class="menu-toggle-text" aria-hidden="true">
            <span class="menu-word" data-word="open"></span>
            <span class="menu-word" data-word="close"></span>
          </span>
          <span class="menu-toggle-icon" aria-hidden="true"><i></i><i></i></span>
        </button>`;
      const toggle = slot.querySelector(".menu-toggle");
      toggle.querySelector('[data-word="open"]').append(chars("Меню"));
      toggle.querySelector('[data-word="close"]').append(chars("Закрыть"));
      place.append(slot);
      place.classList.add("has-menu");

      /* Панель */
      const menu = document.createElement("div");
      menu.className = "menu";
      menu.id = "site-menu";
      menu.setAttribute("role", "region");
      menu.setAttribute("aria-label", "Меню");
      menu.innerHTML = `
        <div class="menu-deco" aria-hidden="true">
          <div class="menu-glow"></div>
          <div class="menu-spark">${sparkSVG("menu-spark")}</div>
        </div>
        <div class="menu-inner">
          <nav class="menu-nav" aria-label="Разделы сайта"><ol class="menu-list"></ol></nav>
          <div class="menu-aside"></div>
          <div class="menu-foot"><span class="menu-note"></span><span class="menu-hint">Esc — закрыть</span></div>
        </div>`;
      const list = menu.querySelector(".menu-list");
      items.forEach(([label, href], row) => {
        const item = document.createElement("li");
        item.className = "menu-item";
        item.style.setProperty("--row", row);
        const link = document.createElement("a");
        link.className = "menu-link";
        link.href = href;
        link.setAttribute("aria-label", label);
        if (link.href === page(location.href)) link.setAttribute("aria-current", "page");
        const num = document.createElement("span");
        num.className = "menu-num";
        num.setAttribute("aria-hidden", "true");
        num.dataset.n = String(row + 1).padStart(2, "0"); // цифры рисует CSS, как в фильтре
        const text = document.createElement("span");
        text.className = "menu-label";
        text.setAttribute("aria-hidden", "true");
        text.append(chars(label, true));
        link.append(num, text);
        item.append(link);
        list.append(item);
      });
      if (opts.email) {
        const aside = menu.querySelector(".menu-aside");
        aside.innerHTML = '<span class="menu-caption">Почта</span><a class="menu-mail"></a>';
        const mail = aside.querySelector(".menu-mail");
        mail.href = "mailto:" + opts.email;
        mail.textContent = opts.email;
      }
      menu.querySelector(".menu-note").textContent = opts.note || "";
      document.body.append(menu);

      /* Кнопка на виду: как только она доезжает до верха экрана,
         то закрепляется там. Место в шапке за ней сохраняется. */
      let floatAt = Infinity, floating = false;
      function float(y = scrollY) {
        const next = y > floatAt;
        if (next !== floating) toggle.classList.toggle("is-floating", (floating = next));
      }
      function measure() {
        slot.style.width = toggle.offsetWidth + "px";
        slot.style.height = toggle.offsetHeight + "px";
        // По цепочке offsetTop: так не мешают сдвиги от анимаций проявления
        let top = 0, left = 0;
        for (let node = slot; node; node = node.offsetParent) {
          top += node.offsetTop;
          left += node.offsetLeft;
        }
        const stick = Math.min(top, 20);
        const width = root.clientWidth - parseFloat(getComputedStyle(root).paddingRight);
        floatAt = top - stick;
        toggle.style.setProperty("--menu-top", stick + "px");
        toggle.style.setProperty("--menu-right", width - left - slot.offsetWidth + "px");
        float();
      }
      measure();
      // Без анимации цикла кадров нет — тогда следим за прокруткой сами
      if (looping) perFrame.push(float);
      else addEventListener("scroll", () => float(), { passive: true });
      addEventListener("resize", measure);
      document.fonts?.ready.then(measure);

      /* Открытие и закрытие */
      let isOpen = false, release = null;
      const origin = () => {
        const r = toggle.getBoundingClientRect();
        menu.style.setProperty("--mx", r.left + r.width / 2 + "px");
        menu.style.setProperty("--my", r.top + r.height / 2 + "px");
      };
      // Свечение переезжает к пункту под курсором или в фокусе
      const glowAt = (el) => {
        const m = menu.getBoundingClientRect();
        const r = el.getBoundingClientRect();
        menu.style.setProperty("--gx", r.left - m.left + Math.min(r.width, 560) * 0.4 + "px");
        menu.style.setProperty("--gy", r.top - m.top + menu.scrollTop + r.height / 2 + "px");
      };

      function open() {
        if (isOpen || root.classList.contains("is-loading")) return;
        isOpen = true;
        // Полоса прокрутки исчезнет: компенсируем её, чтобы страница не сдвинулась
        root.style.setProperty("--scrollbar", innerWidth - root.clientWidth + "px");
        root.classList.add("menu-open");
        origin();
        menu.scrollTop = 0;
        glowAt(list.querySelector("[aria-current]") || list);
        menu.classList.add("is-open");
        toggle.setAttribute("aria-expanded", "true");
        // Название кнопки — то же слово, что на ней видно
        toggle.setAttribute("aria-label", "Закрыть меню");
        release = isolate([toggle, menu]);
        document.dispatchEvent(new CustomEvent("violet:menu", { detail: { open: true } }));
      }

      function close() {
        if (!isOpen) return;
        isOpen = false;
        root.classList.remove("menu-open");
        origin();
        menu.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
        toggle.setAttribute("aria-label", "Меню");
        release?.();
        release = null;
        document.dispatchEvent(new CustomEvent("violet:menu", { detail: { open: false } }));
      }

      toggle.addEventListener("click", () => (isOpen ? close() : open()));
      document.addEventListener("keydown", (e) => {
        if (e.key !== "Escape" || !isOpen) return;
        close();
        toggle.focus({ preventScroll: true });
      });
      menu.addEventListener("click", (e) => {
        const link = e.target.closest?.("a[href]");
        if (!link) return;
        // Пункт «вы здесь» просто закрывает меню
        if (link.getAttribute("aria-current") === "page") e.preventDefault();
        // Раздел этой же страницы: меню закрывается, движок плавно везёт к разделу
        else if (!link.hash || page(link.href) !== page(location.href)) return;
        close();
        toggle.focus({ preventScroll: true });
      });
      for (const link of list.querySelectorAll(".menu-link")) {
        link.addEventListener("pointerenter", () => glowAt(link));
        link.addEventListener("focus", () => glowAt(link));
      }
      // Вернулись кнопкой «Назад» на страницу, где меню осталось открытым
      addEventListener("pageshow", (e) => {
        if (!e.persisted || !isOpen) return;
        root.classList.add("menu-instant");
        close();
        requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("menu-instant")));
      });
    }

    /* Запуск */
    fillMarquee();
    parallax(true);
    addEventListener("resize", () => { fillMarquee(); parallax(true); });
    // После загрузки шрифтов меняется ширина текста: пересчитываем бегущую строку
    document.fonts?.ready.then(() => { fillMarquee(); parallax(true); });
    requestAnimationFrame(frame);
    setupTransitions();

    runLoader(() => {
      intro.forEach((el) => el.classList.add("is-in"));
      const reveal = (entries, observer) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("is-in");
          observer.unobserve(entry.target);
        }
      };
      const io = new IntersectionObserver(reveal, { rootMargin: "0px 0px -10% 0px" });
      // Блоки у самого низа страницы никогда не поднимутся выше нижних 10%
      // экрана, поэтому для них отступа нет.
      const ioEdge = new IntersectionObserver(reveal);
      const edge = root.scrollHeight - innerHeight * 0.15;
      observed.forEach((el) => {
        const bottom = el.getBoundingClientRect().bottom + scrollY;
        (bottom > edge ? ioEdge : io).observe(el);
      });
    });

    window.__violetMotion = true;
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();


/* ---------- 4. Звук ----------
   Всё синтезируется через Web Audio: тихий фон-дыхание и короткие звуки
   интерфейса. Браузер разрешает звук только после нажатия, поэтому
   выбранный звук включается с первым касанием или клавишей. */
(function () {
  function start() {
    const CONFIG = window.VIOLET_MOTION || {};
    const api = window.VioletMotion;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (CONFIG.sound === false || !AC || document.querySelector(".sound-toggle")) return;
    const root = document.documentElement;
    let ctx = null, master, ambient = null, noise, armed = false, lastTick = 0;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "sound-toggle";
    btn.innerHTML = '<span class="sound-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="sound-label">Звук</span>';
    document.body.append(btn);
    const show = () => {
      btn.setAttribute("aria-pressed", String(!!api.sound));
      btn.classList.toggle("is-on", !!api.sound);
      btn.title = api.sound ? "Выключить звук" : "Включить звук";
    };
    show();

    function setup() {
      if (ctx) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0;
      const comp = ctx.createDynamicsCompressor();
      master.connect(comp).connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }

    // Фон: мягкий аккорд за фильтром, который медленно «дышит»
    function startAmbient() {
      if (ambient) return;
      const out = ctx.createGain();
      out.gain.value = 0.05;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 520;
      filter.Q.value = 0.7;
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = 0.06;
      depth.gain.value = 260;
      lfo.connect(depth).connect(filter.frequency);
      const oscs = [[110, 0, "triangle"], [164.8, 4, "sine"], [220, -5, "triangle"], [329.6, 7, "sine"]].map(([f, det, type]) => {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = f;
        o.detune.value = det;
        o.connect(filter);
        o.start();
        return o;
      });
      lfo.start();
      filter.connect(out).connect(master);
      ambient = { out, oscs, lfo };
    }

    function fade(to, time) {
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      master.gain.linearRampToValueAtTime(to, now + time);
    }

    function on(fromGesture) {
      setup();
      if (ctx.state === "suspended") ctx.resume();
      startAmbient();
      fade(1, 2.5);
      if (fromGesture) play("chime");
    }
    function off() {
      if (ctx) fade(0, 0.6);
    }

    function setSound(value) {
      api.sound = value;
      try { sessionStorage.setItem("violet-sound", value ? "on" : "off"); } catch (e) {}
      show();
      value ? on(true) : off();
      document.dispatchEvent(new CustomEvent("violet:sound", { detail: { on: value } }));
    }

    function play(name) {
      if (!api.sound || !ctx || ctx.state !== "running") return;
      const t = ctx.currentTime;
      const g = ctx.createGain();
      g.connect(master);
      if (name === "tick") {
        const o = ctx.createOscillator();
        o.type = "sine";
        o.frequency.setValueAtTime(2100, t);
        o.frequency.exponentialRampToValueAtTime(1300, t + 0.05);
        g.gain.setValueAtTime(0.025, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
        o.connect(g);
        o.start(t);
        o.stop(t + 0.08);
      } else if (name === "whoosh" || name === "whoosh-out") {
        const src = ctx.createBufferSource();
        src.buffer = noise;
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.Q.value = 1.4;
        const [a, b] = name === "whoosh" ? [300, 2400] : [2000, 260];
        bp.frequency.setValueAtTime(a, t);
        bp.frequency.exponentialRampToValueAtTime(b, t + 0.6);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.12, t + 0.18);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
        src.connect(bp).connect(g);
        src.start(t);
        src.stop(t + 0.75);
      } else if (name === "chime") {
        [880, 1318.5, 1760].forEach((f, i) => {
          const o = ctx.createOscillator();
          const og = ctx.createGain();
          o.frequency.value = f;
          og.gain.setValueAtTime(0.0001, t + i * 0.07);
          og.gain.exponentialRampToValueAtTime(0.04 / (i + 1), t + i * 0.07 + 0.02);
          og.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.07 + 1.4);
          o.connect(og).connect(g);
          o.start(t + i * 0.07);
          o.stop(t + i * 0.07 + 1.5);
        });
        g.gain.value = 1;
      }
    }
    api.play = play;

    btn.addEventListener("click", () => setSound(!api.sound));

    // Вход со звуком: событие приходит прямо из нажатия
    document.addEventListener("violet:enter", (e) => { show(); if (e.detail.sound) on(true); });

    // Звук выбран раньше (перезагрузка, другая страница): ждём первого жеста
    if (api.sound) {
      armed = true;
      const wake = () => {
        if (!armed) return;
        armed = false;
        if (api.sound) on(false);
        ["pointerdown", "keydown"].forEach((t) => removeEventListener(t, wake, true));
      };
      ["pointerdown", "keydown"].forEach((t) => addEventListener(t, wake, true));
    }

    document.addEventListener("violet:menu", (e) => play(e.detail.open ? "whoosh" : "whoosh-out"));

    // Тихий щелчок при наведении на ссылки и кнопки (только мышь)
    if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
      document.addEventListener("pointerover", (e) => {
        const el = e.target.closest?.("a[href], button, label");
        if (!el || el.contains(e.relatedTarget)) return;
        const now = performance.now();
        if (now - lastTick < 70) return;
        lastTick = now;
        play("tick");
      });
    }

    // Вкладка скрыта — звук на паузе
    document.addEventListener("visibilitychange", () => {
      if (!ctx || !api.sound) return;
      document.hidden ? ctx.suspend() : ctx.resume();
    });
    // Вернулись кнопкой «Назад»: контекст мог уснуть
    addEventListener("pageshow", (e) => { if (e.persisted && ctx && api.sound) ctx.resume(); });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();