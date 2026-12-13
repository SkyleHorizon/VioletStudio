/* ================================================================
   VIOLET WORLD 3D — «Мир»: проекты на орбите вокруг света.

   В разделе проектов появляется кнопка «Открыть мир». Она открывает
   окно на весь экран: в центре светится шар Violet, вокруг него по
   орбите плывут обложки проектов — те же, что в ленте, перерисованные
   для 3D. Ближняя к зрителю обложка — текущая: внизу её название,
   направление и номер. Орбиту можно тянуть мышью или пальцем, крутить
   колесом, листать стрелками ← → и кнопками с названиями внизу; щелчок
   по дальней обложке подвозит её вперёд. При быстром движении обложки
   чуть изгибаются и отклоняются. Escape или «Закрыть» закрывают окно.

   Лента проектов на странице не меняется: она остаётся для клавиатуры,
   экранных читалок и устройств без 3D. Кнопки нет, если 3D недоступно
   (те же условия, что у сцены первого экрана, — проверку и Three.js
   даёт hero3d.js), а если 3D сломалось уже в окне (видеокарта сбросила
   контекст), окно закрывается и кнопка пропадает.

   Обложки рисуются на Canvas 2D по их CSS (фон, фигуры, подписи из
   разметки): если обложка меняется в CSS, её надо поменять и здесь,
   в PAINTERS. Обложка без своего рисунка получит фон и подписи.

   Подключение: после hero3d.js, вместе со стилями css/world.css.
   Настройки — window.VIOLET_MOTION.world:
     cards   карточки проектов (по умолчанию "#portfolio .work-card")
     place   перед каким элементом поставить кнопку (по умолчанию ".works-nav")
     label   надпись на кнопке ("Открыть мир")
     short   она же на узком экране ("Мир")
     title   название окна ("Мир проектов")
   Курсор над орбитой: в labels — [".world-stage", "Тянуть", "view"].
   Для проверки: window.VioletMotion.world = { open, close, goTo, state }.
   ================================================================ */
(function () {
  const TAU = Math.PI * 2;
  const root = document.documentElement;
  const REF = 380; // ширина обложки (CSS-пиксели), под которую заданы её размеры в CSS
  const mod = (n, m) => ((n % m) + m) % m;
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(2 - 2 * p, 3) / 2);
  const easeOut = (p) => 1 - Math.pow(1 - p, 3);

  /* ---------- Обложки на Canvas 2D ---------- */

  // Градиенты в смысле CSS: угол — 0deg вверх, по часовой; линия проходит через центр рамки
  function linear(ctx, deg, x, y, w, h, list) {
    const a = deg * Math.PI / 180, dx = Math.sin(a), dy = -Math.cos(a);
    const len = Math.abs(w * dx) + Math.abs(h * dy);
    const cx = x + w / 2, cy = y + h / 2;
    const g = ctx.createLinearGradient(cx - dx * len / 2, cy - dy * len / 2, cx + dx * len / 2, cy + dy * len / 2);
    for (const [at, c] of list) g.addColorStop(at, c);
    return g;
  }
  // radial-gradient(circle at px py, …) до дальнего угла рамки
  function circleIn(ctx, x, y, w, h, px, py, list) {
    const cx = x + w * px, cy = y + h * py;
    const r = Math.hypot(Math.max(px, 1 - px) * w, Math.max(py, 1 - py) * h);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    for (const [at, c] of list) g.addColorStop(at, c);
    return g;
  }
  // radial-gradient(ellipse at px py, цвет, transparent end) на весь холст
  function ellipseGlow(ctx, W, H, px, py, color, end) {
    const ax = Math.min(px, 1 - px) * W, ay = Math.min(py, 1 - py) * H;
    const k = Math.hypot(Math.max(px, 1 - px) * W / ax, Math.max(py, 1 - py) * H / ay);
    const rx = ax * k, ry = ay * k;
    ctx.save();
    ctx.translate(W * px, H * py);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, color);
    g.addColorStop(end, color.slice(0, 7) + "00"); // прозрачный того же цвета, без потемнения
    ctx.fillStyle = g;
    ctx.fillRect(-W * px, -H * py * rx / ry, W, H * rx / ry);
    ctx.restore();
  }
  // Прямоугольник со скруглениями [левый верхний, правый верхний, правый нижний, левый нижний]
  function rounded(ctx, x, y, w, h, r) {
    const [a, b, c, d] = r.map((v) => Math.min(v, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + a, y);
    ctx.arcTo(x + w, y, x + w, y + h, b);
    ctx.arcTo(x + w, y + h, x, y + h, c);
    ctx.arcTo(x, y + h, x, y, d);
    ctx.arcTo(x, y, x + w, y, a);
    ctx.closePath();
  }
  // Рамка элемента с transform вокруг её центра
  function inBox(ctx, x, y, w, h, transform, draw) {
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    transform();
    ctx.translate(-w / 2, -h / 2);
    draw(w, h);
    ctx.restore();
  }
  const deg = (d) => d * Math.PI / 180;

  // Фон и фигуры каждой обложки — по css/home.css (.cover-…)
  const PAINTERS = {
    orbita(ctx, W, H, s) {
      ctx.fillStyle = "#24103d";
      ctx.fillRect(0, 0, W, H);
      ellipseGlow(ctx, W, H, 0.7, 0.2, "#a963df60", 0.65);
      const d = 0.57 * W, x = 0.26 * W, y = 0.18 * H;
      ctx.save();
      ctx.shadowColor = "#ae63e52b";
      ctx.shadowBlur = 45 * s;
      ctx.fillStyle = circleIn(ctx, x, y, d, d, 0.3, 0.25,
        [[0, "#f4d9ff"], [0.23, "#b171e1"], [0.53, "#653199"], [0.8, "#220d3e"]]);
      ctx.beginPath();
      ctx.arc(x + d / 2, y + d / 2, d / 2, 0, TAU);
      ctx.fill();
      ctx.restore();
      inBox(ctx, 0.09 * W, 0.3 * H, 0.86 * W, 0.23 * H, () => ctx.rotate(deg(-32)), (w, h) => {
        ctx.shadowColor = "#cd99ff20";
        ctx.shadowBlur = 16 * s;
        ctx.strokeStyle = "#dcb3ff85";
        ctx.lineWidth = 2 * s;
        ctx.beginPath();
        ctx.ellipse(w / 2, h / 2, w / 2 - s, h / 2 - s, 0, 0, TAU);
        ctx.stroke();
      });
    },
    forma(ctx, W, H, s) {
      ctx.fillStyle = linear(ctx, 135, 0, 0, W, H, [[0, "#eadcf3"], [1, "#b99bd7"]]);
      ctx.fillRect(0, 0, W, H);
      const w = 0.5 * W, h = 0.57 * H, r = 100 * s;
      inBox(ctx, 0.19 * W, 0.13 * H, w, h, () => ctx.rotate(deg(34)), () => {
        ctx.shadowColor = "#4c226832";
        ctx.shadowBlur = 30 * s;
        // Тень задана в координатах страницы, а фигура повёрнута
        ctx.shadowOffsetX = 15 * s;
        ctx.shadowOffsetY = 15 * s;
        ctx.fillStyle = linear(ctx, 110, 0, 0, w, h, [[0, "#ad78d7"], [1, "#5a288b"]]);
        rounded(ctx, 0, 0, w, h, [r, r, r, r]);
        ctx.fill();
      });
      inBox(ctx, W - 0.13 * W - w, 0.19 * H, w, h, () => ctx.rotate(deg(-34)), () => {
        rounded(ctx, 0, 0, w, h, [r, r, r, r]);
        ctx.save();
        ctx.clip();
        // Матовое стекло: размытая копия того, что под фигурой
        if ("filter" in ctx) {
          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.filter = `blur(${8 * s}px)`;
          ctx.drawImage(ctx.canvas, 0, 0);
          ctx.restore();
        }
        ctx.fillStyle = linear(ctx, 120, 0, 0, w, h, [[0, "#ffffff75"], [1, "#d9b7ed15"]]);
        ctx.fill();
        ctx.restore();
        ctx.strokeStyle = "#ffffffa6";
        ctx.lineWidth = s;
        rounded(ctx, s / 2, s / 2, w - s, h - s, [r, r, r, r]);
        ctx.stroke();
      });
    },
    pulse(ctx, W, H, s) {
      ctx.fillStyle = linear(ctx, 145, 0, 0, W, H, [[0, "#291039"], [1, "#110c20"]]);
      ctx.fillRect(0, 0, W, H);
      ellipseGlow(ctx, W, H, 0.5, 0.35, "#a333cb60", 0.65);
      const d = 0.82 * W, x = 0.09 * W, y = 0.09 * H;
      // Кольца каждые 22 пикселя; наклон в CSS (rotateX 35°, rotateY −20°) — сжатием
      inBox(ctx, x, y, d, d, () => ctx.scale(Math.cos(deg(20)), Math.cos(deg(35))), () => {
        ctx.save();
        ctx.shadowColor = "#a63bea1a";
        ctx.shadowBlur = 45 * s;
        ctx.fillStyle = "#a63bea08";
        ctx.beginPath();
        ctx.arc(d / 2, d / 2, d / 2, 0, TAU);
        ctx.fill();
        ctx.restore();
        ctx.strokeStyle = "#d887ff85";
        ctx.lineWidth = s;
        for (let r = 11.5 * s; r < d / 2; r += 22 * s) {
          ctx.beginPath();
          ctx.arc(d / 2, d / 2, r, 0, TAU);
          ctx.stroke();
        }
      });
    },
    prisma(ctx, W, H, s) {
      ctx.fillStyle = circleIn(ctx, 0, 0, W, H, 0.58, 0.41, [[0, "#734689"], [0.66, "#201535"]]);
      ctx.fillRect(0, 0, W, H);
      const d = 0.57 * W;
      inBox(ctx, 0.215 * W, 0.17 * H, d, d, () => ctx.rotate(deg(30)), () => {
        ctx.beginPath();
        [[0.5, 0], [0.95, 0.25], [0.95, 0.75], [0.5, 1], [0.05, 0.75], [0.05, 0.25]]
          .forEach(([px, py], i) => (i ? ctx.lineTo(px * d, py * d) : ctx.moveTo(px * d, py * d)));
        ctx.closePath();
        ctx.fillStyle = linear(ctx, 125, 0, 0, d, d, [[0, "#ffffff"], [0.24, "#c793ff"], [0.497, "#5533af"],
          [0.5, "#f7d5ff"], [0.69, "#a574ef"], [1, "#361d75"]]);
        ctx.fill();
      });
    },
    bloom(ctx, W, H, s) {
      ctx.fillStyle = linear(ctx, 145, 0, 0, W, H, [[0, "#ffe1ec"], [1, "#c5a0e7"]]);
      ctx.fillRect(0, 0, W, H);
      const d = 0.57 * W;
      const petal = (turn, alpha, border) => inBox(ctx, 0.215 * W, 0.17 * H, d, d,
        () => { ctx.rotate(deg(45 + turn)); ctx.scale(0.82, 0.82); }, () => {
          ctx.globalAlpha = alpha;
          const big = d / 2, small = d * 0.12;
          rounded(ctx, 0, 0, d, d, [big, small, big, small]);
          ctx.fillStyle = circleIn(ctx, 0, 0, d, d, 0.5, 0.5,
            [[0, "#fff6e9"], [0.25, "#ed9bdd"], [0.58, "#862da5"], [1, "#632178"]]);
          ctx.fill();
          if (border) {
            ctx.strokeStyle = "#ffe6ff";
            ctx.lineWidth = s / 0.82;
            ctx.stroke();
          }
        });
      petal(0, 1, false);
      petal(90, 0.83, true);
    },
    axis(ctx, W, H, s) {
      ctx.fillStyle = linear(ctx, 150, 0, 0, W, H, [[0, "#504b98"], [0.74, "#171333"], [1, "#171333"]]);
      ctx.fillRect(0, 0, W, H);
      const d = 0.57 * W;
      inBox(ctx, 0.215 * W, 0.17 * H, d, d, () => { ctx.transform(1, Math.tan(deg(-22)), 0, 1, 0, 0); ctx.scale(0.9, 0.9); }, () => {
        ctx.save();
        ctx.shadowColor = "#10073388";
        ctx.shadowBlur = 35 * s;
        ctx.shadowOffsetX = 12 * s;
        ctx.shadowOffsetY = 16 * s;
        ctx.fillStyle = "#151034";
        ctx.fillRect(0, 0, d, d);
        ctx.restore();
        // repeating-linear-gradient(90deg, …) с периодом 14% ширины
        const p = 0.14 * d;
        for (let x0 = 0; x0 < d; x0 += p) {
          const g = ctx.createLinearGradient(x0, 0, x0 + p, 0);
          g.addColorStop(0, "#e0d7ff");
          g.addColorStop(8 / 14, "#8877dc");
          g.addColorStop(8 / 14, "#332075");
          g.addColorStop(1, "#151034");
          ctx.fillStyle = g;
          ctx.fillRect(x0, 0, Math.min(p, d - x0) + 0.5, d);
        }
      });
    },
  };

  // Текст с разрядкой (letterSpacing есть не во всех браузерах)
  function text(ctx, str, x, y, spacing) {
    if ("letterSpacing" in ctx) {
      ctx.letterSpacing = spacing + "px";
      ctx.fillText(str, x, y);
      ctx.letterSpacing = "0px";
      return;
    }
    for (const ch of str) {
      ctx.fillText(ch, x, y);
      x += ctx.measureText(ch).width + spacing;
    }
  }

  function paintCover(project, W) {
    const H = Math.round(W * 1.08);
    const cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext("2d");
    const s = W / REF;
    const painter = PAINTERS[project.kind];
    if (painter) painter(ctx, W, H, s);
    else {
      ctx.fillStyle = project.background || "#24103d";
      ctx.fillRect(0, 0, W, H);
    }
    // Подписи — как в .cover-tag, .cover-title, .cover-caption
    const t = project.texts;
    ctx.fillStyle = project.color;
    ctx.textBaseline = "top";
    ctx.globalAlpha = 0.75;
    ctx.font = `${t.tag.weight} ${14 * s}px ${t.tag.family}`;
    text(ctx, t.tag.text, 22 * s, 22 * s, 2 * s);
    ctx.globalAlpha = 1;
    ctx.textBaseline = "bottom";
    ctx.font = `${t.title.weight} ${58 * s}px ${t.title.family}`;
    text(ctx, t.title.text, 22 * s, H - 41 * s, -3 * s);
    ctx.font = `${t.caption.weight} ${14 * s}px ${t.caption.family}`;
    text(ctx, t.caption.text, 24 * s, H - 21 * s, 1.6 * s);
    return cv;
  }

  // Всё, что нужно о проекте, — из его карточки на странице
  function readProject(card) {
    const cover = card.querySelector(".work-cover");
    const pick = (sel) => {
      const el = cover && cover.querySelector(sel);
      const cs = el ? getComputedStyle(el) : null;
      return {
        text: el ? el.textContent.trim() : "",
        weight: cs ? cs.fontWeight : "400",
        family: cs ? cs.fontFamily : "Manrope, Arial, sans-serif",
      };
    };
    const kind = cover ? ([...cover.classList].find((c) => c.startsWith("cover-")) || "").slice(6) : "";
    const cs = cover ? getComputedStyle(cover) : null;
    return {
      card, kind,
      name: (card.querySelector(".work-name") || {}).textContent || "",
      category: (card.querySelector(".work-category") || {}).textContent || "",
      tags: (card.dataset.tags || "").split(",").map((t) => t.trim()).filter(Boolean),
      color: cs ? cs.color : "#ffffff",
      background: cs && cs.backgroundColor !== "rgba(0, 0, 0, 0)" ? cs.backgroundColor : null,
      texts: { tag: pick(".cover-tag"), title: pick(".cover-title"), caption: pick(".cover-caption") },
    };
  }

  /* ---------- Шейдеры ---------- */

  // Обложка: чуть изгибается при движении, углы скруглены, дальние темнее
  const CARD_VS = /* glsl */ `
    uniform float uBend;
    varying vec2 vUv;
    void main() {
      vUv = uv;
      vec3 p = position;
      p.z -= uBend * p.x * p.x;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }`;
  const CARD_FS = /* glsl */ `
    uniform sampler2D tCover;
    uniform vec2 uSize;     // размер обложки
    uniform float uRadius;  // скругление углов
    uniform float uFade;    // 1 — ближняя, меньше — дальние
    uniform float uFocus;   // 1 — текущая (светлая кромка)
    uniform float uShow;    // проявление при открытии
    varying vec2 vUv;
    float box(vec2 p, vec2 b, float r) {
      vec2 q = abs(p) - b + r;
      return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
    }
    void main() {
      vec2 p = (vUv - 0.5) * uSize;
      float d = box(p, uSize * 0.5, uRadius);
      float aa = fwidth(d);
      float a = 1.0 - smoothstep(-aa, aa, d);
      vec3 col = texture2D(tCover, vUv).rgb * uFade;
      float rim = 1.0 - smoothstep(0.0, 0.012 * uSize.x, -d);
      col += vec3(0.85, 0.7, 1.0) * rim * (0.12 + 0.5 * uFocus);
      gl_FragColor = vec4(col, a * uShow);
      #include <colorspace_fragment>
    }`;

  // Ореол вокруг света
  const GLOW_VS = /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`;
  const GLOW_FS = /* glsl */ `
    uniform vec3 uColor;
    uniform float uPower;
    varying vec2 vUv;
    void main() {
      float r = length(vUv - 0.5) * 4.0;          // в единицах сцены (плоскость 4×4)
      float d = max(r - 0.6, 0.0) / 0.55;
      float a = exp(-d * d) * 0.42 * uPower;
      gl_FragColor = vec4(uColor * a, a);
    }`;

  /* ---------- Сцена ---------- */
  function buildWorld(T, { host, projects, shaders, onChange, onLost }) {
    const canvas = document.createElement("canvas");
    canvas.className = "world-canvas";
    canvas.setAttribute("aria-hidden", "true");
    const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
    host.append(canvas);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = T.NeutralToneMapping !== undefined ? T.NeutralToneMapping : T.ACESFilmicToneMapping;
    const coarse = matchMedia("(pointer: coarse)").matches;
    let dpr = Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 1.75);
    renderer.setPixelRatio(dpr);

    const lin = (hex) => new T.Color(hex);
    const raw = (hex) => new T.Color(hex).convertLinearToSRGB(); // для свечений: цвет как есть
    const scene = new T.Scene();
    const FOV = 34;
    const camera = new T.PerspectiveCamera(FOV, 1, 0.1, 100);
    const tanHalf = Math.tan(deg(FOV) / 2);

    /* Свет в центре: тот же, что внутри шара первого экрана */
    const coreMat = new T.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uFlare: { value: 0 }, uDim: { value: 1 },
        uStops: { value: ["#fff3ff", "#e8bcff", "#b877f0", "#7936ca", "#351064", "#160827"].map(lin) },
      },
      vertexShader: shaders.CORE_VS,
      fragmentShader: shaders.CORE_FS,
    });
    const core = new T.Mesh(new T.SphereGeometry(0.62, 64, 48), coreMat);
    scene.add(core);
    const glowMat = new T.ShaderMaterial({
      uniforms: { uColor: { value: raw("#9a43ef") }, uPower: { value: 1 } },
      vertexShader: GLOW_VS, fragmentShader: GLOW_FS,
      transparent: true, depthWrite: false, premultipliedAlpha: true, blending: T.AdditiveBlending,
    });
    const glow = new T.Mesh(new T.PlaneGeometry(4, 4), glowMat);
    scene.add(glow);

    /* Искры вокруг */
    const COUNT = coarse ? 110 : 180;
    const sparkPos = new Float32Array(COUNT * 3), sparkSeed = new Float32Array(COUNT), sparkSize = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) {
      const u = Math.random() * 2 - 1, phi = Math.random() * TAU, rad = 1.4 + Math.pow(Math.random(), 0.7) * 8;
      const k = Math.sqrt(1 - u * u);
      sparkPos.set([rad * k * Math.cos(phi), rad * u * 0.55, rad * k * Math.sin(phi) - 1.5], i * 3);
      sparkSeed[i] = Math.random();
      sparkSize[i] = 2 + Math.random() * 4;
    }
    const sparkGeo = new T.BufferGeometry();
    sparkGeo.setAttribute("position", new T.BufferAttribute(sparkPos, 3));
    sparkGeo.setAttribute("aSeed", new T.BufferAttribute(sparkSeed, 1));
    sparkGeo.setAttribute("aSize", new T.BufferAttribute(sparkSize, 1));
    const sparkMat = new T.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uFlare: { value: 0 }, uPx: { value: dpr }, uColor: { value: raw("#f3e2ff") } },
      vertexShader: shaders.SPARK_VS, fragmentShader: shaders.SPARK_FS,
      transparent: true, depthWrite: false, premultipliedAlpha: true, blending: T.AdditiveBlending,
    });
    const sparks = new T.Points(sparkGeo, sparkMat);
    scene.add(sparks);

    /* Орбита: обложки едут по эллипсу, дальняя сторона приподнята */
    const N = projects.length;
    const STEP = TAU / N;
    const RX = N > 4 ? 3.1 : 2.6, RZ = N > 4 ? 2.6 : 2.2;
    const CW = 1.5, CH = CW * 1.08;
    const ring = new T.Group();
    ring.rotation.x = 0.16;
    scene.add(ring);
    const orbitLine = (rx, rz, color, opacity) => {
      const pts = Array.from({ length: 256 }, (_, i) => new T.Vector3(Math.sin(i / 256 * TAU) * rx, 0, Math.cos(i / 256 * TAU) * rz));
      const line = new T.LineLoop(new T.BufferGeometry().setFromPoints(pts),
        new T.LineBasicMaterial({ color: lin(color), transparent: true, opacity, depthWrite: false }));
      return line;
    };
    ring.add(orbitLine(RX, RZ, "#c298ff", 0.3));
    const outer = orbitLine(RX * 1.45, RZ * 1.45, "#82ded8", 0.12);
    outer.rotation.z = -0.22;
    ring.add(outer);

    const cardGeo = new T.PlaneGeometry(CW, CH, 24, 1);
    const cards = projects.map((project, i) => {
      const mat = new T.ShaderMaterial({
        uniforms: {
          tCover: { value: null }, uSize: { value: new T.Vector2(CW, CH) }, uRadius: { value: CW * 18 / REF },
          uFade: { value: 1 }, uFocus: { value: 0 }, uShow: { value: 0 }, uBend: { value: 0 },
        },
        vertexShader: CARD_VS, fragmentShader: CARD_FS,
        transparent: true, side: T.DoubleSide,
      });
      const mesh = new T.Mesh(cardGeo, mat);
      mesh.userData.index = i;
      ring.add(mesh);
      return { mesh, mat };
    });

    // Обложки рисуются, когда загружен шрифт
    const texW = dpr >= 1.5 ? 900 : 640;
    const ready = (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => {
      cards.forEach((c, i) => {
        const tex = new T.CanvasTexture(paintCover(projects[i], texW));
        tex.colorSpace = T.SRGBColorSpace;
        tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
        c.mat.uniforms.tCover.value = tex;
      });
      return renderer.compileAsync ? renderer.compileAsync(scene, camera) : renderer.compile(scene, camera);
    });

    /* Размер: ближняя обложка — меньше половины высоты экрана и не шире
       ~2/3 ширины; центр кадра чуть выше середины: внизу подписи */
    let W = 1, H = 1;
    function layout() {
      W = host.clientWidth;
      H = host.clientHeight;
      if (!W || !H) return;
      renderer.setSize(W, H, false);
      camera.aspect = W / H;
      const byH = CH / (0.47 * 2 * tanHalf);
      const byW = CW / (0.66 * 2 * tanHalf * camera.aspect);
      const dist = Math.max(byH, byW);
      camera.userData.z = RZ + dist;
      camera.setViewOffset(W, H, 0, H * (W < 700 ? 0.1 : 0.07), W, H);
      camera.updateProjectionMatrix();
      sparkMat.uniforms.uPx.value = renderer.getPixelRatio();
    }
    layout();
    new ResizeObserver(layout).observe(host);

    /* Движение: pos — где орбита (номер проекта, дробный), target — куда едет */
    const state = { pos: 0, target: 0, vel: 0, current: 0, shown: 0 };
    let dragging = null, wheelSnap = 0, lastNotch = 0;
    function goTo(i, instant) {
      state.target = i + N * Math.round((state.target - i) / N); // ближайший путь по кругу
      if (instant) state.pos = state.target;
    }
    const step = (d) => goTo(mod(Math.round(state.target) + d, N));

    const ray = new T.Raycaster();
    const ndc = new T.Vector2();
    host.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      dragging = { id: e.pointerId, x: e.clientX, y: e.clientY, pos: state.pos, t: e.timeStamp, v: 0, moved: false };
      state.target = state.pos;
    });
    host.addEventListener("pointermove", (e) => {
      if (!dragging || e.pointerId !== dragging.id) return;
      const dx = e.clientX - dragging.x;
      if (!dragging.moved && Math.hypot(dx, e.clientY - dragging.y) < 6) return;
      if (!dragging.moved) {
        dragging.moved = true;
        host.setPointerCapture?.(e.pointerId);
        host.classList.add("is-dragging");
      }
      const next = dragging.pos - dx / Math.max(W * 0.42, 240);
      const dt = Math.max(1, e.timeStamp - dragging.t);
      dragging.v = dragging.v * 0.6 + (next - state.pos) / dt * 0.4;
      dragging.t = e.timeStamp;
      state.pos = state.target = next;
    });
    const release = (e) => {
      if (!dragging || e.pointerId !== dragging.id) return;
      const d = dragging;
      dragging = null;
      host.classList.remove("is-dragging");
      if (d.moved) {
        // Куда орбита доехала бы по инерции — к ближайшей обложке
        state.target = Math.round(state.pos + clamp(d.v * 260, -2, 2));
        return;
      }
      if (e.type !== "pointerup") return;
      // Щелчок: дальняя обложка подъезжает вперёд
      const r = host.getBoundingClientRect();
      ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(cards.map((c) => c.mesh))[0];
      if (hit) goTo(hit.object.userData.index);
    };
    host.addEventListener("pointerup", release);
    host.addEventListener("pointercancel", release);
    host.addEventListener("wheel", (e) => {
      e.preventDefault(); // страница под окном стоит
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (!d) return;
      // Колесо мыши — по одной обложке за щелчок; тачпад — плавно, потом доводка
      if (e.deltaMode !== 0 || Math.abs(d) >= 50) {
        if (e.timeStamp - lastNotch > 280) { step(Math.sign(d)); lastNotch = e.timeStamp; }
        return;
      }
      state.target += d / 650;
      clearTimeout(wheelSnap);
      wheelSnap = setTimeout(() => { state.target = Math.round(state.target); }, 160);
    }, { passive: false });

    /* Кадр */
    const camPos = new T.Vector3();
    let elapsed = 0, opened = 0, last = 0, raf = 0, running = false, alive = true, prev = 0;
    const gaps = [];
    function frame(now) {
      raf = 0;
      if (!running || !alive) return;
      const dt = last ? Math.min(now - last, 64) : 16.7;
      last = now;
      elapsed += dt;
      const t = elapsed / 1000;

      if (!dragging) {
        const before = state.pos;
        state.pos += (state.target - state.pos) * (1 - Math.exp(-dt / 170));
        state.vel = state.vel * 0.7 + (state.pos - before) / dt * 0.3;
      } else {
        state.vel = state.vel * 0.7 + dragging.v * 0.3;
      }
      const current = mod(Math.round(state.pos), N);
      if (current !== state.current) { state.current = current; onChange(current); }

      // Проявление при открытии: камера подлетает, обложки расходятся по орбите
      const intro = (now - opened) / 1000;
      state.shown = ease(clamp(intro / 1.3, 0, 1));
      layoutCamera(1 - state.shown);
      const swing = clamp(state.vel * 260, -0.5, 0.5);
      ring.rotation.y = Math.sin(t * 0.21) * 0.03;
      cards.forEach((c, i) => {
        const e = easeOut(clamp((intro - 0.15 - 0.08 * mod(i - state.current, N)) / 0.9, 0, 1));
        const a = (i - state.pos) * STEP;
        const spread = 0.2 + 0.8 * e;
        const m = c.mesh;
        m.position.set(Math.sin(a) * RX * spread, 0.05 * Math.sin(t * 0.8 + i), Math.cos(a) * RZ * spread);
        m.lookAt(camPos);
        m.rotateY(-swing * 0.6);
        const front = 0.5 + 0.5 * Math.cos(a);
        m.scale.setScalar((0.86 + 0.14 * Math.pow(front, 3)) * (0.6 + 0.4 * e));
        const u = c.mat.uniforms;
        u.uFade.value = 0.32 + 0.68 * Math.pow(front, 1.6);
        u.uFocus.value = Math.pow(Math.max(Math.cos(a), 0), 12);
        u.uShow.value = e;
        u.uBend.value = swing * 0.5;
      });
      coreMat.uniforms.uTime.value = t;
      sparkMat.uniforms.uTime.value = t;
      sparks.rotation.y = t * 0.02 + state.pos * 0.05;
      glow.quaternion.copy(camera.quaternion);
      glowMat.uniforms.uPower.value = 0.85 + 0.15 * Math.sin(t * 1.3);
      core.scale.setScalar(1 + 0.025 * Math.sin(t * 1.1));
      renderer.render(scene, camera);
      watch(now);
      raf = requestAnimationFrame(frame);
    }
    function layoutCamera(away) {
      const z = (camera.userData.z || 8) + away * 7;
      camera.position.set(0, 0.45 + away * 1.5, z);
      camera.lookAt(0, -0.12, 0);
      camPos.copy(camera.position);
    }
    // Если кадры не успевают — меньше пикселей
    function watch(now) {
      const gap = prev ? now - prev : 0;
      prev = now;
      if (dpr <= 1 || !gap || gap > 500 || now - opened < 1600) return;
      gaps.push(gap);
      if (gaps.length < 90) return;
      gaps.sort((a, b) => a - b);
      const median = gaps[gaps.length >> 1];
      gaps.length = 0;
      if (median > 24) {
        dpr = 1;
        renderer.setPixelRatio(1);
        layout();
      }
    }

    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      alive = false;
      onLost();
    });

    return {
      ready, state, goTo, step,
      start() {
        if (!alive) return;
        running = true;
        opened = performance.now();
        last = prev = 0;
        gaps.length = 0;
        if (!raf) raf = requestAnimationFrame(frame);
      },
      stop() {
        running = false;
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
      },
      pause(on) {
        if (on) { if (raf) cancelAnimationFrame(raf); raf = 0; }
        else if (running && !raf) { last = prev = 0; raf = requestAnimationFrame(frame); }
      },
      dispose() {
        this.stop();
        scene.traverse((o) => {
          if (o.geometry) o.geometry.dispose();
          if (o.material) {
            if (o.material.uniforms && o.material.uniforms.tCover && o.material.uniforms.tCover.value) o.material.uniforms.tCover.value.dispose();
            o.material.dispose();
          }
        });
        renderer.dispose();
        canvas.remove();
      },
    };
  }

  /* ---------- Кнопка и окно ---------- */
  function start() {
    const CONFIG = window.VIOLET_MOTION || {};
    const opts = CONFIG.world;
    if (!opts) return;
    const api = window.VioletMotion || {};
    const three = api.three3d;
    if (!three || !three.shaders || !three.allowed()) return; // без 3D остаётся лента
    const cards = [...document.querySelectorAll(opts.cards || "#portfolio .work-card")];
    const place = document.querySelector(opts.place || ".works-nav");
    if (cards.length < 2 || !place) return;
    const projects = cards.map(readProject);
    const N = projects.length;
    const pad = (n) => String(n).padStart(2, "0");
    const title = opts.title || "Мир проектов";
    const coarse = matchMedia("(pointer: coarse)").matches;

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "world-toggle";
    toggle.setAttribute("aria-haspopup", "dialog");
    toggle.setAttribute("aria-expanded", "false");
    // На узком экране видна короткая надпись, читалкам — полная (aria-label)
    toggle.innerHTML = '<span class="world-toggle-spark" aria-hidden="true">✦</span>'
      + '<span class="world-toggle-long" aria-hidden="true"></span><span class="world-toggle-short" aria-hidden="true"></span>';
    toggle.setAttribute("aria-label", opts.label || "Открыть мир");
    toggle.querySelector(".world-toggle-long").textContent = opts.label || "Открыть мир";
    toggle.querySelector(".world-toggle-short").textContent = opts.short || "Мир";
    place.before(toggle);

    const panel = document.createElement("div");
    panel.className = "world";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-label", title);
    panel.innerHTML = `
      <div class="world-stage"></div>
      <p class="world-loading" aria-hidden="true">Мир собирается…</p>
      <div class="world-head">
        <p class="world-title"><span class="world-title-text"></span> <span class="world-title-num"></span></p>
        <button type="button" class="world-close" aria-label="Закрыть"><span>Закрыть</span><i aria-hidden="true"></i></button>
      </div>
      <div class="world-info" aria-live="polite" aria-atomic="true">
        <p class="world-num"></p>
        <p class="world-name"></p>
        <p class="world-cat"></p>
        <p class="world-tags"></p>
      </div>
      <p class="world-hint" aria-hidden="true"></p>
      <nav class="world-index" aria-label="Проекты"></nav>`;
    panel.querySelector(".world-title-text").textContent = title;
    panel.querySelector(".world-title-num").textContent = "/ " + pad(N);
    panel.querySelector(".world-hint").textContent = coarse ? "Листайте орбиту" : "Тяните, крутите колесо или ← →";
    const stage = panel.querySelector(".world-stage");
    const closeBtn = panel.querySelector(".world-close");
    const info = {
      num: panel.querySelector(".world-num"), name: panel.querySelector(".world-name"),
      cat: panel.querySelector(".world-cat"), tags: panel.querySelector(".world-tags"),
    };
    const index = panel.querySelector(".world-index");
    const items = projects.map((p, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.innerHTML = '<span class="world-index-num" aria-hidden="true"></span><span class="world-index-name"></span>';
      b.querySelector(".world-index-num").textContent = pad(i + 1);
      b.querySelector(".world-index-name").textContent = p.name;
      b.addEventListener("click", () => world && world.goTo(i));
      index.append(b);
      return b;
    });
    document.body.append(panel);

    // Подписи текущего проекта и отметка на кнопке внизу
    let shownIndex = -1;
    function show(i) {
      if (i !== shownIndex) {
        shownIndex = i;
        items.forEach((b, k) => (k === i ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current")));
        if (isOpen && world && world.state.shown > 0.99) api.play?.("tick");
        info.num.textContent = `${pad(i + 1)} / ${pad(N)}`;
        const p = projects[i];
        panel.querySelector(".world-info").classList.remove("is-in");
        void info.name.offsetWidth; // перезапуск появления
        info.name.textContent = p.name;
        info.cat.textContent = p.category;
        info.tags.textContent = p.tags.join(" · ");
        panel.querySelector(".world-info").classList.add("is-in");
      }
    }

    let isOpen = false, release = null, world = null, building = null, stopping = 0;

    function ensure() {
      if (!building) {
        building = three.load().then((T) => {
          world = buildWorld(T, {
            host: stage, projects, shaders: three.shaders,
            onChange: show,
            onLost: () => broken("видеокарта сбросила контекст"),
          });
          return world.ready.then(() => world);
        });
      }
      return building;
    }

    // С какого проекта начать: первая видимая карточка ленты
    function firstVisible() {
      const list = cards[0].parentElement;
      const r = list.getBoundingClientRect();
      const i = cards.findIndex((c) => !c.hidden && c.getBoundingClientRect().right > r.left + 20);
      return i < 0 ? 0 : i;
    }

    function open() {
      if (isOpen || root.classList.contains("is-loading")) return;
      isOpen = true;
      clearTimeout(stopping);
      const r = toggle.getBoundingClientRect();
      panel.style.setProperty("--wx", r.left + r.width / 2 + "px");
      panel.style.setProperty("--wy", r.top + r.height / 2 + "px");
      root.style.setProperty("--scrollbar", innerWidth - root.clientWidth + "px");
      root.classList.add("world-open");
      panel.classList.add("is-open");
      toggle.setAttribute("aria-expanded", "true");
      release = api.isolate ? api.isolate([panel]) : null;
      const first = firstVisible();
      show(first);
      closeBtn.focus({ preventScroll: true });
      api.play?.("whoosh");
      ensure().then((w) => {
        if (!isOpen) return;
        w.goTo(first, true); // каждый раз — с той обложки, что первой видна в ленте
        panel.classList.add("is-ready");
        w.start();
      }).catch((error) => broken(error && error.message));
    }

    function close() {
      if (!isOpen) return;
      isOpen = false;
      root.classList.remove("world-open");
      panel.classList.remove("is-open");
      toggle.setAttribute("aria-expanded", "false");
      release?.();
      release = null;
      toggle.focus({ preventScroll: true });
      api.play?.("whoosh-out");
      stopping = setTimeout(() => world && world.stop(), 950); // после того как окно закрылось
    }

    // 3D не получилось: окно закрывается, кнопка пропадает, остаётся лента
    function broken(reason) {
      console.info("Violet: «Мир» недоступен, остаётся лента проектов.", reason || "");
      const wasOpen = isOpen;
      close();
      toggle.remove();
      if (wasOpen) cards[0].parentElement.focus?.({ preventScroll: true });
      setTimeout(() => { if (world) world.dispose(); panel.remove(); }, 1000);
    }

    toggle.addEventListener("click", open);
    closeBtn.addEventListener("click", close);
    // Клавиши — на всём документе: после щелчка по орбите фокус уходит с кнопок
    document.addEventListener("keydown", (e) => {
      if (!isOpen) return;
      if (e.key === "Escape") { e.preventDefault(); close(); return; }
      if (e.target.closest?.("input, textarea, select")) return;
      if (!world) return;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); world.step(1); }
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); world.step(-1); }
    });
    // Колесо и касания над окном не прокручивают страницу под ним
    panel.addEventListener("wheel", (e) => e.preventDefault(), { passive: false });
    document.addEventListener("visibilitychange", () => world && world.pause(document.hidden));

    api.world = { open, close, goTo: (i) => world && world.goTo(i), get state() { return world ? world.state : null; } };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
