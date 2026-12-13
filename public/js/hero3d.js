/* ================================================================
   VIOLET HERO 3D — объёмная сцена первого экрана главной страницы.

   Та же композиция, что у 2D-сцены страницы: шар, две орбиты и две
   гранёные звёзды, — но в настоящем 3D. Шар стеклянный, внутри него
   свет с тем же градиентом, что у CSS-шара; звёзды заходят за шар
   и преломляются в стекле; вокруг мерцают искры. Курсор наклоняет
   сцену и притягивает шар, как в 2D; если удержать курсор на шаре
   (hold в motion.js), шар вспыхивает.

   Пост-обработка: блик, искры и вспышка светятся (bloom), а при резком
   движении курсора, прокрутке и вспышке цвета расходятся мягкой радугой,
   сильнее к краям кадра (хроматическая аберрация). Зерно плёнки —
   в motion.js (настройка grain), поверх всей страницы. Если кадры не
   успевают, сцена упрощается сама: сначала без сглаживания в
   пост-обработке, потом без пост-обработки, потом в меньшем разрешении.

   Заголовок в стекле (настройка title): при входе на страницу шар
   появляется над выделенными словами заголовка — в стекле они видны
   перевёрнутыми и выгнутыми, как в хрустальном шаре, — а когда слова
   проявились, перелетает на своё место. При прокрутке вниз шар
   возвращается к заголовку, при прокрутке к началу — на место. Пока шар
   над словами, он меньше и свет в нём приглушён, чтобы слова читались.
   Слова для стекла рисуются в отдельную текстуру по их местам на
   странице; сами слова страницы под шаром закрывает стекло. Пока шар
   не дома, холст сцены растянут на заголовок, а дома снова занимает
   только свой блок: большой холст дороже рисовать.

   Three.js — своя копия в js/vendor (та же сборка, что на jsDelivr); если
   страница открыта прямо с диска, откуда браузер модули не загружает, —
   с jsDelivr. Если 3D недоступно, остаётся 2D-сцена:
     — «уменьшение движения», экономия трафика, слабое устройство
       (меньше 4 ядер или 4 ГБ памяти);
     — нет WebGL 2 или отрисовка только программная;
     — Three.js не загрузился за 9 секунд (например, нет интернета);
     — сцена идёт медленнее ~40 кадров в секунду даже без
       пост-обработки и в пониженном разрешении;
     — видеокарта сбросила контекст.
   2D и 3D сменяют друг друга плавно. Прелоадер и шторка перехода
   ждут 3D не дольше 2,5 секунды от начала загрузки страницы, дальше
   сцена появится уже на открытой странице.

   Настройки — window.VIOLET_MOTION.hero3d:
     el      контейнер сцены (по умолчанию ".art")
     three   адрес модуля Three.js (по умолчанию своя копия 0.187.0)
     post    false — без пост-обработки; объект — множители силы:
             { bloom: 1, aberration: 1 } (свечение и расхождение каналов)
     title   заголовок, который шар показывает в стекле, например ".hero h1";
             шар садится на выделенные слова (em), а если их нет — на
             последнюю строку. Без title шар не покидает своего места
   Для проверки: адрес страницы с ?scene=3d — 3D всегда (без проверки
   скорости), ?scene=2d — всегда 2D, ?post=0 — без пост-обработки.

   Для других 3D-сцен: window.VioletMotion.three3d = { allowed(), load(),
   shaders } — проверка устройства, тот же модуль Three.js и шейдеры
   света и искр (ими пользуется world3d.js).
   Для следующих задач: window.VioletMotion.hero = { THREE, renderer,
   scene, camera, mode, stats, post, setPost, travel }, событие
   "violet:scene" на контейнере (e.detail.mode — "3d" или "2d").
   В travel.t — где шар: 0 — на месте, 1 — над заголовком. В stats — медиана
   промежутка между кадрами, плотность пикселей, включены ли
   пост-обработка и сглаживание в ней (msaa), число кадров и время
   этапов запуска (timing, мс от начала загрузки страницы); wideScale —
   во сколько раз грубее рисуется холст над заголовком, если видеокарта
   его не тянула (качество дома от этого не зависит).
   ================================================================ */
(function () {
  // Three.js — своя копия рядом со скриптом (js/vendor). Страница, открытая
  // прямо с диска, модули оттуда загрузить не может — тогда с jsDelivr
  const THREE_CDN = "https://cdn.jsdelivr.net/npm/three@0.187.0/+esm";
  const THREE_URL = location.protocol === "file:" || !document.currentScript
    ? THREE_CDN
    : new URL("vendor/three-0.187.0.min.js", document.currentScript.src).href;
  const TAU = Math.PI * 2;
  const root = document.documentElement;
  const params = new URLSearchParams(location.search);
  const force = params.get("scene");
  const noPost = ["0", "off"].includes(params.get("post")); // ?post=0 — для сравнения
  // Время этапов запуска, мс от начала загрузки страницы (для проверки)
  const ms = () => Math.round(performance.now());
  const timing = {};

  // Можно ли показывать 3D на этом устройстве
  function allowed() {
    if (force === "2d") return false;
    if (force === "3d") return true;
    if (!root.classList.contains("motion")) return false; // движок выключен или «уменьшение движения»
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
    if (navigator.connection && navigator.connection.saveData) return false;
    return (navigator.deviceMemory || 8) >= 4 && (navigator.hardwareConcurrency || 8) >= 4;
  }

  // Three.js начинаем грузить сразу, ещё из <head>, параллельно со шрифтами
  // и картинками: так сцена готова примерно на секунду раньше
  const early = allowed() ? import(THREE_URL) : null;
  if (early) early.catch(() => {}); // ошибку разберёт start()

  // Для других 3D-сцен сайта (галерея «Мир», world3d.js): та же проверка
  // устройства и тот же модуль Three.js, без второй загрузки. Шейдеры
  // света и искр добавляются в конце файла
  const shared = (window.VioletMotion = window.VioletMotion || {});
  shared.three3d = { allowed, load: () => early || import(THREE_URL) };

  function start() {
    const CONFIG = window.VIOLET_MOTION || {};
    const opts = CONFIG.hero3d;
    if (!opts) return;
    const art = document.querySelector(opts.el || ".art");
    if (!art || art.querySelector(".hero-3d")) return;
    const api = window.VioletMotion || (window.VioletMotion = {});
    if (!allowed()) return;
    timing.start = ms();

    // Прелоадер подождёт сцену, но не дольше 2,5 секунды от начала загрузки
    // страницы; если она не успела, 3D плавно сменит 2D уже на открытой странице.
    // Если страница откроется на разделе ниже (#works и т. п.), шара
    // всё равно не видно — тогда не ждём вовсе
    let settle;
    const ready = new Promise((resolve) => { settle = resolve; });
    let target = null;
    try { target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (e) {}
    const onFirstScreen = !target || target.getBoundingClientRect().top < innerHeight;
    if (api.wait && onFirstScreen) api.wait(ready, 3);
    setTimeout(() => settle(), Math.max(0, 2500 - performance.now()));

    const timeout = new Promise((_, reject) =>
      setTimeout(() => reject(new Error("Three.js не загрузился за 9 секунд")), 9000));
    const module = opts.three && opts.three !== THREE_URL ? import(opts.three) : early || import(THREE_URL);
    const painted = Promise.race([document.fonts ? document.fonts.ready : null, new Promise((r) => setTimeout(r, 700))]
      .filter(Boolean))
      .then(() => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0))));
    Promise.race([module, timeout])
      // Сцена собирается отдельной задачей и только после того, как на экране
      // появился текст прелоадера (шрифт загрузился или прошло 0,7 с, как
      // в motion.js): на медленном устройстве сборка надолго займёт процессор,
      // и пусть к этому времени на экране уже что-то будет
      .then((THREE) => painted.then(() => THREE))
      .then((THREE) => build(THREE, {
        art, api, root, settle, forced: force === "3d",
        title: opts.title ? document.querySelector(opts.title) : null,
        intro: onFirstScreen,
        postOptions: noPost || opts.post === false ? null : Object.assign({ bloom: 1, aberration: 1 }, opts.post),
      }))
      .catch((error) => {
        console.info("Violet: 3D-сцена недоступна, остаётся 2D.", error && error.message);
        settle();
      });
  }

  /* ---------- Шейдеры ---------- */

  // Свет внутри шара: градиент CSS-шара (блик в точке 28% 25%),
  // по нему медленно течёт мягкий шум, край снизу справа темнее
  const CORE_VS = /* glsl */ `
    varying vec3 vN;
    varying vec3 vObj;
    void main() {
      vN = normalize(normalMatrix * normal);
      vObj = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`;
  const CORE_FS = /* glsl */ `
    uniform float uTime;
    uniform float uFlare;
    uniform float uDim;     // 1 — свет полный; меньше — приглушён (шар над заголовком)
    uniform vec3 uStops[6];
    varying vec3 vN;
    varying vec3 vObj;

    float hash(vec3 p) {
      p = fract(p * 0.3183099 + 0.1);
      p *= 17.0;
      return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
    }
    float noise(vec3 x) {
      vec3 i = floor(x);
      vec3 f = fract(x);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(hash(i), hash(i + vec3(1.0, 0.0, 0.0)), f.x),
                     mix(hash(i + vec3(0.0, 1.0, 0.0)), hash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
                 mix(mix(hash(i + vec3(0.0, 0.0, 1.0)), hash(i + vec3(1.0, 0.0, 1.0)), f.x),
                     mix(hash(i + vec3(0.0, 1.0, 1.0)), hash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
    }
    vec3 ramp(float t) {
      vec3 c = mix(uStops[0], uStops[1], clamp(t / 0.07, 0.0, 1.0));
      c = mix(c, uStops[2], clamp((t - 0.07) / 0.18, 0.0, 1.0));
      c = mix(c, uStops[3], clamp((t - 0.25) / 0.23, 0.0, 1.0));
      c = mix(c, uStops[4], clamp((t - 0.48) / 0.24, 0.0, 1.0));
      c = mix(c, uStops[5], clamp((t - 0.72) / 0.23, 0.0, 1.0));
      return c;
    }
    void main() {
      vec3 n = normalize(vN);
      float flow = noise(vObj * 2.4 + vec3(0.0, -uTime * 0.16, uTime * 0.09))
                 + 0.5 * noise(vObj * 5.1 + vec3(uTime * 0.11, 0.0, -uTime * 0.07));
      float d = distance(n.xy, vec2(-0.44, 0.5)) + (flow - 0.75) * 0.11;
      vec3 col = ramp(clamp(d / 2.08, 0.0, 1.0));
      float limb = 1.0 - n.z;
      float shade = smoothstep(0.15, 1.0, limb) * smoothstep(-0.3, 0.9, dot(n.xy, vec2(0.68, -0.73)));
      col *= 1.0 - 0.5 * shade;
      col += vec3(0.05, 0.04, 0.06) * smoothstep(0.35, 1.0, limb) * smoothstep(0.0, 0.9, dot(n.xy, vec2(-0.7, 0.7)));
      col *= uDim;
      col = mix(col, uStops[1] * 1.8, uFlare * 0.6);
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;

  // Орбита: тонкая линия с градиентом, который медленно поворачивается
  const RING_VS = /* glsl */ `
    varying vec3 vW;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.0);
      vW = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const RING_FS = /* glsl */ `
    uniform float uAngle;
    uniform float uGain;
    uniform float uFlare;
    uniform vec3 uA;
    uniform vec3 uB;
    uniform vec3 uC;
    varying vec3 vW;
    void main() {
      vec2 dir = vec2(cos(uAngle), sin(uAngle));
      float s = clamp(dot(vW.xy, dir) / 2.7 + 0.5, 0.0, 1.0);
      vec3 col = s < 0.5 ? mix(uA, uB, s * 2.0) : mix(uB, uC, s * 2.0 - 1.0);
      gl_FragColor = vec4(col * uGain * (1.0 + uFlare), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;

  // Свечение вокруг шара (как box-shadow у CSS-шара)
  const HALO_VS = /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`;
  const HALO_FS = /* glsl */ `
    uniform float uFlare;
    uniform float uDim;
    uniform vec3 uColor;
    uniform vec2 uView;   // размер холста в пикселях устройства
    uniform float uEdge;  // на сколько пикселей от края холста свечение гаснет
    varying vec2 vUv;
    void main() {
      float r = length(vUv - 0.5) * 5.0;       // в радиусах шара
      float d = max(r - 0.92, 0.0) / (0.34 + uFlare * 0.16);
      float a = exp(-d * d) * (0.26 * uDim + uFlare * 0.5);
      // У краёв холста свечение сходит на нет, чтобы не было видно его границ
      vec2 p = gl_FragCoord.xy;
      a *= smoothstep(0.0, 1.0, min(min(p.x, uView.x - p.x), min(p.y, uView.y - p.y)) / uEdge);
      gl_FragColor = vec4(uColor * a, a);
    }`;

  // Искры: мерцающие точки с лучиками
  const SPARK_VS = /* glsl */ `
    attribute float aSeed;
    attribute float aSize;
    uniform float uTime;
    uniform float uFlare;
    uniform float uPx;
    varying float vTw;
    void main() {
      vec3 p = position * (1.0 + uFlare * 0.4);
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      float tw = 0.5 + 0.5 * sin(uTime * (0.7 + aSeed * 1.6) + aSeed * 37.0);
      vTw = tw * tw * tw;
      gl_PointSize = aSize * uPx * (0.5 + 0.8 * vTw + uFlare * 0.9);
      gl_Position = projectionMatrix * mv;
    }`;
  const SPARK_FS = /* glsl */ `
    uniform vec3 uColor;
    uniform float uFlare;
    varying float vTw;
    void main() {
      vec2 q = gl_PointCoord - 0.5;
      float d = length(q);
      float glow = pow(1.0 - smoothstep(0.0, 0.5, d), 3.0);
      float rays = max(1.0 - smoothstep(0.0, 0.05, abs(q.x)), 1.0 - smoothstep(0.0, 0.05, abs(q.y)))
                 * (1.0 - smoothstep(0.1, 0.5, d));
      float a = (glow * 0.9 + rays * 0.55) * (0.2 + 0.8 * vTw) * (1.0 + uFlare);
      gl_FragColor = vec4(uColor * a, a);
    }`;

  // Линза: слова заголовка, видимые сквозь шар. Квадрат перед шаром,
  // а что в нём показать, считается по пикселям холста
  const LENS_VS = /* glsl */ `
    void main() {
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`;
  const LENS_FS = /* glsl */ `
    uniform sampler2D tText; // заголовок (свет уже умножен на прозрачность)
    uniform vec2 uCenter;    // центр шара в пикселях холста (как gl_FragCoord)
    uniform float uRadius;   // радиус шара в пикселях холста
    uniform vec2 uMapA;      // пиксель холста → место в текстуре заголовка:
    uniform vec2 uMapB;      //   uv = uMapA + пиксель * uMapB
    uniform float uMag;      // меньше 1 — в центре слова крупнее, чем на странице
    uniform float uBarrel;   // насколько сильнее изображение сжато у края
    uniform float uGain;
    vec4 tap(vec2 p) {
      vec2 uv = uMapA + p * uMapB;
      vec2 inside = step(vec2(0.0), uv) * step(uv, vec2(1.0));
      return texture2D(tText, uv) * inside.x * inside.y;
    }
    void main() {
      vec2 d = gl_FragCoord.xy - uCenter;
      float rho = length(d) / uRadius;
      // Как в хрустальном шаре: изображение перевёрнуто, в центре крупнее,
      // к краю сжимается; красный и синий чуть расходятся (дисперсия)
      vec2 s = -d * uMag * (1.0 + uBarrel * rho * rho);
      vec4 g = tap(uCenter + s);
      float r = tap(uCenter + s * 1.04).r;
      float b = tap(uCenter + s * 0.96).b;
      // У края стекла слова гаснут, за краем шара их нет
      vec3 col = vec3(r, g.g, b) * uGain * (1.0 - smoothstep(0.72, 1.0, rho));
      gl_FragColor = vec4(col, max(col.r, max(col.g, col.b)));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;

  /* ---------- Заголовок для стекла ----------
     Слова заголовка рисуются в текстуру (Canvas 2D) по их местам на
     странице, тем же шрифтом и цветом, с полями вокруг. Пока слова
     проявляются (reveal split в motion.js), текстура повторяет их
     движение: в стекле видно ровно то, что за шаром. */
  function createTitle(T, el) {
    const cv = document.createElement("canvas");
    const ctx = cv.getContext("2d");
    const spaced = "letterSpacing" in ctx;
    const accent = el.querySelector("em, strong, mark");
    let texture = null, units = [], scale = 0, dirty = true, fresh = true, settled = false, signature = "";
    const state = { size: 16, box: { x: 0, y: 0, w: 1, h: 1 }, anchor: { x: 0, y: 0 } };

    // linear-gradient из CSS → угол и цвета (для слов с градиентом)
    function parseGradient(css) {
      const m = /^linear-gradient\((.*)\)$/.exec((css || "").trim());
      if (!m) return null;
      const parts = [];
      let depth = 0, part = "";
      for (const ch of m[1]) {
        if (ch === "(") depth++;
        if (ch === ")") depth--;
        if (ch === "," && !depth) { parts.push(part.trim()); part = ""; } else part += ch;
      }
      parts.push(part.trim());
      let angle = 180;
      if (/^-?[\d.]+deg$/.test(parts[0])) angle = parseFloat(parts.shift());
      else if (/^to /.test(parts[0])) {
        const side = { "to top": 0, "to right": 90, "to bottom": 180, "to left": 270 }[parts.shift()];
        if (side !== undefined) angle = side;
      }
      const stops = parts.map((p) => {
        const s = /^(.*?)\s+(-?[\d.]+)%$/.exec(p);
        return s ? { color: s[1], at: parseFloat(s[2]) / 100 } : { color: p, at: null };
      });
      if (stops.length < 2) return null;
      if (stops[0].at === null) stops[0].at = 0;
      if (stops[stops.length - 1].at === null) stops[stops.length - 1].at = 1;
      for (let i = 1; i < stops.length - 1; i++) {
        if (stops[i].at !== null) continue;
        let j = i;
        while (stops[j].at === null) j++;
        const a = stops[i - 1].at, b = stops[j].at;
        for (let k = i; k < j; k++) stops[k].at = a + (b - a) * (k - i + 1) / (j - i + 1);
      }
      return { angle, stops };
    }

    // Места слов — по их рамкам-маскам (.w), которые при проявлении не
    // двигаются; без разбивки на слова — по самим словам текста
    function measure(texScale) {
      const r = el.getBoundingClientRect();
      state.size = parseFloat(getComputedStyle(el).fontSize) || 16;
      const pad = Math.ceil(state.size * 0.5);
      const box = state.box = { x: -pad, y: -pad, w: r.width + pad * 2, h: r.height + pad * 2 };
      scale = texScale;
      const w = Math.max(2, Math.ceil(box.w * scale)), h = Math.max(2, Math.ceil(box.h * scale));
      if (cv.width !== w || cv.height !== h) {
        cv.width = w;
        cv.height = h;
        if (texture) { texture.dispose(); texture = null; }
      }
      if (!texture) {
        texture = new T.CanvasTexture(cv);
        texture.colorSpace = T.SRGBColorSpace;
        texture.flipY = false;
        texture.premultiplyAlpha = true;
        texture.minFilter = T.LinearMipmapLinearFilter;
      }
      units = [];
      const add = (styleEl, text, x, y, uw, uh, clip, mover) => {
        const s = getComputedStyle(styleEl);
        const font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
        ctx.font = font;
        const mt = ctx.measureText(text);
        const fs = parseFloat(s.fontSize) || state.size;
        const asc = mt.fontBoundingBoxAscent || fs * 0.95;
        const desc = mt.fontBoundingBoxDescent || fs * 0.25;
        const clipText = [s.backgroundClip, s.webkitBackgroundClip].includes("text");
        const gradient = clipText ? parseGradient(s.backgroundImage) : null;
        units.push({
          text, x, y, w: uw, h: uh, clip, mover, font, gradient,
          fill: clipText ? "#ffffff" : s.webkitTextFillColor || s.color,
          spacing: parseFloat(s.letterSpacing) || 0,
          baseline: (uh - asc - desc) / 2 + asc,
          accent: !!accent && accent.contains(styleEl),
          matrix: null, origin: [0, 0],
        });
      };
      const wraps = el.querySelectorAll(".w");
      if (wraps.length) {
        for (const wrap of wraps) {
          const inner = wrap.firstElementChild;
          if (!inner) continue;
          const wr = wrap.getBoundingClientRect();
          const ws = getComputedStyle(wrap);
          add(inner, inner.textContent,
            wr.left - r.left + (parseFloat(ws.borderLeftWidth) || 0) + (parseFloat(ws.paddingLeft) || 0),
            wr.top - r.top + (parseFloat(ws.borderTopWidth) || 0) + (parseFloat(ws.paddingTop) || 0),
            inner.offsetWidth, inner.offsetHeight,
            { x: wr.left - r.left, y: wr.top - r.top, w: wr.width, h: wr.height }, inner);
        }
      } else {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          for (const word of node.data.matchAll(/\S+/g)) {
            range.setStart(node, word.index);
            range.setEnd(node, word.index + word[0].length);
            const rr = range.getClientRects()[0];
            if (rr) add(node.parentElement, word[0], rr.left - r.left, rr.top - r.top, rr.width, rr.height, null, null);
          }
        }
      }
      // Шар садится на середину выделенных слов, на их последней строке,
      // по высоте — на середину строчных букв
      const pool = units.some((u) => u.accent) ? units.filter((u) => u.accent) : units;
      if (pool.length) {
        const lastY = Math.max(...pool.map((u) => u.y));
        const line = pool.filter((u) => u.y > lastY - u.h / 2);
        const left = Math.min(...line.map((u) => u.x));
        const right = Math.max(...line.map((u) => u.x + u.w));
        state.anchor = { x: (left + right) / 2, y: line[0].y + line[0].baseline - state.size * 0.28 };
      }
      dirty = false;
      fresh = true;
    }

    // Где сейчас слова, которые проявляются (их transform)
    function poll() {
      let sig = "", moving = false;
      for (const u of units) {
        if (!u.mover) continue;
        const s = getComputedStyle(u.mover);
        const tf = s.transform;
        sig += tf + ";";
        if (!tf || tf === "none") { u.matrix = null; continue; }
        moving = true;
        const v = tf.slice(tf.indexOf("(") + 1, -1).split(",").map(parseFloat);
        u.matrix = v.length === 16 ? [v[0], v[1], v[4], v[5], v[12], v[13]] : v.slice(0, 6);
        const o = s.transformOrigin.split(" ").map(parseFloat);
        u.origin = [o[0] || 0, o[1] || 0];
      }
      settled = !moving;
      return sig;
    }

    function gradientFor(u) {
      const a = u.gradient.angle * Math.PI / 180;
      const dx = Math.sin(a), dy = -Math.cos(a);
      const len = Math.abs(u.w * dx) + Math.abs(u.h * dy);
      const g = ctx.createLinearGradient(u.w / 2 - dx * len / 2, u.h / 2 - dy * len / 2,
        u.w / 2 + dx * len / 2, u.h / 2 + dy * len / 2);
      for (const s of u.gradient.stops) g.addColorStop(Math.min(Math.max(s.at, 0), 1), s.color);
      return g;
    }

    function paint() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.textBaseline = "alphabetic";
      const { box } = state;
      for (const u of units) {
        ctx.save();
        ctx.setTransform(scale, 0, 0, scale, -box.x * scale, -box.y * scale);
        if (u.clip) {
          ctx.beginPath();
          ctx.rect(u.clip.x, u.clip.y, u.clip.w, u.clip.h);
          ctx.clip();
        }
        ctx.translate(u.x, u.y);
        if (u.matrix) {
          const [ox, oy] = u.origin;
          ctx.translate(ox, oy);
          ctx.transform(...u.matrix);
          ctx.translate(-ox, -oy);
        }
        ctx.font = u.font;
        try { ctx.fillStyle = u.gradient ? gradientFor(u) : u.fill; } catch (e) { ctx.fillStyle = "#ffffff"; }
        if (spaced) {
          ctx.letterSpacing = u.spacing + "px";
          ctx.fillText(u.text, 0, u.baseline);
        } else {
          let x = 0;
          for (const ch of u.text) {
            ctx.fillText(ch, x, u.baseline);
            x += ctx.measureText(ch).width + u.spacing;
          }
        }
        ctx.restore();
      }
      texture.needsUpdate = true;
    }

    const invalidate = () => { dirty = true; };
    new ResizeObserver(invalidate).observe(el);
    if (document.fonts) {
      document.fonts.ready.then(invalidate);
      if (document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", invalidate);
    }

    return {
      get size() { return state.size; },     // размер шрифта, CSS-пиксели
      get box() { return state.box; },       // где текстура относительно заголовка
      get anchor() { return state.anchor; }, // куда садится шар, от угла заголовка
      get texture() { return texture; },
      // Сошлись ли слова на свои места (проявление закончилось)
      get settled() { return settled; },
      // Перемерить и перерисовать, если нужно; live — следить за проявлением
      update(texScale, live) {
        if (dirty || Math.abs(texScale - scale) > 0.01) measure(texScale);
        if (fresh || (live && !settled)) {
          const sig = poll();
          if (fresh || sig !== signature) paint();
          signature = sig;
          fresh = false;
        }
      },
      dispose() {
        if (texture) texture.dispose();
        cv.width = cv.height = 0;
      },
    };
  }

  /* ---------- Пост-обработка ----------
     Сцена рисуется не сразу на холст, а в текстуру с запасом яркости
     (HDR) и со сглаживанием, и выводится уже обработанной:
       свечение — яркое (блик, искры, вспышка) уменьшается в 4–5 всё
         более мелких копий, они размываются и складываются обратно;
       хроматическая аберрация — красный и синий каналы расходятся:
         к краям кадра чуть сильнее, как у линзы, и вдоль движения
         курсора и прокрутки, а потом сходятся обратно;
       в конце — та же тональная кривая и тот же перевод в sRGB, что и
         без пост-обработки.
     Зерно плёнки рисует motion.js поверх всей страницы: внутри холста
     оно выдало бы его границы. */
  const POST_VS = /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }`;

  // Уменьшение вдвое с размытием по 13 точкам; на первом шаге — только яркое
  const DOWN_FS = /* glsl */ `
    uniform sampler2D tSrc;
    uniform vec2 uTexel;
    uniform float uThreshold;
    uniform float uKnee;
    varying vec2 vUv;
    vec3 tap(vec2 o) {
      vec3 c = texture2D(tSrc, vUv + o * uTexel).rgb;
      #ifdef PREFILTER
        float br = max(c.r, max(c.g, c.b));
        float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
        soft = soft * soft / (4.0 * uKnee + 1e-4);
        c *= max(soft, br - uThreshold) / max(br, 1e-4);
      #endif
      return c;
    }
    void main() {
      vec3 c = tap(vec2(0.0)) * 0.125
        + (tap(vec2(-1.0, -1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0)) + tap(vec2(1.0, 1.0))) * 0.125
        + (tap(vec2(-2.0, 0.0)) + tap(vec2(2.0, 0.0)) + tap(vec2(0.0, -2.0)) + tap(vec2(0.0, 2.0))) * 0.0625
        + (tap(vec2(-2.0, -2.0)) + tap(vec2(2.0, -2.0)) + tap(vec2(-2.0, 2.0)) + tap(vec2(2.0, 2.0))) * 0.03125;
      gl_FragColor = vec4(c, 1.0);
    }`;

  // Увеличение вдвое мягким фильтром 3×3; результат прибавляется к копии крупнее
  const UP_FS = /* glsl */ `
    uniform sampler2D tSrc;
    uniform vec2 uTexel;
    varying vec2 vUv;
    void main() {
      vec2 t = uTexel;
      vec3 c = texture2D(tSrc, vUv).rgb * 4.0
        + (texture2D(tSrc, vUv + vec2(t.x, 0.0)).rgb + texture2D(tSrc, vUv - vec2(t.x, 0.0)).rgb
         + texture2D(tSrc, vUv + vec2(0.0, t.y)).rgb + texture2D(tSrc, vUv - vec2(0.0, t.y)).rgb) * 2.0
        + texture2D(tSrc, vUv + t).rgb + texture2D(tSrc, vUv - t).rgb
        + texture2D(tSrc, vUv + vec2(t.x, -t.y)).rgb + texture2D(tSrc, vUv + vec2(-t.x, t.y)).rgb;
      gl_FragColor = vec4(c / 16.0, 1.0);
    }`;

  // Итог: аберрация, свечение, тональная кривая и sRGB (функции toneMapping
  // и linearToOutputTexel Three.js добавляет в шейдер сам)
  const FINAL_FS = /* glsl */ `
    uniform sampler2D tScene;
    uniform sampler2D tBloom;
    uniform vec2 uRes;      // размер холста в пикселях устройства
    uniform float uBloom;   // сила свечения
    uniform float uLens;    // расхождение каналов в углах кадра, пиксели
    uniform vec2 uShift;    // расхождение от движения, пиксели
    uniform float uEdge;    // у краёв холста свечение гаснет на этой ширине
    varying vec2 vUv;
    #define TAPS 7
    void main() {
      // Шум на каждый пиксель: сдвигает выборки радуги и сглаживает спад свечения
      float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
      // Каналы расходятся не тремя копиями, а мягкой радугой, как в линзе:
      // семь выборок вдоль сдвига, синий тянется в одну сторону, красный — в другую.
      // Выборки чуть смещены шумом, иначе тонкие линии двоились бы полосками.
      // Как у линзы, к краям кадра каналы расходятся сильнее: шар в центре
      // остаётся чётким, радуга достаётся орбитам и искрам
      vec2 q = (vUv - 0.5) * 2.0;
      vec2 off = (q * uLens + uShift * (0.4 + 0.6 * min(length(q), 1.0))) / uRes;
      vec3 col = vec3(0.0), cov = vec3(0.0), sum = vec3(0.0);
      for (int i = 0; i < TAPS; i++) {
        float t = (float(i) + n) / float(TAPS);
        vec3 w = vec3(t, 1.0 - abs(2.0 * t - 1.0), 1.0 - t);
        vec4 s = texture2D(tScene, vUv + off * (2.0 * t - 1.0));
        col += s.rgb * w;
        cov += s.a * w;
        sum += w;
      }
      col /= sum;
      cov /= sum;
      // Свечения складываются, и прозрачность в текстуре бывает больше 1:
      // делим на покрытие не больше 1, чтобы свет прибавлялся, а не гасил фон
      float a = min(max(cov.r, max(cov.g, cov.b)), 1.0);
      vec3 c = col / max(a, 1e-4); // цвет без учёта прозрачности

      vec3 glow = texture2D(tBloom, vUv).rgb * uBloom;
      vec2 p = vUv * uRes;
      glow *= smoothstep(0.0, 1.0, min(min(p.x, uRes.x - p.x), min(p.y, uRes.y - p.y)) / uEdge);

      // Где есть сцена, свет складывается с её цветом...
      vec3 lit = c + glow;
      #ifdef TONE_MAPPING
        lit = toneMapping(lit);
      #endif
      lit = linearToOutputTexel(vec4(lit, 1.0)).rgb;
      // ...а где пусто, ложится на страницу полупрозрачным цветом
      // (с лёгким шумом, чтобы на плавном спаде не было ступенек)
      vec3 g = max(linearToOutputTexel(vec4(1.0 - exp(-glow), 1.0)).rgb + (n - 0.5) / 255.0, 0.0);
      float ga = max(g.r, max(g.g, g.b));
      gl_FragColor = vec4(lit * a + g * (1.0 - a), a + ga * (1.0 - a));
    }`;

  function createPost(T, renderer) {
    // Запас яркости нужен, чтобы свечение знало, насколько блик ярче белого.
    // Глубина нужна только при отрисовке сцены, переносить её из
    // сглаженной текстуры не нужно (на Windows это заметно дорого)
    const type = renderer.extensions.has("EXT_color_buffer_float") ? T.HalfFloatType : T.UnsignedByteType;
    const make = (samples, depthBuffer) => new T.WebGLRenderTarget(1, 1, {
      type, samples, depthBuffer, stencilBuffer: false, resolveDepthBuffer: false,
    });
    const maxSamples = Math.min(4, renderer.capabilities.maxSamples || 0);
    const sceneRT = make(maxSamples, true);
    const mips = Array.from({ length: 5 }, () => make(0, false));
    let levels = 4;

    // Сглаживание краёв (MSAA) в текстуре сцены. На встроенной графике оно
    // дорого обходится на большом холсте, а на плотных экранах лесенки
    // и без него почти не видно, — поэтому его можно выключить
    function setMSAA(on) {
      const samples = on ? maxSamples : 0;
      if (sceneRT.samples === samples) return;
      sceneRT.dispose(); // текстура пересоздастся при следующем кадре
      sceneRT.samples = samples;
    }

    const quad = new T.Mesh(new T.PlaneGeometry(2, 2));
    quad.frustumCulled = false;
    const quadScene = new T.Scene();
    quadScene.add(quad);
    const quadCamera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const shader = (fragmentShader, uniforms, extra) => new T.ShaderMaterial(Object.assign({
      uniforms, vertexShader: POST_VS, fragmentShader,
      depthTest: false, depthWrite: false, blending: T.NoBlending,
    }, extra));
    const downUniforms = () => ({
      tSrc: { value: null }, uTexel: { value: new T.Vector2() },
      uThreshold: { value: 0.85 }, uKnee: { value: 0.45 },
    });
    const prefilter = shader(DOWN_FS, downUniforms(), { defines: { PREFILTER: "" } });
    const down = shader(DOWN_FS, downUniforms());
    const up = shader(UP_FS, { tSrc: { value: null }, uTexel: { value: new T.Vector2() } }, {
      blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor,
    });
    const final = shader(FINAL_FS, {
      tScene: { value: sceneRT.texture }, tBloom: { value: mips[0].texture },
      uRes: { value: new T.Vector2(1, 1) }, uBloom: { value: 0.3 }, uLens: { value: 0.4 },
      uShift: { value: new T.Vector2() }, uEdge: { value: 40 },
    });
    const materials = [prefilter, down, up, final];

    function pass(material, target) {
      quad.material = material;
      renderer.setRenderTarget(target);
      renderer.render(quadScene, quadCamera);
    }

    return {
      sceneRT, final, prefilter, setMSAA,
      get msaa() { return sceneRT.samples > 0; },
      setSize(w, h, dpr) {
        sceneRT.setSize(w, h);
        let mw = w, mh = h;
        for (const m of mips) {
          mw = Math.max(1, Math.round(mw / 2));
          mh = Math.max(1, Math.round(mh / 2));
          m.setSize(mw, mh);
        }
        // На плотных экранах — на одну копию больше, чтобы ореол был того же размера
        levels = dpr >= 1.5 ? 5 : 4;
        final.uniforms.uRes.value.set(w, h);
        final.uniforms.uEdge.value = 40 * dpr;
      },
      // Шейдеры пост-обработки тоже собираются заранее, без рывка
      compile() {
        if (!renderer.compileAsync) return Promise.resolve();
        const toTexture = new T.Scene();
        for (const m of [prefilter, down, up]) toTexture.add(new T.Mesh(quad.geometry, m));
        renderer.setRenderTarget(mips[0]);
        const a = renderer.compileAsync(toTexture, quadCamera);
        renderer.setRenderTarget(null);
        const toCanvas = new T.Scene();
        toCanvas.add(new T.Mesh(quad.geometry, final));
        return Promise.all([a, renderer.compileAsync(toCanvas, quadCamera)]);
      },
      // Собрались ли шейдеры (проверка после первого кадра)
      ok() {
        return materials.every((m) => {
          const program = renderer.properties.get(m).currentProgram;
          return !program || !program.diagnostics || program.diagnostics.runnable !== false;
        });
      },
      render(scene, camera) {
        renderer.setRenderTarget(sceneRT);
        renderer.render(scene, camera);
        let src = sceneRT;
        for (let i = 0; i < levels; i++) {
          const mat = i ? down : prefilter;
          mat.uniforms.tSrc.value = src.texture;
          mat.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
          pass(mat, mips[i]);
          src = mips[i];
        }
        const autoClear = renderer.autoClear;
        renderer.autoClear = false; // копии прибавляются друг к другу
        for (let i = levels - 1; i > 0; i--) {
          up.uniforms.tSrc.value = mips[i].texture;
          up.uniforms.uTexel.value.set(1 / mips[i].width, 1 / mips[i].height);
          pass(up, mips[i - 1]);
        }
        renderer.autoClear = autoClear;
        pass(final, null);
      },
      dispose() {
        sceneRT.dispose();
        mips.forEach((m) => m.dispose());
        materials.forEach((m) => m.dispose());
        quad.geometry.dispose();
      },
    };
  }

  /* ---------- Сцена ---------- */
  function build(T, { art, api, root, settle, forced, postOptions, title, intro }) {
    timing.module = ms();
    const sphere2d = art.querySelector(".sphere");
    const canvas = document.createElement("canvas");
    canvas.className = "hero-3d";
    canvas.setAttribute("aria-hidden", "true");

    let renderer;
    try {
      renderer = new T.WebGLRenderer({
        canvas, alpha: true, antialias: true,
        powerPreference: "high-performance",
        failIfMajorPerformanceCaveat: !forced, // программная отрисовка — сразу 2D
      });
    } catch (error) {
      console.info("Violet: WebGL недоступен, остаётся 2D.");
      settle();
      return;
    }
    if (sphere2d) sphere2d.before(canvas);
    else art.prepend(canvas);
    timing.renderer = ms();

    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = T.NeutralToneMapping !== undefined ? T.NeutralToneMapping : T.ACESFilmicToneMapping;
    renderer.info.autoReset = false; // счётчики — за весь кадр, со всеми проходами

    const lin = (hex) => new T.Color(hex);
    const raw = (hex) => new T.Color(hex).convertLinearToSRGB(); // для свечений без перевода цвета
    // Свечения пишут цвет как есть: на холст — уже в sRGB, в текстуру
    // пост-обработки — в линейном виде (в sRGB его переведёт последний проход)
    const glowColor = (hex) => ({ lin: lin(hex), raw: raw(hex) });

    const scene = new T.Scene();
    const FOV = 22;
    const camera = new T.PerspectiveCamera(FOV, 1, 0.1, 100);
    const tanHalf = Math.tan(T.MathUtils.degToRad(FOV) / 2);
    const coarse = matchMedia("(pointer: coarse)").matches;
    let dpr = Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 1.75);
    let R = 132; // радиус шара в CSS-пикселях, как у 2D
    const stats = { median: 0, dpr, post: false, msaa: false, frames: 0, timing };

    /* Пост-обработка: свечение и хроматическая аберрация */
    let post = null, postOn = false;
    if (postOptions) {
      try { post = createPost(T, renderer); } catch (error) { post = null; }
    }

    /* Окружение для отражений: мягкая «студия» из светящихся панелей */
    const pmrem = new T.PMREMGenerator(renderer);
    const studio = new T.Scene();
    studio.background = lin("#0b0614");
    const panel = (color, power, w, h, x, y, z) => {
      const mesh = new T.Mesh(new T.PlaneGeometry(w, h),
        new T.MeshBasicMaterial({ color: lin(color).multiplyScalar(power), side: T.DoubleSide }));
      mesh.position.set(x, y, z);
      mesh.lookAt(0, 0, 0);
      studio.add(mesh);
    };
    panel("#fff0ff", 5, 5, 3.5, -5, 6, 5);   // мягкий свет сверху слева
    panel("#a874ff", 2.5, 3, 7, 7, 0.5, -1); // фиолетовый контровой справа
    panel("#6fd6d2", 1.2, 8, 2, 0, -6, 2);   // бирюзовая подсветка снизу
    panel("#5d2aa8", 1, 10, 10, 0, 0, -9);   // глубина за шаром
    const envTarget = pmrem.fromScene(studio, 0.035);
    scene.environment = envTarget.texture;
    studio.traverse((o) => { o.geometry && o.geometry.dispose(); o.material && o.material.dispose(); });
    pmrem.dispose();
    timing.env = ms();

    const key = new T.DirectionalLight("#ffffff", 2.4);
    key.position.set(-3, 4, 5);
    scene.add(key);

    /* Шар: стекло, внутри свет, вокруг свечение */
    const ball = new T.Group();
    scene.add(ball);

    const coreMat = new T.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uFlare: { value: 0 },
        uDim: { value: 1 },
        uStops: { value: ["#fff3ff", "#e8bcff", "#b877f0", "#7936ca", "#351064", "#160827"].map(lin) },
      },
      vertexShader: CORE_VS,
      fragmentShader: CORE_FS,
    });
    const core = new T.Mesh(new T.SphereGeometry(0.9, 64, 48), coreMat);
    ball.add(core);

    const glassMat = new T.MeshPhysicalMaterial({
      color: "#ffffff", roughness: 0.1, metalness: 0,
      transmission: 1, thickness: 1.1, ior: 1.45,
      attenuationColor: "#e6ccff", attenuationDistance: 3,
      clearcoat: 1, clearcoatRoughness: 0.06,
      iridescence: 0.55, iridescenceIOR: 1.3,
      specularIntensity: 1, envMapIntensity: 1.15,
      emissive: "#b685ff", emissiveIntensity: 0,
    });
    // Толщина плёнки: в новых версиях Three.js — два свойства, в старых — массив
    if ("iridescenceThicknessMinimum" in glassMat) {
      glassMat.iridescenceThicknessMinimum = 120;
      glassMat.iridescenceThicknessMaximum = 480;
    } else {
      glassMat.iridescenceThicknessRange = [120, 480];
    }
    if ("dispersion" in glassMat) glassMat.dispersion = 0.35;
    const glass = new T.Mesh(new T.SphereGeometry(1, 96, 64), glassMat);
    ball.add(glass);

    const haloColor = glowColor("#9a43ef");
    const haloMat = new T.ShaderMaterial({
      uniforms: {
        uFlare: { value: 0 }, uDim: { value: 1 }, uColor: { value: haloColor.raw.clone() },
        uView: { value: new T.Vector2(1, 1) }, uEdge: { value: 40 },
      },
      vertexShader: HALO_VS,
      fragmentShader: HALO_FS,
      transparent: true, depthWrite: false, premultipliedAlpha: true, blending: T.AdditiveBlending,
    });
    const halo = new T.Mesh(new T.PlaneGeometry(5, 5), haloMat);
    halo.position.z = -1.05;
    ball.add(halo);

    /* Линза: слова заголовка в стекле (только с настройкой title) */
    const words = title ? createTitle(T, title) : null;
    const LENS_MAG = 0.8; // в центре стекла слова в 1,25 раза крупнее
    let lens = null, lensMat = null;
    if (words) {
      lensMat = new T.ShaderMaterial({
        uniforms: {
          tText: { value: null }, uCenter: { value: new T.Vector2() }, uRadius: { value: 1 },
          uMapA: { value: new T.Vector2() }, uMapB: { value: new T.Vector2() },
          uMag: { value: LENS_MAG }, uBarrel: { value: 0.9 }, uGain: { value: 0 },
        },
        vertexShader: LENS_VS,
        fragmentShader: LENS_FS,
        transparent: true, depthTest: false, depthWrite: false, premultipliedAlpha: true,
      });
      // Квадрат вокруг шара, поверх стекла; что в нём видно, решает шейдер
      lens = new T.Mesh(new T.PlaneGeometry(2.1, 2.1), lensMat);
      lens.position.z = 1.02;
      lens.renderOrder = 5;
      ball.add(lens);
    }

    /* Орбиты и звёзды — те же, что в 2D-сцене страницы */
    const stage = new T.Group();
    scene.add(stage);

    const rings = [
      { r: 1.49, tilt: 1.17, roll: 0.52, gain: 0.85, phase: 0 },
      { r: 1.42, tilt: -1.04, roll: -0.85, gain: 0.62, phase: Math.PI / 3 },
    ].map((def) => {
      const mat = new T.ShaderMaterial({
        uniforms: {
          uAngle: { value: def.phase }, uGain: { value: def.gain }, uFlare: { value: 0 },
          uA: { value: lin("#c298ff") }, uB: { value: lin("#829fff") }, uC: { value: lin("#82ded8") },
        },
        vertexShader: RING_VS,
        fragmentShader: RING_FS,
      });
      const mesh = new T.Mesh(new T.TorusGeometry(def.r, 0.0045, 6, 360), mat);
      mesh.rotation.set(def.tilt, 0, def.roll, "ZXY"); // наклон, потом поворот в плоскости экрана
      stage.add(mesh);
      return Object.assign({ mesh, mat }, def);
    });

    // Гранёная звезда: восемь лучей, по четыре длинных и коротких, две вершины
    function starGeometry() {
      const outline = Array.from({ length: 8 }, (_, i) => {
        const r = i % 2 ? 0.3 : 1;
        return [r * Math.cos(i * TAU / 8), r * Math.sin(i * TAU / 8), 0];
      });
      const palette = ["#f7eaff", "#dac0ef", "#ba8ed9", "#eccfff"].map(lin);
      const pos = [], col = [];
      for (const tip of [-0.45, 0.45]) {
        outline.forEach((p, i) => {
          const q = outline[(i + 1) % 8];
          const tri = tip > 0 ? [p, q, [0, 0, tip]] : [q, p, [0, 0, tip]];
          for (const v of tri) pos.push(v[0], v[1], v[2]);
          const c = palette[i % 4];
          for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
        });
      }
      const geometry = new T.BufferGeometry();
      geometry.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
      geometry.setAttribute("color", new T.Float32BufferAttribute(col, 3));
      geometry.computeVertexNormals();
      return geometry;
    }
    const starGeo = starGeometry();
    const starMat = new T.MeshStandardMaterial({
      vertexColors: true, flatShading: true, roughness: 0.28, metalness: 0.15,
      emissive: lin("#2b1648"), envMapIntensity: 1.6,
    });
    const stars = [
      { ring: 0, size: 0.16, angle: (t) => 0.16 + t * TAU / 18, turn: (drift) => 0.28 + drift * 0.27, spin: 0.5 },
      { ring: 1, size: 0.115, angle: (t) => 3.3 - t * TAU / 24, turn: (drift) => -0.4 - drift * 0.3, spin: -0.4 },
    ].map((def) => {
      const mesh = new T.Mesh(starGeo, starMat);
      mesh.scale.setScalar(def.size);
      stage.add(mesh);
      return Object.assign({ mesh }, def);
    });

    /* Искры вокруг шара */
    const COUNT = coarse ? 28 : 44;
    const sparkPos = new Float32Array(COUNT * 3);
    const sparkSeed = new Float32Array(COUNT);
    const sparkSize = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) {
      const u = Math.random() * 2 - 1;
      const phi = Math.random() * TAU;
      const rad = 1.25 + Math.random() * 0.65;
      const s = Math.sqrt(1 - u * u);
      sparkPos.set([rad * s * Math.cos(phi), rad * u * 0.8, rad * s * Math.sin(phi)], i * 3);
      sparkSeed[i] = Math.random();
      sparkSize[i] = 2 + Math.random() * 4.5;
    }
    const sparkGeo = new T.BufferGeometry();
    sparkGeo.setAttribute("position", new T.BufferAttribute(sparkPos, 3));
    sparkGeo.setAttribute("aSeed", new T.BufferAttribute(sparkSeed, 1));
    sparkGeo.setAttribute("aSize", new T.BufferAttribute(sparkSize, 1));
    const sparkColor = glowColor("#f3e2ff");
    const sparkMat = new T.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uFlare: { value: 0 }, uPx: { value: 1 }, uColor: { value: sparkColor.raw.clone() } },
      vertexShader: SPARK_VS,
      fragmentShader: SPARK_FS,
      transparent: true, depthWrite: false, premultipliedAlpha: true, blending: T.AdditiveBlending,
    });
    const sparks = new T.Points(sparkGeo, sparkMat);
    stage.add(sparks);

    /* Размер: радиус шара в пикселях как у 2D-сцены.
       Холст обычно совпадает с контейнером. Пока шар летит к заголовку
       или сидит на нём (wide), холст растянут и на заголовок, а камера
       сдвинута так, что дома всё остаётся на прежних местах */
    let wide = false, msaaAllowed = true;
    // Множитель плотности пикселей холста над заголовком: он в разы больше
    // обычного, и если видеокарта не успевает, рисуется грубее (см. watchWide)
    let wideScale = 1;
    const geo = { ax: 0, ay: 0 }; // центр контейнера на холсте, CSS-пиксели
    function layout() {
      const W = art.clientWidth, H = art.clientHeight;
      if (!W || !H) return false;
      R = Math.min((sphere2d ? sphere2d.offsetWidth : 265) / 2, W / 3.4);
      let box = { x: 0, y: 0, w: W, h: H }; // холст относительно контейнера
      if (wide && words) {
        // Контейнер может быть увеличен при проявлении: считаем от его
        // обычного размера, центр при увеличении остаётся на месте
        const ar = art.getBoundingClientRect();
        const tr = title.getBoundingClientRect();
        const left = ar.left + ar.width / 2 - W / 2, top = ar.top + ar.height / 2 - H / 2;
        const tx = tr.left - left, ty = tr.top - top;
        // Поля: шар над словами со свечением, а сверху и снизу ещё
        // запас на параллакс (контейнер и заголовок сдвигаются при прокрутке)
        const m = R * titleScale() * 1.6 + 24;
        const slack = innerHeight * 0.12 + 20;
        // По ширине — не дальше краёв окна, иначе у страницы появится прокрутка вбок
        const x0 = Math.floor(Math.min(0, Math.max(tx - m, -left))), y0 = Math.floor(Math.min(0, ty - m - slack));
        const x1 = Math.floor(Math.max(W, Math.min(tx + tr.width + m, root.clientWidth - left)));
        const y1 = Math.ceil(Math.max(H, ty + tr.height + m + slack));
        box = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      }
      // Сдвиг — через translate, а не left/top: так браузер не считает
      // растяжение холста сдвигом вёрстки (метрика CLS)
      const st = canvas.style;
      if (box.w === W && box.h === H) {
        st.translate = st.width = st.height = st.right = st.bottom = "";
      } else {
        Object.assign(st, { translate: box.x + "px " + box.y + "px", width: box.w + "px", height: box.h + "px", right: "auto", bottom: "auto" });
      }
      // Один вызов, и только если размер правда другой: setPixelRatio и
      // setSize по отдельности дважды пересоздают буфер холста, а это пауза
      // в сотни миллисекунд, пока видеокарта доделывает прошлые кадры
      const ratio = wide ? dpr * wideScale : dpr;
      const size = renderer.getSize(geo.size || (geo.size = new T.Vector2()));
      if (size.x !== box.w || size.y !== box.h || renderer.getPixelRatio() !== ratio) {
        renderer.setDrawingBufferSize(box.w, box.h, ratio);
      }
      // Камера на том же расстоянии, что и без растяжения (иначе изменилась бы
      // перспектива орбит), а угол обзора и центр кадра — под размер холста
      const ax = geo.ax = W / 2 - box.x, ay = geo.ay = H / 2 - box.y;
      const fw = 2 * Math.max(ax, box.w - ax), fh = 2 * Math.max(ay, box.h - ay);
      camera.position.set(0, 0, H / 2 / (R * tanHalf));
      camera.lookAt(0, 0, 0);
      camera.fov = T.MathUtils.radToDeg(2 * Math.atan(fh / H * tanHalf));
      camera.setViewOffset(fw, fh, fw / 2 - ax, fh / 2 - ay, box.w, box.h);
      sparkMat.uniforms.uPx.value = renderer.getPixelRatio();
      const view = haloMat.uniforms.uView.value;
      renderer.getDrawingBufferSize(view);
      haloMat.uniforms.uEdge.value = 40 * renderer.getPixelRatio();
      if (post) {
        post.setSize(view.x, view.y, renderer.getPixelRatio());
        // Сглаживание в пост-обработке — только на небольшом холсте (обычный
        // экран); на плотном его заменяет сама плотность пикселей
        // Над заголовком холст большой — там без сглаживания
        post.setMSAA(msaaAllowed && !wide && view.x * view.y <= 420000);
        stats.msaa = post.msaa;
      }
      return true;
    }

    // Во сколько раз шар меньше, пока сидит на заголовке
    function titleScale() {
      return Math.min(Math.max(words.size * 1.45 / R, 0.32), 0.85);
    }

    /* Курсор: наклон сцены, как у 2D; его рывки ещё и разводят каналы цвета */
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const shift = { x: 0, y: 0, mx: 0, my: 0, lx: null, ly: null };
    art.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      const rect = art.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointer.tx = (e.clientX - rect.left) / rect.width * 2 - 1;
      pointer.ty = (e.clientY - rect.top) / rect.height * 2 - 1;
      if (shift.lx !== null) {
        shift.mx += e.clientX - shift.lx;
        shift.my += e.clientY - shift.ly;
      }
      shift.lx = e.clientX;
      shift.ly = e.clientY;
    });
    const resetPointer = () => { pointer.tx = pointer.ty = 0; shift.lx = shift.ly = null; };
    art.addEventListener("pointerleave", resetPointer);
    art.addEventListener("pointercancel", resetPointer);
    window.addEventListener("blur", resetPointer);

    /* Вспышка после удержания */
    let elapsed = 0, flareAt = -1;
    art.addEventListener("violet:hold", () => { flareAt = elapsed; });
    function flare() {
      if (flareAt < 0) return 0;
      const k = (elapsed - flareAt) / 1000;
      if (k < 0.15) return k / 0.15;
      const v = Math.exp(-(k - 0.15) * 2.4);
      if (v < 0.01) { flareAt = -1; return 0; }
      return v;
    }

    /* Полёт шара: t — 0 дома, 1 над заголовком. Цель (goal) — заголовок,
       пока при входе слова не проявились и ещё немного после, и пока
       страница прокручена вниз; иначе дом */
    const travel = { t: 0, goal: 0, from: 0, at: -1e9, dur: 1, hold: false, settledAt: -1, scrolled: false, x: 0, y: 0 };
    if (words) {
      travel.scrolled = scrollY > 90;
      travel.hold = !!intro && !travel.scrolled;
      travel.t = travel.goal = travel.from = travel.hold || travel.scrolled ? 1 : 0;
      wide = travel.t > 0;
    }
    const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(2 - 2 * p, 3) / 2);
    function steer() {
      const y = scrollY;
      if (y > 90) travel.scrolled = true;
      else if (y < 30) travel.scrolled = false;
      if (travel.hold) {
        // Слова встали на места, прелоадер ушёл — шар ещё секунду над ними
        const ready = words.settled && !root.classList.contains("is-loading");
        if (!ready) travel.settledAt = -1;
        else if (travel.settledAt < 0) travel.settledAt = elapsed;
        else if (elapsed - travel.settledAt > 1000) travel.hold = false;
      }
      const goal = travel.hold || travel.scrolled ? 1 : 0;
      if (goal !== travel.goal) {
        travel.from = travel.t;
        travel.goal = goal;
        travel.at = elapsed;
        travel.dur = 450 + 1150 * Math.abs(goal - travel.t);
      }
      const p = Math.min(1, (elapsed - travel.at) / travel.dur);
      travel.t = travel.from + (travel.goal - travel.from) * ease(p);
      // Холст растягивается на время полёта и сжимается, когда шар дома
      const need = travel.t > 0 || travel.goal > 0;
      if (need !== wide) { wide = need; layout(); }
    }

    // Где на холсте выделенные слова; заодно обновляется их текстура
    let aimed = null;
    function aim() {
      const cr = canvas.getBoundingClientRect();
      const lw = canvas.clientWidth || 1;
      if (!cr.width) return null;
      const zoom = cr.width / lw;
      const view = haloMat.uniforms.uView.value;
      const k = view.x / cr.width; // пикселей холста на пиксель экрана
      words.update(Math.min(k / LENS_MAG, 3), true);
      const hr = title.getBoundingClientRect();
      const a = words.anchor;
      travel.x = ((hr.left + a.x - cr.left) / zoom - geo.ax) / R;
      travel.y = -((hr.top + a.y - cr.top) / zoom - geo.ay) / R;
      return (aimed = { cr, hr, k, pr: view.x / lw, view });
    }

    // Что показать в стекле: центр и радиус шара и где на холсте текстура слов
    function focus(scale, gain) {
      const { cr, hr, k, pr, view } = aimed;
      const u = lensMat.uniforms;
      u.uCenter.value.set((geo.ax + ball.position.x * R) * pr, view.y - (geo.ay - ball.position.y * R) * pr);
      u.uRadius.value = R * scale * pr;
      const box = words.box;
      const left = hr.left + box.x, top = hr.top + box.y;
      u.uMapA.value.set((cr.left - left) / box.w, (cr.top + view.y / k - top) / box.h);
      u.uMapB.value.set(1 / (k * box.w), -1 / (k * box.h));
      u.tText.value = words.texture;
      u.uGain.value = gain;
    }

    const smooth = (a, b, x) => {
      const v = Math.min(Math.max((x - a) / (b - a), 0), 1);
      return v * v * (3 - 2 * v);
    };

    const tmp = new T.Vector3();
    function update(dt) {
      elapsed += dt;
      const t = elapsed / 1000;
      const blend = 1 - Math.exp(-dt / 240);
      pointer.x += (pointer.tx - pointer.x) * blend;
      pointer.y += (pointer.ty - pointer.y) * blend;
      const drift = Math.sin(t * 0.44);

      stage.rotation.set(-pointer.y * 0.13, pointer.x * 0.3 + drift * 0.17, 0, "YXZ");
      stage.position.set(pointer.x * 0.1, -pointer.y * 0.09 + drift * 5 / R, 0);

      // Шар: притяжение из скрипта страницы (--magnet-x/y) и парение 7 с, как у CSS-шара
      const style = sphere2d ? sphere2d.style : null;
      const mx = style ? parseFloat(style.getPropertyValue("--magnet-x")) || 0 : 0;
      const my = style ? parseFloat(style.getPropertyValue("--magnet-y")) || 0 : 0;
      const floatY = -14 * (0.5 - 0.5 * Math.cos(TAU * t / 7));
      const homeX = mx / R, homeY = -(my + floatY) / R;

      // Полёт к заголовку: по дуге, шар уменьшается, свет в нём гаснет,
      // а под конец в стекле проступают слова
      let away = 0, scale = 1, lensGain = 0;
      if (words) {
        steer();
        away = travel.t;
        if (away > 0 && aim()) {
          scale = 1 + (titleScale() - 1) * away;
          const bob = 3 * Math.sin(TAU * t / 5) / R; // над словами шар чуть покачивается
          ball.position.set(
            homeX + (travel.x - homeX) * away,
            homeY + (travel.y - homeY) * away + Math.sin(Math.PI * away) * 0.28 + bob * away, 0);
          lensGain = smooth(0.55, 0.97, away);
          focus(scale, lensGain * 0.95);
        } else {
          away = 0;
          ball.position.set(homeX, homeY, 0);
        }
        lens.visible = lensGain > 0.002;
      } else {
        ball.position.set(homeX, homeY, 0);
      }
      ball.scale.setScalar(scale);
      const dim = 1 - 0.72 * smooth(0.2, 0.9, away);

      const f = flare();
      coreMat.uniforms.uTime.value = t;
      coreMat.uniforms.uFlare.value = f;
      coreMat.uniforms.uDim.value = dim;
      glassMat.emissiveIntensity = f * 0.35;
      haloMat.uniforms.uFlare.value = f;
      haloMat.uniforms.uDim.value = dim;
      sparkMat.uniforms.uTime.value = t;
      sparkMat.uniforms.uFlare.value = f;
      for (const ring of rings) {
        ring.mat.uniforms.uAngle.value = t * TAU / 24 + ring.phase;
        ring.mat.uniforms.uGain.value = ring.gain * (1 - 0.4 * away); // орбиты без шара тускнеют
        ring.mat.uniforms.uFlare.value = f;
      }
      for (const star of stars) {
        const ring = rings[star.ring];
        const a = star.angle(t);
        tmp.set(ring.r * Math.cos(a), ring.r * Math.sin(a), 0).applyEuler(ring.mesh.rotation);
        star.mesh.position.copy(tmp);
        star.mesh.rotation.set(0.12, star.turn(drift), t * star.spin, "YXZ");
      }
      sparks.rotation.y = t * 0.05;

      // Каналы расходятся вдоль движения курсора и прокрутки (сдвиг за кадр)
      // и плавно сходятся обратно; радуга — не шире 5 пикселей в каждую сторону
      const k = 1 - Math.exp(-dt / 90);
      shift.x += (shift.mx * 0.18 - shift.x) * k;
      shift.y += (shift.my * 0.18 + (api.velocity || 0) * 0.12 - shift.y) * k;
      shift.mx = shift.my = 0;
      if (postOn) {
        const len = Math.hypot(shift.x, shift.y);
        const s = len > 5 ? 5 / len : 1;
        const px = renderer.getPixelRatio() * postOptions.aberration;
        const u = post.final.uniforms;
        u.uShift.value.set(shift.x * s * px, -shift.y * s * px);
        u.uLens.value = (0.4 + f * 3) * px;
        u.uBloom.value = (0.3 + f * 0.5) * postOptions.bloom;
      }
    }

    /* Цикл: рисуем, только пока сцену видно */
    let raf = 0, last = 0, visible = true, alive = true;
    function draw() {
      if (postOn) post.render(scene, camera);
      else renderer.render(scene, camera);
    }
    function frame(now) {
      raf = 0;
      if (!alive) return;
      const dt = last ? Math.min(now - last, 64) : 16.7;
      last = now;
      renderer.info.reset();
      stats.frames++;
      update(dt);
      draw();
      watch(now);
      schedule();
    }
    function schedule() {
      if (!raf && alive && visible && !document.hidden) raf = requestAnimationFrame(frame);
    }

    // Пост-обработка: включить или выключить (цвета свечений — под её режим)
    function setPost(on) {
      postOn = !!(on && post);
      haloMat.uniforms.uColor.value.copy(postOn ? haloColor.lin : haloColor.raw);
      sparkMat.uniforms.uColor.value.copy(postOn ? sparkColor.lin : sparkColor.raw);
      stats.post = postOn;
    }

    /* Скорость: если кадры не успевают, сцена упрощается по шагам —
       без сглаживания в пост-обработке, без пост-обработки, в меньшем
       разрешении — и только потом уступает место 2D. Если совсем
       медленно (реже ~25 кадров в секунду), все упрощения — сразу */
    const gaps = [];
    let prevNow = 0, warm = 0, span = 0, passes = 0, switching = false;
    function postOff() {
      // Шейдеры для рисования прямо на холст собираются заранее, без рывка
      switching = true;
      // Скрытые объекты не собираются: линзу на время сборки показываем
      const lensShown = lens && lens.visible;
      if (lens) lens.visible = true;
      const ready = renderer.compileAsync ? renderer.compileAsync(scene, camera) : Promise.resolve();
      if (lens) lens.visible = lensShown;
      ready.catch(() => {}).then(() => {
        switching = false;
        if (!alive) return;
        setPost(false);
        warm = 0;
      });
    }
    function lowRes() {
      dpr = 1;
      stats.dpr = dpr;
      layout();
      warm = 0;
    }
    // Шар над заголовком: холст в разы больше обычного, поэтому этот режим
    // меряется отдельно и упрощается сам — разрешением. Качество дома
    // решается только по кадрам дома, иначе тяжёлый вход над заголовком
    // навсегда отнимал бы пост-обработку и у обычного вида.
    const wideGaps = [];
    let wasWide = false, wideWarm = 0;
    function watchWide(gap) {
      if (!wasWide) { wasWide = true; wideWarm = 0; wideGaps.length = 0; }
      if (forced || switching || ++wideWarm < 10) return;
      wideGaps.push(gap);
      if (wideGaps.length < 24) return;
      wideGaps.sort((a, b) => a - b);
      const p50 = wideGaps[wideGaps.length >> 1];
      wideGaps.length = 0;
      // Половина кадров реже ~45 в секунду — плотность пикселей ниже, не
      // меньше 0,6. Сразу на нужную долю (время кадра растёт с числом
      // пикселей): каждая смена размера холста — заметная пауза
      if (p50 > 22 && dpr * wideScale > 0.61) {
        wideScale = Math.max(0.6 / dpr, wideScale * Math.min(0.85, Math.sqrt(15 / p50)));
        stats.wideScale = +wideScale.toFixed(2);
        layout();
        wideWarm = 0;
      }
    }
    function watch(now) {
      const gap = prevNow ? now - prevNow : 0;
      prevNow = now;
      // Пауза дольше секунды — не медленный кадр, а, например, переключение вкладки
      if (!gap || gap > 1000) return;
      if (root.classList.contains("is-loading") || document.hidden) return;
      if (wide) { watchWide(gap); return; }
      if (wasWide) { wasWide = false; warm = 0; } // после возвращения домой кадры неровные
      if (forced || passes >= 2 || switching) return;
      if (++warm < 20) return; // после запуска и после каждого шага первые кадры неровные
      gaps.push(gap);
      span += gap;
      if (span < 2000 || gaps.length < 30) return; // окно — 2 секунды, не меньше 30 кадров
      gaps.sort((a, b) => a - b);
      const p50 = gaps[gaps.length >> 1];
      const p75 = gaps[Math.floor(gaps.length * 0.75)];
      stats.median = p50;
      gaps.length = 0;
      span = 0;
      const judder = p75 > 21; // пропущен каждый четвёртый кадр и чаще (меньше ~48 в секунду)
      const slow = p50 > 25;   // половина кадров реже ~40 в секунду
      const crawl = p50 > 40;  // реже ~25 в секунду
      if (crawl && (postOn || dpr > 1)) {
        if (dpr > 1) lowRes();
        if (postOn) postOff();
        return;
      }
      if (postOn && judder && post.msaa) {
        msaaAllowed = false;
        post.setMSAA(false);
        stats.msaa = false;
        warm = 0;
        return;
      }
      if (postOn && judder) { postOff(); return; }
      // Без пост-обработки редкие рывки терпимы; разрешение и 2D — только если медленно
      if (!slow) { passes++; return; }
      if (dpr > 1) { lowRes(); return; }
      fail("slow");
    }

    function dispose() {
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
      envTarget.dispose();
      if (post) post.dispose();
      renderer.dispose();
    }

    function fail(reason) {
      if (!alive) return;
      alive = false;
      cancelAnimationFrame(raf);
      art.classList.remove("is-3d", "is-3d-only");
      if (api.hero) api.hero.mode = "2d";
      art.dispatchEvent(new CustomEvent("violet:scene", { detail: { mode: "2d", reason } }));
      console.info("Violet: 3D-сцена выключена (" + reason + "), остаётся 2D.");
      settle();
      setTimeout(() => { dispose(); canvas.remove(); }, 1300);
    }

    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); fail("context"); });
    // Сцену видно, пока виден контейнер, а с заголовком — их общий блок
    let zone = art;
    if (words) while (zone.parentElement && !zone.contains(title)) zone = zone.parentElement;
    new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1].isIntersecting;
      last = prevNow = 0;
      schedule();
    }).observe(zone);
    document.addEventListener("visibilitychange", () => { last = prevNow = 0; schedule(); });
    const resized = new ResizeObserver(() => {
      if (!alive || !layout()) return;
      if (!raf) draw();
    });
    resized.observe(art);
    if (words) resized.observe(title);

    api.hero = { THREE: T, renderer, scene, camera, mode: "3d", stats, post, setPost, travel };

    /* Запуск: шейдеры собираются заранее, потом 3D плавно сменяет 2D */
    setPost(true);
    layout();
    timing.built = ms();
    let compiled;
    if (renderer.compileAsync) {
      // С пост-обработкой сцена рисуется в текстуру, а не на холст, —
      // её шейдеры собираются в варианте для текстуры
      if (postOn) renderer.setRenderTarget(post.sceneRT);
      const sceneReady = renderer.compileAsync(scene, camera);
      renderer.setRenderTarget(null);
      compiled = Promise.all([sceneReady, postOn ? post.compile() : null]);
    } else {
      compiled = Promise.resolve(renderer.compile(scene, camera));
    }
    compiled.then(() => {
      if (!alive) return;
      timing.compiled = ms();
      update(0);
      draw();
      // Если шейдеры пост-обработки не собрались на этой видеокарте — без неё
      if (postOn && !post.ok()) {
        console.info("Violet: пост-обработка недоступна, сцена без неё.");
        setPost(false);
        draw();
      }
      requestAnimationFrame(() => {
        if (!alive) return;
        timing.shown = ms();
        art.classList.add("is-3d");
        setTimeout(() => { if (alive) art.classList.add("is-3d-only"); }, 1200);
        art.dispatchEvent(new CustomEvent("violet:scene", { detail: { mode: "3d" } }));
        settle();
        schedule();
      });
    }).catch((error) => {
      console.info("Violet: 3D-сцена не собралась.", error && error.message);
      fail("compile");
    });
  }

  shared.three3d.shaders = { CORE_VS, CORE_FS, SPARK_VS, SPARK_FS };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
