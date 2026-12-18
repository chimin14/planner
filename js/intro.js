// intro.js — the entrance animation: glowing particles swirl into a light,
// then the welcome text fades in. Uses a <canvas>, no libraries.

function playIntro(onDone) {
  const intro = document.getElementById('intro');
  const canvas = document.getElementById('introCanvas');
  const ctx = canvas.getContext('2d');
  const text = document.getElementById('introText');
  intro.classList.add('show');
  intro.classList.remove('fade');

  // Use the colors of the current theme
  const style = getComputedStyle(document.body);
  const colors = [style.getPropertyValue('--accent').trim(), style.getPropertyValue('--accent2').trim(), '#ffffff'];

  let width, height;
  function resize() {
    const ratio = window.devicePixelRatio || 1;
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  // Each particle starts far away on a spiral and moves toward the center
  const particles = [];
  for (let i = 0; i < 260; i++) {
    particles.push({
      angle: Math.random() * Math.PI * 2,
      distance: 0.3 + Math.random() * 0.9,     // 1 = edge of the screen
      speed: 0.002 + Math.random() * 0.004,
      size: 0.6 + Math.random() * 2.4,
      color: colors[i % colors.length],
      ring: 0.42 + Math.random() * 0.12,
    });
  }

  const start = performance.now();
  let running = true;

  function frame(now) {
    if (!running) return;
    const t = (now - start) / 1000; // seconds since start
    const cx = width / 2, cy = height * 0.45;
    const radius = Math.max(width, height) * 0.6;

    // Fade the last frame a little to leave soft trails
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'lighter';

    for (const p of particles) {
      // Spiral in during the first 2.5 seconds, then orbit gently
      const pull = t < 2.5 ? p.speed * 2.2 : p.speed * 0.15;
      p.distance = Math.max(p.ring, p.distance - pull); // stop at a halo around the text
      p.angle += 0.006 + (1 - p.distance) * 0.012;
      const x = cx + Math.cos(p.angle) * p.distance * radius;
      const y = cy + Math.sin(p.angle) * p.distance * radius * 0.75;
      ctx.beginPath();
      ctx.fillStyle = p.color;
      ctx.globalAlpha = 0.5 + Math.random() * 0.5;
      ctx.arc(x, y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // The glowing light in the middle grows as particles arrive
    const glow = Math.min(1, t / 2.5) * 0.5;
    const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, 160 * glow + 10);
    gradient.addColorStop(0, 'rgba(255, 245, 225, ' + 0.35 * glow + ')');
    gradient.addColorStop(1, 'rgba(255, 245, 225, 0)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(cx, cy, 170, 0, Math.PI * 2);
    ctx.fill();

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // Show the text after the swirl
  setTimeout(() => text.classList.add('show'), 1600);

  // Called by the "Begin" button (or automatically for returning users)
  let finished = false;
  return function finish() {
    if (finished) return; // ignore a second tap
    finished = true;
    intro.classList.add('fade');
    setTimeout(() => {
      running = false;
      intro.classList.remove('show');
      text.classList.remove('show');
      window.removeEventListener('resize', resize);
      if (onDone) onDone();
    }, 800);
  };
}

// Adds small shiny soap bubbles that rise in the background
function addRisingBubbles(count = 12) {
  const box = document.getElementById('bubbles');
  for (let i = 0; i < count; i++) {
    const b = document.createElement('div');
    const size = 8 + Math.random() * 34;
    b.className = 'bubble mini';
    b.style.width = b.style.height = size + 'px';
    b.style.left = Math.random() * 100 + '%';
    b.style.animationDuration = 14 + Math.random() * 18 + 's';
    b.style.animationDelay = -Math.random() * 30 + 's';
    box.appendChild(b);
  }
}
