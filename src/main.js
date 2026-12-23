import './style.css';
import gsap from 'gsap';

const $ = (id) => document.getElementById(id);
const poem = $('poem');
const stage = $('stage'), portrait = $('portrait'), cv = $('cv'), photo = $('photo'),
  ring = $('ring'), veil = $('veil'), ctx = cv.getContext('2d');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const dpr = Math.min(devicePixelRatio || 1, 2);

// split headline into letters so each can rise from behind the mask

// split the shayari into words (each rises from behind its own clip)
const poemLines = [...poem.querySelectorAll('.line')].map((p) => {
  const words = p.textContent.trim().split(/\s+/), hl = +(p.dataset.hl || 0);
  p.textContent = '';
  return words.map((wd, i) => {
    const w = document.createElement('span'), wi = document.createElement('span');
    w.className = 'w'; wi.className = 'wi' + (i >= words.length - hl ? ' hl' : '');
    wi.textContent = wd; w.appendChild(wi); p.appendChild(w);
    p.appendChild(document.createTextNode(' '));
    return wi;
  });
});

// brand: split "Vinay" into letters, decode "Software Developer"
const bn = $('bn'), roleText = $('roleText'), roleFinal = roleText.textContent.trim();
bn.textContent = '';
const bnLetters = [...'Vinay'].map((c) => {
  const s = document.createElement('span'); s.className = 'bc'; s.textContent = c; bn.appendChild(s); return s;
});
roleText.textContent = '';
const GLYPHS = '01<>/{}[]#$%&*+=';
function decode(el, text, dur) {
  const o = { p: 0 };
  return gsap.to(o, {
    p: 1, duration: dur, ease: 'none',
    onUpdate() {
      const n = Math.floor(o.p * text.length);
      let s = text.slice(0, n);
      for (let i = n; i < text.length; i++) s += text[i] === ' ' ? ' ' : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      el.textContent = s;
    },
    onComplete() { el.textContent = text; },
  });
}

let P = [], E = [], EM = [], W = 0, H = 0;
// all animated values live here so GSAP can tween them
const S = { g: 0, r: 0, sx: innerWidth / 2, sy: innerHeight * 0.6, ox: 0, scanAt: 0, sp: 0 };
let inside = false, mx = -999, my = -999, t0 = 0;

const clamp = (v) => Math.min(1, Math.max(0, v));
const easeOutExpo = (q) => (q >= 1 ? 1 : 1 - Math.pow(2, -10 * q));

function build() {
  const iw = photo.naturalWidth, ih = photo.naturalHeight;
  const off = document.createElement('canvas');
  off.width = iw; off.height = ih;
  const o = off.getContext('2d', { willReadFrequently: true });
  o.drawImage(photo, 0, 0);
  const d = o.getImageData(0, 0, iw, ih).data;
  const A = (x, y) => (x < 0 || y < 0 || x >= iw || y >= ih ? 0 : d[(y * iw + x) * 4 + 3]);
  P = [];
  for (let y = 0; y < ih; y += 3) {
    for (let x = 0; x < iw; x += 3) {
      const i = (y * iw + x) * 4;
      if (d[i + 3] < 128) continue;
      const l = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;
      const edge = A(x - 2, y) < 128 || A(x + 2, y) < 128 || A(x, y - 2) < 128 || A(x, y + 2) < 128;
      const prob = edge ? 0.95 : 0.16 + Math.pow(l, 0.7) * 0.8;
      if (Math.random() > prob) continue;
      const a = Math.random() * Math.PI * 2, dist = 0.12 + Math.random() * 0.3;
      P.push({
        hx: x / iw, hy: y / ih, l: edge ? 1 : 0.3 + l * 0.7, edge,
        // scattered start position (fraction of portrait), swept in from below
        sx: x / iw + Math.cos(a) * dist, sy: y / ih + Math.sin(a) * dist + 0.25,
        dl: (y / ih) * 0.35 + Math.random() * 0.3, // top-to-bottom wave + jitter
        ox: 0, oy: 0, vx: 0, vy: 0, ph: Math.random(), s: (edge ? 1.5 : 1.1) + Math.random() * 0.6,
      });
    }
  }
  E = P.filter((p) => p.edge);
}

function size() {
  const b = portrait.getBoundingClientRect();
  W = b.width; H = b.height;
  cv.width = W * dpr; cv.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function frame(now) {
  ctx.clearRect(0, 0, W, H);
  const t = (now - t0) / 1000;
  const pb = portrait.getBoundingClientRect(), sb = stage.getBoundingClientRect();
  const lx = mx - pb.left, ly = my - pb.top;
  const R = Math.max(50, W * 0.11), R2 = R * R;
  const scanY = S.scanAt ? (((now - S.scanAt) / 1000 * 0.28) % 1.7 - 0.35) * H : -9999;
  ctx.globalCompositeOperation = 'lighter';

  for (let i = 0; i < P.length; i++) {
    const p = P[i];
    // eased convergence from the scattered start to home
    const q = reduce ? 1 : easeOutExpo(clamp((S.g * 1.55 - p.dl) / 0.75));
    let bx = (p.sx + (p.hx - p.sx) * q) * W, by = (p.sy + (p.hy - p.sy) * q) * H;
    // idle shimmer once assembled
    if (!reduce && q === 1) {
      bx += Math.sin(t * 1.3 + p.ph * 40) * 0.9;
      by += Math.cos(t * 1.1 + p.ph * 31) * 0.9 - (1 - p.hy) * Math.sin(t * 1.4) * 1.2;
    }
    // cursor push: offset spring that eases back to zero
    if (!reduce) {
      const dx = bx + p.ox - lx, dy = by + p.oy - ly, dd = dx * dx + dy * dy;
      if (inside && dd < R2 && dd > 1) {
        const f = (1 - dd / R2) * 2.4, n = Math.sqrt(dd);
        p.vx += (dx / n) * f; p.vy += (dy / n) * f;
      }
      p.vx += -p.ox * 0.045; p.vy += -p.oy * 0.045;
      p.vx *= 0.86; p.vy *= 0.86;
      p.ox += p.vx; p.oy += p.vy;
    }
    const x = bx + p.ox, y = by + p.oy;
    let hue = 6 + p.l * 26, lit = 38 + p.l * 22, sz = p.s;
    let glow = p.edge ? 0.95 * (0.72 + 0.28 * Math.sin(t * 3.2 + p.ph * 50)) : 0.35 + p.l * 0.5;
    glow *= clamp(q * 2.2);
    const sd = Math.abs(y - scanY);
    if (sd < H * 0.045) {
      const k = 1 - sd / (H * 0.045);
      glow = Math.min(1, glow + k * 0.7); lit += k * 28; sz += k * 0.9; hue += k * 18;
    }
    ctx.fillStyle = `hsla(${hue},100%,${lit}%,${glow})`;
    ctx.fillRect(x, y, sz, sz);
  }

  // embers rising off the outline after the portrait has formed
  if (!reduce && S.scanAt && E.length) {
    if (EM.length < 70 && Math.random() < 0.6) {
      const s = E[(Math.random() * E.length) | 0];
      EM.push({ x: s.hx * W, y: s.hy * H, vx: (Math.random() - 0.5) * 0.5, vy: -(0.4 + Math.random() * 1.1), life: 0, max: 90 + Math.random() * 90, s: 1 + Math.random() * 1.6 });
    }
    for (let j = EM.length - 1; j >= 0; j--) {
      const m = EM[j];
      m.life++; m.x += m.vx + Math.sin((m.life + j) * 0.07) * 0.35; m.y += m.vy;
      if (m.life > m.max || m.y < 0) { EM.splice(j, 1); continue; }
      ctx.fillStyle = `hsla(24,100%,60%,${Math.sin(Math.PI * m.life / m.max) * 0.85})`;
      ctx.fillRect(m.x, m.y, m.s, m.s);
    }
  }
  ctx.globalCompositeOperation = 'source-over';

  // reveal mask + parallax + cursor
  photo.style.setProperty('--px', S.sx - pb.left + 'px');
  photo.style.setProperty('--py', S.sy - pb.top + 'px');
  photo.style.setProperty('--r', S.r + 'px');
  portrait.style.setProperty('--ox', S.ox + 'px');
  stage.style.setProperty('--wx', S.ox * -1.4 + 'px');
  gsap.set(ring, { x: S.sx, y: S.sy });
  if (!reduce) ptl.progress(S.sp);
}

function setInside(on) {
  if (on === inside) return;
  inside = on;
  ring.classList.toggle('big', on);
  ring.textContent = on ? 'view' : '';
  const target = on ? Math.max(innerWidth, innerHeight) * 0.42 : 0;
  gsap.to(S, { r: target, duration: reduce ? 0 : on ? 1.1 : 0.7, ease: on ? 'expo.out' : 'power3.inOut', overwrite: 'auto' });
}

const qx = gsap.quickTo(S, 'sx', { duration: 0.5, ease: 'power3' });
const qy = gsap.quickTo(S, 'sy', { duration: 0.5, ease: 'power3' });
const qo = gsap.quickTo(S, 'ox', { duration: 1.2, ease: 'power3' });
let ringShown = false;

function move(e) {
  mx = e.clientX; my = e.clientY;
  qx(mx); qy(my);
  if (!reduce) qo((mx / innerWidth - 0.5) * -26);
  const b = portrait.getBoundingClientRect(), cx = (mx - b.left) / b.width;
  setInside(cx > 0.1 && cx < 0.9 && my > b.top + b.height * 0.04);
  if (!ringShown) {
    ringShown = true;
    ring.classList.remove('hide');
    gsap.fromTo(ring, { scale: 0 }, { scale: 1, duration: 0.6, ease: 'back.out(2)' });
  }
}
stage.addEventListener('pointermove', move);
stage.addEventListener('pointerdown', move);
stage.addEventListener('pointerleave', () => {
  setInside(false); ringShown = false;
  gsap.to(ring, { scale: 0, duration: 0.3, ease: 'power2.in' });
});
addEventListener('resize', size);

// scroll-scrubbed shayari: the page stays pinned, each scroll step brings the next line in
const ptl = gsap.timeline({ paused: true });
poemLines.forEach((ws, i) => {
  const at = 0.05 + i * 0.235;
  ptl.fromTo(ws, { yPercent: 130, opacity: 0, filter: 'blur(12px)', scaleY: 1.5, transformOrigin: '50% 100%' },
    { yPercent: 0, opacity: 1, filter: 'blur(0px)', scaleY: 1, duration: 0.14, ease: 'power3.out', stagger: 0.012 }, at);
  if (i > 0) ptl.to(poemLines[i - 1], { opacity: 0.42, duration: 0.1, ease: 'none' }, at + 0.03);
});
const hint = $('hint');
function readScroll() {
  const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
  const p = Math.min(1, Math.max(0, scrollY / max));
  gsap.to(S, { sp: p, duration: 0.9, ease: 'power3.out', overwrite: 'auto' });
  hint.style.opacity = p < 0.02 ? 1 : 0;
}
if (!reduce) { addEventListener('scroll', readScroll, { passive: true }); addEventListener('resize', readScroll); }
else { ptl.progress(1); hint.style.display = 'none'; }

async function start() {
  await Promise.all([photo.decode().catch(() => {}), document.fonts ? document.fonts.ready : 0]);
  build(); size();
  gsap.set(ring, { x: S.sx, y: S.sy, scale: 0 });
  t0 = performance.now();
  gsap.ticker.add(() => frame(performance.now()));

  if (reduce) {
    S.g = 1;
    gsap.set(veil, { autoAlpha: 0 });
    gsap.set('.brand', { opacity: 1, y: 0 });
    gsap.set('.brand .dot', { scale: 1 });
    roleText.textContent = roleFinal;
    return;
  }
  const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
  tl.addLabel('hero', 0);
  tl
    .to(veil, { autoAlpha: 0, duration: 1.4, ease: 'power2.inOut' }, 'hero')
    .to(S, { g: 1, duration: 3.4, ease: 'none', onComplete: () => { S.scanAt = performance.now(); } }, 'hero+=0.15')
    .to('.brand', { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' }, 'hero+=2.5')
    .fromTo(bnLetters, { yPercent: 115 }, { yPercent: 0, duration: 1.1, ease: 'expo.out', stagger: 0.09 }, 'hero+=2.6')
    .to('.brand .dot', { scale: 1, duration: 0.7, ease: 'back.out(3)' }, 'hero+=3.0')
    .add(() => decode(roleText, roleFinal, 1.7), 'hero+=3.1')
    .fromTo('.brand-meta', { opacity: 0, y: -8 }, { opacity: 1, y: 0, duration: 0.9 }, 'hero+=3.4')
    .add(() => {
      // looping glow wave across the letters of the name
      gsap.timeline({ repeat: -1, repeatDelay: 4.5 })
        .to(bnLetters, { color: '#ff4a2a', textShadow: '0 0 14px rgba(255,60,30,.7)', duration: 0.35, stagger: 0.08, yoyo: true, repeat: 1, ease: 'sine.inOut' });
    }, 'hero+=5')
    .add(() => {
      // gentle floating drift, each axis on its own rhythm so it never looks mechanical
      gsap.to('.brand-left', { y: -9, duration: 3.1, ease: 'sine.inOut', yoyo: true, repeat: -1 });
      gsap.to('.brand-left', { x: 6, duration: 4.4, ease: 'sine.inOut', yoyo: true, repeat: -1 });
      gsap.to('.brand-left', { rotation: -0.6, duration: 5.2, ease: 'sine.inOut', yoyo: true, repeat: -1, transformOrigin: '0% 50%' });
      gsap.to('.brand-meta', { y: 7, duration: 3.6, ease: 'sine.inOut', yoyo: true, repeat: -1 });
      gsap.to('.brand-meta', { x: -5, duration: 4.9, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    }, 'hero+=3.8');
  tl.add(() => {
    gsap.to('.pl', { y: -8, x: 5, duration: 4.6, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    gsap.to('.pr', { y: 8, x: -5, duration: 5.2, ease: 'sine.inOut', yoyo: true, repeat: -1 });
  }, 6.5);
}
start();
