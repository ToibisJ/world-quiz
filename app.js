'use strict';

const SESSION = 20;
const PER_CONTINENT = 4;
const OPTIONS = 10;
const CONTINENTS = { eu: 'אירופה', as: 'אסיה', af: 'אפריקה', am: 'אמריקה', oc: 'אוקיאניה' };
const DEG = 180 / Math.PI;

const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* אין אחסון, המשחק ממשיך */ } },
};

let countries = [];       // רשומות המשחק
let worldFeatures = [];   // כל הצורות לציור
let stats = store.get('wq-stats', {});
let state = null;

/* ---------- טעינה ---------- */

async function load() {
  const [topo, list] = await Promise.all([
    fetch('data/world-50m.json').then((r) => r.json()),
    fetch('data/countries.json').then((r) => r.json()),
  ]);
  worldFeatures = topojson.feature(topo, topo.objects.countries).features;
  const byId = new Map(worldFeatures.map((f) => [f.id, f]));
  countries = list.filter((c) => byId.has(c.id)).map((c) => {
    const feature = byId.get(c.id);
    const geo = coreGeometry(feature);
    return { ...c, feature, center: d3.geoCentroid(geo), geo };
  });
  for (const c of countries) c.radius = angularRadius(c.geo, c.center);
  for (const c of countries) {
    const byDist = countries
      .filter((o) => o !== c)
      .map((o) => [o, d3.geoDistance(c.center, o.center)])
      .sort((a, b) => a[1] - b[1]);
    c.near = byDist.slice(0, OPTIONS - 1).map((x) => x[0]);
    c.nearDeg = byDist[0][1] * DEG;   // מרחק לשכנה הקרובה, כדי שאיים יקבלו הקשר של יבשה
  }
}

// החלק המרכזי של המדינה: בלי שטחים רחוקים מעבר לים (גיאנה הצרפתית, אלסקה וכדומה)
function coreGeometry(feature) {
  const g = feature.geometry;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  const items = polys.map((p) => {
    const f = { type: 'Polygon', coordinates: p };
    return { p, a: d3.geoArea(f), c: d3.geoCentroid(f) };
  }).sort((x, y) => y.a - x.a);
  const main = items[0];
  const keep = items.filter((it) => {
    if (it === main) return true;
    const d = d3.geoDistance(it.c, main.c) * DEG;
    return d < 30 && (it.a >= main.a * 0.02 || d < 10);
  });
  return { type: 'MultiPolygon', coordinates: keep.map((k) => k.p) };
}

function angularRadius(geo, center) {
  let max = 0;
  for (const poly of geo.coordinates) {
    const ring = poly[0];
    const step = Math.max(1, Math.floor(ring.length / 200));
    for (let i = 0; i < ring.length; i += step) {
      const d = d3.geoDistance(center, ring[i]);
      if (d > max) max = d;
    }
  }
  return max * DEG;
}

/* ---------- בחירת סשן ---------- */

function weight(c) {
  const s = stats[c.id];
  if (!s) return 2;                       // עוד לא נראתה
  let w = 1;
  if (s.c < 2) w += 3;                    // המדינה עוד לא נלמדה
  if (s.k < 2) w += 2;                    // הבירה עוד לא נלמדה
  return w;
}

function pickWeighted(pool, n) {
  const out = [];
  const items = pool.slice();
  while (out.length < n && items.length) {
    const total = items.reduce((s, c) => s + weight(c), 0);
    let r = Math.random() * total;
    let i = 0;
    for (; i < items.length; i++) { r -= weight(items[i]); if (r <= 0) break; }
    out.push(items.splice(Math.min(i, items.length - 1), 1)[0]);
  }
  return out;
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function newSession() {
  const picks = [];
  for (const k of Object.keys(CONTINENTS)) {
    picks.push(...pickWeighted(countries.filter((c) => c.c === k), PER_CONTINENT));
  }
  return shuffle(picks).slice(0, SESSION);
}

/* ---------- מפה ---------- */

const svg = d3.select('#map');
const g = svg.append('g');
const zoom = d3.zoom().scaleExtent([1, 14]).on('zoom', (e) => {
  g.attr('transform', e.transform);
  overlays(e.transform.k);
});
svg.call(zoom).on('dblclick.zoom', null);
let projection = null;
let view = { area: 0, kWorld: 1 };

// טבעת, נקודת בירה ותווית שומרות על גודל קבוע בזמן זום
function overlays(k) {
  const ring = document.getElementById('ring');
  if (ring) {
    ring.setAttribute('r', 18 / k);
    ring.style.display = view.area * k * k < 250 ? '' : 'none';
  }
  g.selectAll('.capdot').attr('r', 5 / k);
  g.selectAll('.caplabel')
    .attr('font-size', 13 / k)
    .attr('stroke-width', 3 / k)
    .attr('dy', -10 / k);
}

function drawMap(c) {
  const box = $('mapwrap').getBoundingClientRect();
  const w = box.width, h = box.height, pad = 14;
  svg.attr('viewBox', `0 0 ${w} ${h}`);

  const r = Math.max(c.radius * 1.12, 4, Math.min(c.nearDeg * 0.8, 18));
  projection = d3.geoOrthographic()
    .rotate([-c.center[0], -c.center[1]])
    .fitExtent([[pad, pad], [w - pad, h - pad]], d3.geoCircle().center(c.center).radius(r)());
  const path = d3.geoPath(projection);
  // כמה אפשר להקטין: עד שכל כדור הארץ נכנס במסך
  view.kWorld = Math.min(1, (Math.min(w, h) / 2 - 6) / projection.scale());
  zoom.scaleExtent([view.kWorld, 14]);

  g.selectAll('*').remove();
  g.append('path').attr('class', 'sphere').attr('d', path({ type: 'Sphere' }));
  g.append('path').attr('class', 'grat').attr('d', path(d3.geoGraticule10()));
  const visible = worldFeatures.filter((f) => f.id !== c.id && d3.geoDistance(d3.geoCentroid(f), c.center) < 2.2);
  g.append('g').selectAll('path').data(visible).join('path').attr('class', 'land').attr('d', path);
  g.append('path').attr('class', 'target').attr('id', 'target').attr('d', path(c.feature));

  // מדינה זעירה: טבעת סביבה כדי שאפשר יהיה לראות אותה
  // טבעת סביב המדינה: מופיעה כשהיא קטנה מכדי לראות אותה, גם אחרי הקטנה
  const [x, y] = projection(c.center);
  view.area = path.area(c.feature);
  g.append('circle').attr('class', 'ring').attr('id', 'ring').attr('cx', x).attr('cy', y).attr('r', 18);
  svg.call(zoom.transform, d3.zoomIdentity);
  overlays(1);
}

function zoomTo(k) {
  const box = $('mapwrap').getBoundingClientRect();
  const t = d3.zoomIdentity.translate(box.width / 2 * (1 - k), box.height / 2 * (1 - k)).scale(k);
  svg.transition().duration(350).call(zoom.transform, t);
}

function showCapital(c) {
  if (!c.cap) return;
  const [x, y] = projection(c.cap);
  g.append('circle').attr('class', 'capdot').attr('cx', x).attr('cy', y);
  const w = $('mapwrap').getBoundingClientRect().width;
  const anchor = x > w * 0.7 ? 'end' : x < w * 0.3 ? 'start' : 'middle';
  g.append('text').attr('class', 'caplabel').attr('x', x).attr('y', y)
    .attr('text-anchor', anchor).text(c.capHe);
  overlays(d3.zoomTransform(svg.node()).k);
}

$('recenter').addEventListener('click', () => svg.transition().duration(300).call(zoom.transform, d3.zoomIdentity));
$('zoom-in').addEventListener('click', () => svg.transition().duration(300).call(zoom.scaleBy, 2.5));
$('zoom-out').addEventListener('click', () => svg.transition().duration(300).call(zoom.scaleBy, 1 / 2.5));
$('world').addEventListener('click', () => zoomTo(view.kWorld));

/* ---------- זרימת המשחק ---------- */

function mode() { return $('mode-country').checked ? 'country' : 'both'; }

function start() {
  store.set('wq-mode', mode());
  state = { list: newSession(), i: 0, score: 0, misses: [], mode: mode() };
  show('game');
  ask();
}

function ask() {
  const c = state.list[state.i];
  state.stage = 'country';
  state.first = true;
  $('qnum').textContent = `${state.i + 1}/${SESSION}`;
  $('cont').textContent = CONTINENTS[c.c];
  $('score').textContent = state.score;
  $('next').hidden = true;
  $('prompt').textContent = 'איזו מדינה מסומנת במפה?';
  $('feedback').textContent = '';
  drawMap(c);
  renderOptions(shuffle([c, ...c.near]), (o) => o.he, (o) => o.en, c);
}

function renderOptions(items, label, sub, answer) {
  const box = $('options');
  box.innerHTML = '';
  for (const o of items) {
    const b = document.createElement('button');
    b.className = 'opt';
    b.type = 'button';
    b.textContent = label(o);
    b.addEventListener('click', () => choose(b, o === answer, o, sub));
    box.appendChild(b);
  }
}

function addSub(b, text) {
  const s = document.createElement('small');
  s.textContent = text;
  b.appendChild(s);
}

function choose(btn, correct, o, sub) {
  const c = state.list[state.i];
  if (!correct) {
    btn.classList.add('wrong', 'shake');
    btn.disabled = true;
    addSub(btn, sub(o));
    if (state.first) {
      state.first = false;
      state.misses.push({ c, stage: state.stage });
    }
    return;
  }

  btn.classList.add('right');
  addSub(btn, sub(o));
  document.querySelectorAll('.opt').forEach((b) => { b.disabled = true; });
  const s = stats[c.id] || (stats[c.id] = { c: 0, k: 0 });

  if (state.stage === 'country') {
    s.c = state.first ? s.c + 1 : 0;
    if (state.first) state.score += state.mode === 'both' ? 3 : 5;
    $('target').classList.add('done');
    const ring = $('ring'); if (ring) ring.classList.add('done');
    $('feedback').innerHTML = '';
    $('feedback').append(`נכון, זו ${c.he} · `, span('en', c.en));
    $('score').textContent = state.score;
    store.set('wq-stats', stats);
    setTimeout(askCapital, 900);
  } else {
    s.k = state.first ? s.k + 1 : 0;
    if (state.first && state.mode === 'both') state.score += 2;
    $('score').textContent = state.score;
    showCapital(c);
    $('feedback').innerHTML = '';
    $('feedback').append(`נכון, הבירה של ${c.he} היא ${c.capHe} · `, span('en', c.capEn));
    if (c.note) $('feedback').append(span('note', c.note));
    store.set('wq-stats', stats);
    $('next').textContent = state.i + 1 < SESSION ? 'המדינה הבאה' : 'לתוצאה';
    $('next').hidden = false;
    $('next').focus({ preventScroll: true });
  }
}

function span(cls, text) {
  const s = document.createElement('span');
  s.className = cls;
  s.textContent = text;
  return s;
}

function askCapital() {
  const c = state.list[state.i];
  state.stage = 'capital';
  state.first = true;
  $('prompt').textContent = state.mode === 'both'
    ? `מה עיר הבירה של ${c.he}?`
    : `מה עיר הבירה של ${c.he}? (תרגול, בלי נקודות)`;
  renderOptions(shuffle([c, ...c.near]), (o) => o.capHe, (o) => o.capEn, c);
}

function next() {
  state.i += 1;
  if (state.i < SESSION) ask(); else finish();
}

function finish() {
  const best = store.get('wq-best', {});
  const prev = best[state.mode] || 0;
  if (state.score > prev) { best[state.mode] = state.score; store.set('wq-best', best); }
  $('final').textContent = state.score;
  const s = state.score;
  $('verdict').textContent = s === 100 ? 'מושלם. כל המדינות וכל הבירות בניסיון הראשון.'
    : s >= 80 ? 'יפה מאוד. המדינות שפספסת יחזרו בסשנים הבאים.'
    : s >= 50 ? 'בדרך הנכונה. המדינות שפספסת יחזרו בסשנים הבאים עד שתדע אותן.'
    : 'זו התחלה. המדינות שפספסת יחזרו בסשנים הבאים עד שתדע אותן.';
  const ul = $('misses');
  ul.innerHTML = '';
  $('miss-title').hidden = state.misses.length === 0;
  for (const m of state.misses) {
    const li = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = m.stage === 'country' ? m.c.he : `${m.c.capHe} (הבירה של ${m.c.he})`;
    const kind = document.createElement('small');
    kind.textContent = m.stage === 'country' ? 'מדינה' : 'בירה';
    li.append(name, kind);
    ul.appendChild(li);
  }
  show('end');
}

/* ---------- מסכים ---------- */

function show(id) {
  for (const s of ['home', 'game', 'end']) $(s).hidden = s !== id;
  if (id === 'home') renderHome();
  window.scrollTo(0, 0);
}

function renderHome() {
  const ul = $('continents');
  ul.innerHTML = '';
  for (const [k, name] of Object.entries(CONTINENTS)) {
    const all = countries.filter((c) => c.c === k);
    const learned = all.filter((c) => stats[c.id] && stats[c.id].c >= 2 && stats[c.id].k >= 2).length;
    const li = document.createElement('li');
    const label = document.createElement('span'); label.textContent = name;
    const meter = document.createElement('span'); meter.className = 'meter';
    const bar = document.createElement('i'); bar.style.width = `${(learned / all.length) * 100}%`;
    meter.appendChild(bar);
    const num = document.createElement('span'); num.className = 'num'; num.textContent = `${learned}/${all.length}`;
    li.append(label, meter, num);
    ul.appendChild(li);
  }
  const best = store.get('wq-best', {});
  const parts = [];
  if (best.both) parts.push(`מדינה ובירה ${best.both}`);
  if (best.country) parts.push(`מדינות בלבד ${best.country}`);
  $('best').textContent = parts.length ? `השיא שלך: ${parts.join(' · ')}` : '';
}

/* ---------- אופליין ---------- */

function registerOffline() {
  if (!('serviceWorker' in navigator)) { $('offline-status').textContent = ''; return; }
  // גרסה חדשה נכנסה לתוקף: טוענים מחדש פעם אחת, אבל לא באמצע סשן
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded || !$('game').hidden) return;
    reloaded = true;
    window.location.reload();
  });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(() => navigator.serviceWorker.ready).then(() => {
    $('offline-status').textContent = 'שמור בטלפון: המשחק עובד גם בלי אינטרנט.';
  }).catch(() => { $('offline-status').textContent = ''; });
}

/* ---------- התקנה בטלפון ---------- */

let installEvent = null;
const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function setupInstall() {
  if (standalone()) return;                      // כבר מותקן
  if (isIOS) { $('install-box').hidden = false; return; }
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installEvent = e;
    $('install-box').hidden = false;
  });
  window.addEventListener('appinstalled', () => { $('install-box').hidden = true; });
}

$('install').addEventListener('click', async () => {
  if (installEvent) {
    installEvent.prompt();
    const { outcome } = await installEvent.userChoice;
    installEvent = null;
    if (outcome === 'accepted') $('install-box').hidden = true;
  } else {
    $('ios-hint').hidden = !$('ios-hint').hidden;
  }
});
setupInstall();

/* ---------- הפעלה ---------- */

$('start').addEventListener('click', start);
$('again').addEventListener('click', start);
$('home-btn').addEventListener('click', () => show('home'));
$('quit').addEventListener('click', () => show('home'));
$('next').addEventListener('click', next);
if (store.get('wq-mode', 'both') === 'country') $('mode-country').checked = true;

load().then(() => {
  $('loading').hidden = true;
  show('home');
  registerOffline();
}).catch(() => {
  $('loading').textContent = 'המפה לא נטענה. בפתיחה הראשונה צריך חיבור לאינטרנט.';
});
