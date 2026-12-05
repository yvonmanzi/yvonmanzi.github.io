// Builds the four charts used in content/why-rural-poverty-persists.md.
//   node scripts/rural-poverty-charts.mjs
// World Bank series are fetched live from the World Bank Indicators API.
// Poverty rates are copied by hand from the national statistics offices (sources below).
// Output: static/images/*.svg (no dependencies, Node 20+).
//
// The charts are drawn 560 units wide with fairly large type so they stay
// legible when a phone scales them down to the width of the article column.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'static', 'images');
mkdirSync(OUT, { recursive: true });
const W = 560;

// ---------- data ----------

// Rural vs urban headcount poverty, each country's own national line and survey year.
// Rwanda   EICV7 2023/24      https://statistics.gov.rw/statistical-publications/poverty-and-social-protection/eicv7-main-indicators-report-202324
// Tanzania HBS 2017/18        https://www.nbs.go.tz/uploads/statistics/documents/en-1705504261-2017_18_HBS_Key_Indicators_Report_Engl.pdf
// Uganda   UNHS 2019/20       https://www.ubos.org/wp-content/uploads/publications/09_2021Uganda-National-Survey-Report-2019-2020.pdf
// Kenya    KIHBS 2015/16      https://statistics.knbs.or.ke/nada/index.php/catalog/13/download/60  (urban = core-urban)
// Ethiopia HICE 2015/16       https://datacatalog.ihsn.org/catalog/9245/download/92897
const POVERTY = [
  { name: 'Kenya', note: '2015/16', rural: 40.1, urban: 29.4 },
  { name: 'Rwanda', note: '2023/24', rural: 31.6, urban: 16.7 },
  { name: 'Tanzania', note: '2017/18', rural: 31.3, urban: 15.8 },
  { name: 'Ethiopia', note: '2015/16', rural: 25.6, urban: 14.8 },
  { name: 'Uganda', note: '2019/20', rural: 23.4, urban: 11.7 },
];

const WB = 'https://api.worldbank.org/v2';
async function series(countries, indicator) {
  const url = `${WB}/country/${countries.join(';')}/indicator/${indicator}?format=json&per_page=5000&date=1990:2025`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${indicator}: HTTP ${res.status}`);
  const rows = (await res.json())[1] ?? [];
  const out = {};
  for (const r of rows) if (r.value != null) (out[r.countryiso3code] ??= {})[+r.date] = r.value;
  return out;
}
const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const smooth3 = (s) => {
  const o = {};
  for (const y of Object.keys(s).map(Number)) {
    const w = [y - 1, y, y + 1].filter((k) => s[k] != null);
    if (w.length === 3) o[y] = avg(w.map((k) => s[k]));
  }
  return o;
};

// ---------- svg helpers ----------

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fmt = (n) => Math.round(n).toLocaleString('en-US');

const STYLE = `
  :root { --ink:#171714; --muted:#6b6a62; --line:#dbdad2; --rust:#a84420; --green:#3f6b2e; --indigo:#4a4fd1; --ochre:#9a6b00; --gray:#8a897f; }
  @media (prefers-color-scheme: dark) {
    :root { --ink:#ecebe4; --muted:#8f8e84; --line:#2d2d29; --rust:#e0764f; --green:#8fc06b; --indigo:#9ca2ff; --ochre:#d9b24c; --gray:#9c9b90; }
  }
  text { font-family: "DM Mono", ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 14px; fill: var(--muted); }
  .title { font-family: Newsreader, Georgia, serif; font-size: 22px; letter-spacing: -.02em; fill: var(--ink); }
  .name { font-family: Newsreader, Georgia, serif; font-size: 18px; fill: var(--ink); }
  .val { fill: var(--ink); }
  .end { text-anchor: end; }
  .mid { text-anchor: middle; }
  .grid { stroke: var(--line); stroke-width: 1; }
  .axis { stroke: var(--ink); stroke-width: 1; }
`;

function svg({ h, title, desc, body }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${h}" width="${W}" height="${h}" role="img" aria-labelledby="t d">
<title id="t">${esc(title)}</title>
<desc id="d">${esc(desc)}</desc>
<style>${STYLE}</style>
${body}
</svg>
`;
}
const write = (name, s) => { writeFileSync(join(OUT, name), s); console.log('wrote', name); };

// ---------- 1. rural vs urban poverty ----------

function chartPoverty() {
  const x0 = 112, scale = 7.8, rowH = 66, top = 92;
  const H = top + POVERTY.length * rowH + 14;
  let b = `<text class="title" x="0" y="26">Rural poverty is higher than urban poverty everywhere</text>`;
  b += `<text x="0" y="50">Share of people below each country’s national poverty line</text>`;
  b += `<rect x="${x0}" y="64" width="12" height="12" fill="var(--rust)"/><text x="${x0 + 18}" y="75">Rural</text>`;
  b += `<rect x="${x0 + 84}" y="64" width="12" height="12" fill="var(--gray)"/><text x="${x0 + 102}" y="75">Urban</text>`;
  for (const p of [0, 10, 20, 30, 40, 50]) {
    const x = x0 + p * scale;
    b += `<line class="grid" x1="${x}" x2="${x}" y1="${top - 6}" y2="${H - 20}"/>`;
    b += `<text class="mid" x="${x}" y="${H - 3}">${p}%</text>`;
  }
  POVERTY.forEach((c, i) => {
    const y = top + i * rowH;
    b += `<text class="name" x="0" y="${y + 22}">${esc(c.name)}</text><text x="0" y="${y + 41}">${esc(c.note)}</text>`;
    b += `<rect x="${x0}" y="${y + 6}" width="${c.rural * scale}" height="21" fill="var(--rust)"/>`;
    b += `<text class="val" x="${x0 + c.rural * scale + 8}" y="${y + 22}">${c.rural.toFixed(1)}%</text>`;
    b += `<rect x="${x0}" y="${y + 30}" width="${c.urban * scale}" height="21" fill="var(--gray)"/>`;
    b += `<text class="val" x="${x0 + c.urban * scale + 8}" y="${y + 46}">${c.urban.toFixed(1)}%</text>`;
  });
  write('rural-poverty-gap.svg', svg({
    h: H,
    title: 'Rural and urban poverty rates in five East African countries',
    desc: POVERTY.map((c) => `${c.name} ${c.note}: rural ${c.rural}%, urban ${c.urban}%`).join('; '),
    body: b,
  }));
}

// ---------- 2. farm jobs vs farm output ----------

async function chartJobs() {
  const iso = { BDI: 'Burundi', UGA: 'Uganda', TZA: 'Tanzania', ETH: 'Ethiopia', RWA: 'Rwanda', KEN: 'Kenya' };
  const [emp, gdp] = await Promise.all([series(Object.keys(iso), 'SL.AGR.EMPL.ZS'), series(Object.keys(iso), 'NV.AGR.TOTL.ZS')]);
  const YEAR = 2022; // Rwanda's ILO series has a break in 2024, so a pre-break year is used for all.
  const rows = Object.keys(iso).map((k) => ({ name: iso[k], emp: emp[k][YEAR], gdp: gdp[k][YEAR] })).sort((a, c) => c.emp - a.emp);
  console.log('jobs vs output', YEAR, rows.map((r) => `${r.name} ${r.emp.toFixed(1)}/${r.gdp.toFixed(1)}`).join(', '));

  const x0 = 104, scale = 3.9, rowH = 48, top = 100;
  const H = top + rows.length * rowH + 20;
  let b = `<text class="title" x="0" y="26">Most workers farm, but farming is a small slice of GDP</text>`;
  b += `<text x="0" y="50">Farming’s share of workers and of GDP, ${YEAR}</text>`;
  b += `<circle cx="${x0 + 6}" cy="70" r="6" fill="var(--rust)"/><text x="${x0 + 18}" y="75">Share of workers</text>`;
  b += `<circle cx="${x0 + 176}" cy="70" r="6" fill="var(--gray)"/><text x="${x0 + 188}" y="75">Share of GDP</text>`;
  for (const p of [0, 25, 50, 75, 100]) {
    const x = x0 + p * scale;
    b += `<line class="grid" x1="${x}" x2="${x}" y1="${top - 8}" y2="${H - 24}"/><text class="mid" x="${x}" y="${H - 5}">${p}%</text>`;
  }
  rows.forEach((r, i) => {
    const y = top + i * rowH + 16;
    const xe = x0 + r.emp * scale, xg = x0 + r.gdp * scale;
    b += `<text class="name" x="0" y="${y + 6}">${esc(r.name)}</text>`;
    b += `<line x1="${xg}" x2="${xe}" y1="${y}" y2="${y}" stroke="var(--muted)" stroke-width="2" opacity=".55"/>`;
    b += `<circle cx="${xg}" cy="${y}" r="7" fill="var(--gray)"/><circle cx="${xe}" cy="${y}" r="7" fill="var(--rust)"/>`;
    b += `<text class="val end" x="${xg - 13}" y="${y + 5}">${Math.round(r.gdp)}%</text><text class="val" x="${xe + 13}" y="${y + 5}">${Math.round(r.emp)}%</text>`;
  });
  write('farm-jobs-vs-output.svg', svg({
    h: H,
    title: 'Share of workers and share of GDP in agriculture, East Africa',
    desc: rows.map((r) => `${r.name}: ${r.emp.toFixed(0)}% of workers, ${r.gdp.toFixed(0)}% of GDP`).join('; '),
    body: b,
  }));
}

// ---------- 3. cereal yields ----------

async function chartYields() {
  const ids = ['ETH', 'KEN', 'UGA', 'TZA', 'WLD', 'SAS'];
  const y = await series(ids, 'AG.YLD.CREL.KG');
  const defs = [
    { id: 'ETH', name: 'Ethiopia', color: 'var(--rust)' },
    { id: 'UGA', name: 'Uganda', color: 'var(--indigo)' },
    { id: 'TZA', name: 'Tanzania', color: 'var(--ochre)' },
    { id: 'KEN', name: 'Kenya', color: 'var(--green)' },
    { id: 'SAS', name: 'South Asia', color: 'var(--gray)', dash: true },
    { id: 'WLD', name: 'World', color: 'var(--ink)', dash: true },
  ];
  const S = Object.fromEntries(defs.map((d) => [d.id, smooth3(y[d.id])]));
  const last = 2023, first = 1991;
  console.log('yields 3-yr avg', defs.map((d) => `${d.name} ${fmt(S[d.id][first])}→${fmt(S[d.id][last - 1])}`).join(', '));

  const H = 350, px0 = 52, px1 = 440, py0 = 78, py1 = 296, ymax = 4500;
  const X = (yr) => px0 + ((yr - 1990) / (2023 - 1990)) * (px1 - px0);
  const Y = (v) => py1 - (v / ymax) * (py1 - py0);
  let b = `<text class="title" x="0" y="26">Ethiopia’s yields doubled; Kenya’s stood still</text>`;
  b += `<text x="0" y="50">Cereal yield, kg per hectare (3-year average)</text>`;
  for (const v of [0, 1000, 2000, 3000, 4000]) {
    b += `<line class="${v === 0 ? 'axis' : 'grid'}" x1="${px0}" x2="${px1}" y1="${Y(v)}" y2="${Y(v)}"/><text class="end" x="${px0 - 8}" y="${Y(v) + 5}">${fmt(v)}</text>`;
  }
  for (const yr of [1990, 2000, 2010, 2020]) b += `<text class="mid" x="${X(yr)}" y="${py1 + 22}">${yr}</text>`;
  const ends = [];
  for (const d of defs) {
    const pts = Object.keys(S[d.id]).map(Number).sort((a, c) => a - c).map((yr) => `${X(yr).toFixed(1)},${Y(S[d.id][yr]).toFixed(1)}`).join(' ');
    b += `<polyline points="${pts}" fill="none" stroke="${d.color}" stroke-width="${d.dash ? 2 : 3}" ${d.dash ? 'stroke-dasharray="6 5"' : ''} stroke-linejoin="round"/>`;
    ends.push({ ...d, y: Y(S[d.id][last - 1]) });
  }
  // spread end labels so they do not overlap
  ends.sort((a, c) => a.y - c.y);
  ends[0].ly = ends[0].y;
  for (let i = 1; i < ends.length; i++) ends[i].ly = Math.max(ends[i].y, ends[i - 1].ly + 18);
  for (const e of ends) b += `<text x="${px1 + 10}" y="${e.ly + 5}" style="fill:${e.color}">${esc(e.name)}</text>`;
  write('cereal-yields.svg', svg({
    h: H,
    title: 'Cereal yields in Ethiopia, Uganda, Tanzania and Kenya compared with South Asia and the world',
    desc: defs.map((d) => `${d.name}: ${fmt(S[d.id][first])} kg/ha in 1991 to ${fmt(S[d.id][last - 1])} in ${last - 1}`).join('; '),
    body: b,
  }));
}

// ---------- 4. fertilizer ----------

async function chartFertilizer() {
  const ids = ['KEN', 'ETH', 'RWA', 'TZA', 'UGA', 'EAS', 'SAS', 'WLD', 'SSF'];
  const f = await series(ids, 'AG.CON.FERT.ZS');
  const v = (id) => avg([2021, 2022, 2023].map((yr) => f[id][yr]).filter((x) => x != null));
  const names = { KEN: 'Kenya', ETH: 'Ethiopia', RWA: 'Rwanda', TZA: 'Tanzania', UGA: 'Uganda' };
  const east = Object.keys(names).map((id) => ({ id, name: names[id], v: v(id), c: 'var(--rust)' })).sort((a, c) => c.v - a.v);
  const ref = [['EAS', 'East Asia & Pacific'], ['SAS', 'South Asia'], ['WLD', 'World'], ['SSF', 'Sub-Saharan Africa']].map(([id, name]) => ({ id, name, v: v(id), c: 'var(--gray)' })).sort((a, c) => c.v - a.v);
  console.log('fertilizer 2021-23 avg', [...east, ...ref].map((r) => `${r.name} ${fmt(r.v)}`).join(', '));

  const x0 = 172, scale = 1.05, rowH = 36, top = 92;
  const rows = [...east, { gap: true }, ...ref];
  const H = top + rows.length * rowH + 30;
  let b = `<text class="title" x="0" y="26">East Africa uses far less fertilizer than Asia</text>`;
  b += `<text x="0" y="50">Kg of fertilizer per hectare of arable land, 2021–23 average</text>`;
  for (const p of [0, 100, 200, 300]) b += `<line class="grid" x1="${x0 + p * scale}" x2="${x0 + p * scale}" y1="${top - 6}" y2="${H - 26}"/><text class="mid" x="${x0 + p * scale}" y="${H - 8}">${p}</text>`;
  rows.forEach((r, i) => {
    const y = top + i * rowH;
    if (r.gap) { b += `<text x="0" y="${y + 22}">For comparison</text>`; return; }
    b += `<text class="name" x="0" y="${y + 20}">${esc(r.name)}</text><rect x="${x0}" y="${y + 3}" width="${Math.max(r.v * scale, 2)}" height="22" fill="${r.c}"/>`;
    b += `<text class="val" x="${x0 + r.v * scale + 8}" y="${y + 20}">${fmt(r.v)}</text>`;
  });
  write('fertilizer-use.svg', svg({
    h: H,
    title: 'Fertilizer use per hectare in East Africa compared with other regions',
    desc: [...east, ...ref].map((r) => `${r.name}: ${fmt(r.v)} kg/ha`).join('; '),
    body: b,
  }));
}

chartPoverty();
await chartJobs();
await chartYields();
await chartFertilizer();
