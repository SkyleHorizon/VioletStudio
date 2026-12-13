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
  const ring = orbit(2.08, 1.29, 0.36);
  const sphere = art.querySelector('.sphere');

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
    const view = point => rotate(point, -y * 0.085, x * 0.20 + drift * 0.08);
    const reach = Math.min(22,width * .055);
    const dx = x * reach, dy = y * reach - drift * 3;
    sphere.style.transform = `translate(-50%,-50%) translate(${dx}px,${dy}px)`;
    for (const layer of [rearContext, context]) {
      layer.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      layer.clearRect(0, 0, width, height);
      layer.translate(width / 2 + dx, height / 2 + dy);
      layer.scale(radius, radius);
    }
    const path = ring.points.map(view);
    for (const layer of [rearContext,context]) {
      const front = layer === context;
      const sheen = layer.createLinearGradient(-2,0.6,2,-0.6);
      sheen.addColorStop(0,'#9967d7');
      sheen.addColorStop(.35,'#f0caff');
      sheen.addColorStop(.69,'#aa83f5');
      sheen.addColorStop(1,'#e2d5ff');
      layer.beginPath();
      for(let i=1; i<path.length; i++) {
        const a = path[i-1], b = path[i];
        if ((a[2]+b[2]>=0) !== front) continue;
        layer.moveTo(a[0],-a[1]);
        layer.lineTo(b[0],-b[1]);
      }
      layer.lineCap = 'round';
      layer.strokeStyle = sheen;
      layer.globalAlpha = front ? .92 : .53;
      layer.lineWidth = (front ? 1.65 : 1.15)/radius;
      layer.stroke();
      layer.globalAlpha = 1;
    }
    star(ring.pointAt(0.24 + t*tau/21), .29, .24 + .48*Math.sin(t*1.2), view);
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
    if (!frame && visible && !document.hidden && !motion.matches) frame = requestAnimationFrame(tick);
  }
  function resize() {
    width = art.clientWidth;
    height = art.clientHeight * 1.5;
    if (!width || !height) return;
    const density = Math.min(devicePixelRatio || 1, 2);
    back.width = canvas.width = Math.round(width * density);
    back.height = canvas.height = Math.round(height * density);
    radius = Math.min(art.querySelector('.sphere').offsetWidth / 2, width / 3.4);
    draw();
    art.classList.add('scene-ready');
    schedule();
  }
  window.addEventListener('pointermove', event => {
    if (motion.matches || event.pointerType === 'touch') return;
    const rect = art.getBoundingClientRect();
    targetX = Math.tanh(((event.clientX - rect.left) / width - .5) * 2.4);
    targetY = Math.tanh(((event.clientY - rect.top) / art.clientHeight - .5) * 2.4);
  });
  function resetPointer() { targetX = targetY = 0; }
  document.documentElement.addEventListener('pointerleave', resetPointer);
  window.addEventListener('pointercancel', resetPointer);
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
