// Generated artwork. Every post gets its own unique, repeatable glyph seeded
// from its slug, so there are never images to design or export.
//   agriculture -> terraced furrow lines
//   ai          -> a small network of nodes on a dot grid
// Colors come from CSS (var(--topic)), so they follow light/dark mode.

function hash(str) {
  let h = 2166136261;
  for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed) {
  let a = hash(seed);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const n1 = (n) => Math.round(n * 10) / 10;
const svg = (w, h, inner) =>
  `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${inner}</svg>`;

function furrows(seed, w, h) {
  const r = rng(seed);
  const rows = Math.max(7, Math.round(h / 13));
  const cycles = (w > 400 ? 2.5 : 1) + r() * (w > 400 ? 3 : 1.6); // waves across the width
  const f1 = (cycles * 6.283) / w, f2 = (0.5 + r()) * 6.283 / w;
  const p1 = r() * 6.28, p2 = r() * 6.28, step = 0.14 + r() * 0.3;
  const amp = h * (0.1 + r() * 0.12);
  let paths = '';
  for (let k = 0; k < rows; k++) {
    const base = ((k + 0.5) / rows) * h;
    let d = '';
    for (let x = 0; x <= w + 6; x += 6) {
      const y = base + amp * Math.sin(x * f1 + p1 + k * step) * (0.6 + 0.4 * Math.sin(x * f2 + p2));
      d += `${d ? 'L' : 'M'}${n1(x)} ${n1(y)}`;
    }
    const o = n1(0.25 + 0.65 * ((k % 3) / 2 + 0.2 * r()));
    paths += `<path d="${d}" opacity="${Math.min(o, 0.95)}"/>`;
  }
  return `<g fill="none" stroke="var(--topic)" stroke-width="1.3" stroke-linecap="round">${paths}</g>`;
}

function network(seed, w, h) {
  const r = rng(seed);
  const gap = Math.max(12, Math.round(Math.min(w, h) / 8));
  const cols = Math.floor(w / gap), rows = Math.floor(h / gap);
  const ox = (w - (cols - 1) * gap) / 2, oy = (h - (rows - 1) * gap) / 2;
  let dots = '', nodes = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const px = ox + x * gap, py = oy + y * gap;
      if (r() < 0.14) nodes.push([px, py]);
      else dots += `<circle cx="${n1(px)}" cy="${n1(py)}" r="1.5" opacity=".38"/>`;
    }
  }
  let lines = '', big = '';
  nodes.forEach(([x, y], i) => {
    const near = nodes
      .map(([x2, y2], j) => [j, Math.hypot(x2 - x, y2 - y)])
      .filter(([j, d]) => j !== i && d < gap * 3.6)
      .sort((a, b) => a[1] - b[1]).slice(0, 2);
    near.forEach(([j]) => { if (j > i) lines += `<line x1="${n1(x)}" y1="${n1(y)}" x2="${n1(nodes[j][0])}" y2="${n1(nodes[j][1])}"/>`; });
    big += `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(3 + r() * 1.6)}"/>`;
  });
  return `<g fill="var(--topic)">${dots}</g><g stroke="var(--topic)" stroke-width="1.2" opacity=".6">${lines}</g><g fill="var(--topic)">${big}</g>`;
}

export function glyph(seed, topic, w = 120, h = 120) {
  return svg(w, h, topic === 'ai' ? network(seed, w, h) : furrows(seed, w, h));
}

// Homepage hero: furrow lines on the left that dissolve into a dot grid on the right.
export function heroArt(w = 900, h = 220) {
  const r = rng('hero');
  const rows = 11, sy = h / (rows + 1);
  const ramp = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)));
  let lines = '', dots = '';
  for (let k = 0; k < rows; k++) {
    const base = sy * (k + 1);
    let d = '';
    for (let x = 0; x <= w; x += 6) {
      const amp = 15 * (1 - ramp(x, w * 0.3, w * 0.75));
      const y = base + amp * Math.sin(x * 0.013 + k * 0.28) * Math.cos(x * 0.004 + 1);
      d += `${d ? 'L' : 'M'}${n1(x)} ${n1(y)}`;
    }
    lines += `<path d="${d}"/>`;
    for (let x = w * 0.42; x <= w - 6; x += sy) {
      const o = ramp(x, w * 0.42, w * 0.78);
      const hot = r() < 0.07 && o > 0.6;
      dots += `<circle cx="${n1(x)}" cy="${n1(base)}" r="${hot ? 3.4 : 1.6}" opacity="${n1(hot ? 0.95 : 0.15 + 0.5 * o)}"/>`;
    }
  }
  return svg(w, h, `
    <defs><linearGradient id="hero-fade" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${w}" y2="0">
      <stop offset="0" style="stop-color:var(--agri)" stop-opacity="1"/>
      <stop offset=".34" style="stop-color:var(--agri)" stop-opacity=".9"/>
      <stop offset=".62" style="stop-color:var(--agri)" stop-opacity="0"/>
    </linearGradient></defs>
    <g fill="none" stroke="url(#hero-fade)" stroke-width="1.4" stroke-linecap="round">${lines}</g>
    <g fill="var(--ai)">${dots}</g>`);
}
