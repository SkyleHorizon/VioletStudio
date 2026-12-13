// След за курсором (обе страницы).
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
