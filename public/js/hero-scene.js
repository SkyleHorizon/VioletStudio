// Orthographic view of a unit sphere, two circular paths and two faceted stars.
(() => {
  const canvas = document.querySelector('.orbit-front');
  const context = canvas.getContext('2d');
  const back = document.querySelector('.orbit-back');
  const rearContext = back.getContext('2d');
  if (!context || !rearContext) return;
  const art = canvas.parentElement;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const tau = Math.PI * 2;
  let width, height, radius;
  let x = 0, y = 0, targetX = 0, targetY = 0;
  let frame = 0, previous = 0, elapsed = 0, visible = true;

  function rotate([a, b, c], pitch, yaw) {
    const up = b * Math.cos(pitch) - c * Math.sin(pitch);
    const depth = b * Math.sin(pitch) + c * Math.cos(pitch);
    return [a * Math.cos(yaw) + depth * Math.sin(yaw), up,
      depth * Math.cos(yaw) - a * Math.sin(yaw)];
  }

  function orbit(r, tilt, roll) {
    function pointAt(angle) {
      const [a, b, c] = rotate([r * Math.cos(angle), r * Math.sin(angle), 0], tilt, 0);
      return [a * Math.cos(roll) - b * Math.sin(roll), a * Math.sin(roll) + b * Math.cos(roll), c];
    }
    return { pointAt, points: Array.from({ length: 193 }, (_, i) => pointAt(tau * i / 192)) };
  }
  const rings = [orbit(1.49, 1.17, 0.52), orbit(1.42, -1.04, -0.85)];

  function star(center, size, turn, view) {
    const layer = view(center)[2] >= 0 ? context : rearContext;
    const outline = Array.from({ length: 8 }, (_, i) => {
      const r = i % 2 ? 0.30 : 1;
      return [r * Math.cos(i * tau / 8), r * Math.sin(i * tau / 8), 0];
    });
    const faces = [];
    for (const tip of [-0.45, 0.45]) {
      outline.forEach((p, i) => {
        const points = [p, outline[(i + 1) % 8], [0, 0, tip]].map(vertex => {
          const local = rotate(vertex, 0.12, turn);
          return view(center.map((v, j) => v + local[j] * size));
        });
        faces.push({ points, depth: points.reduce((sum, p) => sum + p[2], 0),
          color: ['#f7eaff', '#dac0ef', '#ba8ed9', '#eccfff'][i % 4] });
      });
    }
    faces.sort((a, b) => a.depth - b.depth);
    for (const { points, color } of faces) {
      layer.beginPath();
      points.forEach(([a, b], i) => i ? layer.lineTo(a, -b) : layer.moveTo(a, -b));
      layer.closePath();
      layer.fillStyle = color;
      layer.fill();
    }
  }

  function draw() {
    const t = elapsed / 1000;
    const drift = motion.matches ? 0 : Math.sin(t * 0.44);
    const view = point => rotate(point, -y * 0.13, x * 0.30 + drift * 0.17);
    for (const layer of [rearContext, context]) {
      layer.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      layer.clearRect(0, 0, width, height);
      layer.translate(width / 2 + x * radius * 0.10, height / 2 + y * radius * 0.09 - drift * 5);
      layer.scale(radius, radius);
    }
    const paths = rings.map(ring => ring.points.map(view));
    function drawArcs(layer, front) {
      paths.forEach((points, ring) => {
        layer.beginPath();
        let drawing = false;
        for (let i = 1; i < points.length; i++) {
          const a = points[i - 1], b = points[i];
          if ((a[2] + b[2] >= 0) !== front) { drawing = false; continue; }
          if (!drawing) layer.moveTo(a[0], -a[1]);
          layer.lineTo(b[0], -b[1]);
          drawing = true;
        }
        const angle = t * tau / 24 + ring * Math.PI / 3;
        const dx = 1.35 * Math.cos(angle);
        const dy = 1.35 * Math.sin(angle);
        const sheen = layer.createLinearGradient(-dx, -dy, dx, dy);
        sheen.addColorStop(0, '#c298ff');
        sheen.addColorStop(0.5, '#829fff');
        sheen.addColorStop(1, '#82ded8');
        layer.strokeStyle = sheen;
        layer.globalAlpha = ring ? 0.42 : 0.60;
        layer.lineWidth = 1 / radius;
        layer.stroke();
        layer.globalAlpha = 1;
      });
    }
    drawArcs(rearContext, false);
    drawArcs(context, true);
    star(rings[0].pointAt(0.16 + t * tau / 18), 0.14, 0.28 + drift * 0.27, view);
    star(rings[1].pointAt(3.3 - t * tau / 24), 0.10, -0.4 - drift * 0.30, view);
  }

  function tick(now) {
    frame = 0;
    const dt = previous ? Math.min(now - previous, 64) : 0;
    previous = now;
    elapsed += dt;
    const blend = 1 - Math.exp(-dt / 240);
    x += (targetX - x) * blend;
    y += (targetY - y) * blend;
    draw();
    schedule();
  }
  function schedule() {
    // Пока работает 3D-сцена (hero3d.js), 2D не рисуется
    if (!frame && visible && !document.hidden && !motion.matches && !art.classList.contains('is-3d-only')) frame = requestAnimationFrame(tick);
  }
  // 3D выключилось — 2D снова рисует
  art.addEventListener('violet:scene', () => { previous = 0; schedule(); });
  function resize() {
    width = art.clientWidth;
    height = art.clientHeight;
    if (!width || !height) return;
    const density = Math.min(devicePixelRatio || 1, 2);
    back.width = canvas.width = Math.round(width * density);
    back.height = canvas.height = Math.round(height * density);
    radius = Math.min(art.querySelector('.sphere').offsetWidth / 2, width / 3.4);
    draw();
    art.classList.add('scene-ready');
    schedule();
  }
  art.addEventListener('pointermove', event => {
    if (motion.matches || event.pointerType === 'touch') return;
    const rect = art.getBoundingClientRect();
    targetX = (event.clientX - rect.left) / width * 2 - 1;
    targetY = (event.clientY - rect.top) / height * 2 - 1;
  });
  function resetPointer() { targetX = targetY = 0; }
  art.addEventListener('pointerleave', resetPointer);
  art.addEventListener('pointercancel', resetPointer);
  window.addEventListener('blur', resetPointer);
  motion.addEventListener('change', () => {
    elapsed = previous = x = y = targetX = targetY = 0;
    cancelAnimationFrame(frame);
    frame = 0;
    resize();
  });
  new ResizeObserver(resize).observe(art);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    previous = 0;
    schedule();
  }).observe(art);
  document.addEventListener('visibilitychange', () => { previous = 0; schedule(); });
  resize();
})();
