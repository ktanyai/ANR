'use strict';
/* Приложение для планирования питания и отслеживания прогресса. Данные хранятся локально на устройстве (localStorage). */

const LS_KEY = 'pohudenie_v1';
const MODELS = [['claude-sonnet-5-5', 'Claude Sonnet 5.5 — быстрый'], ['claude-opus-5-5', 'Claude Opus 5.5 — самый умный'], ['claude-haiku-5-5', 'Claude Haiku 5.5 — самый дешёвый']];

const DEFAULTS = {
  settings: {
    name: 'Вы', startDate: new Date().toISOString().slice(0, 10), endDate: '',
    startWeight: 70, goal: 65, bonus: 63, planTo: 'goal',
    kcal: 1800, water: 2, excluded: [],
    apiKey: '', model: 'claude-sonnet-5-5'
  },
  weights: {},
  diary: {},
  shopping: {},
  chat: [],
  ui: {}
};

/* ---------- storage ---------- */
function load() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return JSON.parse(JSON.stringify(DEFAULTS));
    const s = JSON.parse(raw);
    const d = JSON.parse(JSON.stringify(DEFAULTS));
    return { ...d, ...s, settings: { ...d.settings, ...(s.settings || {}) }, ui: s.ui || {} };
  } catch (e) { return JSON.parse(JSON.stringify(DEFAULTS)); }
}
let S = load();
function save() { try { localStorage.setItem(LS_KEY, JSON.stringify(S)); } catch (e) { toast('Не удалось сохранить'); } }

/* ---------- dates ---------- */
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const diffDays = (a, b) => Math.round((parse(ymd(b)) - parse(ymd(a))) / 86400000);
const todayKey = () => ymd(new Date());
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MONTHS_N = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const WD = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
const WD_FULL = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
const fmtDate = (k, withWd = true) => { const d = parse(k); return (withWd ? WD[d.getDay()] + ', ' : '') + d.getDate() + ' ' + MONTHS[d.getMonth()]; };
const menuIndex = k => (parse(k).getDay() + 6) % 7; // Пн = 0
const kg = (n, digits = 1) => (Math.round(n * 10 ** digits) / 10 ** digits).toFixed(digits).replace('.', ',');
const num = s => parseFloat(String(s).replace(',', '.'));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- icons ---------- */
const IC = {
  flame: '<path d="M12 21c-4 0-7-2.7-7-6.5 0-3.5 3-5.5 4-9 2 1.5 3 3.5 3 5 1-1 1.5-2 1.5-3 2.5 2 5.5 4.5 5.5 7 0 3.8-3 6.5-7 6.5z"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  drop: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
  cal: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  left: '<path d="M15 6l-6 6 6 6"/>', right: '<path d="M9 6l6 6-6 6"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
  send: '<path d="M5 12h14M13 6l6 6-6 6"/>', cart: '<path d="M4 5h2l2 11h10l2-8H7"/><circle cx="10" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>', menu: '<path d="M5 7h14M5 12h14M5 17h9"/>',
  book: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/>', target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',
  trash: '<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>'
};
const ic = (n, extra = '') => `<svg class="i" viewBox="0 0 24 24" ${extra}>${IC[n]}</svg>`;

/* ---------- domain ---------- */
const st = () => S.settings;
function weightEntries() { return Object.entries(S.weights).filter(([, w]) => w > 0).sort(([a], [b]) => a < b ? -1 : 1).map(([k, w]) => ({ k, d: parse(k), w })); }
function latestWeight(upTo = todayKey()) { const e = weightEntries().filter(x => x.k <= upTo); return e.length ? e[e.length - 1] : null; }
function dayData(k) { if (!S.diary[k]) S.diary[k] = { items: [], water: 0 }; return S.diary[k]; }
function peekDay(k) { return S.diary[k] || { items: [], water: 0 }; }
function eatenKcal(k) { return peekDay(k).items.reduce((a, b) => a + (b.kcal || 0), 0); }
function planTarget() { return st().planTo === 'bonus' ? st().bonus : st().goal; }
function isDone(k) { const ate = eatenKcal(k); return (S.weights[k] > 0 && k <= todayKey()) || (ate > 0 && ate <= st().kcal * 1.1); }
function planWeightAt(k) { const s = parse(st().startDate), e = parse(st().endDate); const t = Math.min(1, Math.max(0, diffDays(s, parse(k)) / Math.max(1, diffDays(s, e)))); return st().startWeight - (st().startWeight - planTarget()) * t; }
function totalDays() { return diffDays(parse(st().startDate), parse(st().endDate)) + 1; }
function dayN() { return Math.min(totalDays(), Math.max(0, diffDays(parse(st().startDate), new Date()) + 1)); }
function eatenPlanIdx(k) { return new Set(peekDay(k).items.filter(i => i.plan != null).map(i => i.plan)); }

function forecast() {
  const e = weightEntries().filter(x => x.k >= st().startDate);
  if (e.length < 3) return null;
  const s0 = parse(st().startDate);
  const pts = e.slice(-14).map(x => ({ x: diffDays(s0, x.d), y: x.w }));
  const n = pts.length, mx = pts.reduce((a, p) => a + p.x, 0) / n, my = pts.reduce((a, p) => a + p.y, 0) / n;
  const sxx = pts.reduce((a, p) => a + (p.x - mx) ** 2, 0);
  const slope = sxx ? pts.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0) / sxx : 0;
  const lastX = pts[n - 1].x, span = lastX - pts[0].x;
  const trendNow = my + slope * (lastX - mx);
  const raw = -slope * 7;
  let weekly = Math.max(0, Math.min(raw, 1.0));
  if (span < 10) weekly = Math.min(weekly, 0.7); // первые дни уходит вода — дальше темп ниже
  const lastDate = e[e.length - 1].d, end = parse(st().endDate);
  const daysLeft = Math.max(0, diffDays(lastDate, end));
  const proj = trendNow - weekly / 7 * daysLeft;
  const band = 0.25 + 0.012 * daysLeft;
  let goalDate = null, goalReached = trendNow <= st().goal;
  if (!goalReached && weekly > 0.05) goalDate = addDays(lastDate, Math.ceil((trendNow - st().goal) / (weekly / 7)));
  return { trendNow, weekly, raw, proj, lo: proj - band, hi: proj + band, goalDate, goalReached, lastX, lastDate, daysLeft, n: e.length };
}

/* ---------- UI helpers ---------- */
let route = 'home';
function toast(t) { const el = document.createElement('div'); el.className = 'toast'; el.textContent = t; document.body.appendChild(el); setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }, 1600); }
function go(r, opts = {}) { if (!opts.fromPop && r !== route) history.pushState({ r }, ''); route = r; render(); if (!opts.keepScroll) window.scrollTo(0, 0); if (opts.focus) setTimeout(() => { const el = document.getElementById(opts.focus); if (el) el.focus(); }, 50); }
function render() {
  const v = document.getElementById('view');
  v.className = route === 'coach' ? 'chat' : '';
  v.innerHTML = VIEWS[route]();
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.go === route));
  if (route === 'coach') { const box = document.getElementById('chatEnd'); if (box) box.scrollIntoView(); }
  if (AFTER[route]) AFTER[route]();
}

/* ---------- views ---------- */
const VIEWS = {};
const AFTER = {};

VIEWS.home = () => {
  const s = st(), tk = todayKey(), lw = latestWeight();
  const cur = lw ? lw.w : s.startWeight;
  const lost = s.startWeight - cur;
  const pct = Math.max(0, Math.min(1, lost / Math.max(0.1, s.startWeight - s.goal)));
  const h = new Date().getHours();
  const hello = h < 5 ? 'Доброй ночи!' : h < 12 ? 'Доброе утро!' : h < 18 ? 'Добрый день!' : 'Добрый вечер!';
  const monday = addDays(new Date(), -menuIndex(tk));
  let doneWeek = 0;
  const week = [...Array(7)].map((_, i) => { const d = addDays(monday, i), k = ymd(d); const done = isDone(k) && k <= tk; if (done) doneWeek++; const cls = k === tk ? 'today' : done ? 'done' : ''; return `<button type="button" class="day ${cls}" data-act="openDay" data-k="${k}"><span>${WD[d.getDay()]}</span><b>${d.getDate()}</b></button>`; }).join('');
  const f = forecast();
  const tip = !lw || weightEntries().length < 3
    ? 'Взвешивайтесь каждое утро натощак — после трёх записей я построю прогноз.'
    : f.weekly >= 0.3 ? `Темп ${kg(f.weekly)} кг в неделю. ${f.goalReached ? 'Цель уже достигнута — можно идти к бонусной!' : f.goalDate ? 'До ' + kg(s.goal) + ' кг — примерно к ' + fmtDate(ymd(f.goalDate), false) + '.' : ''}`
      : 'Темп пока небольшой. Проверьте калории в дневнике и добавьте ходьбы — спросите меня, что поправить.';
  const eaten = eatenKcal(tk), dd = peekDay(tk);
  const mi = menuIndex(tk), meals = PLAN_MENU[mi].meals, eatenIdx = eatenPlanIdx(tk);
  const nextI = meals.findIndex((m, i) => !eatenIdx.has(i));
  const next = nextI >= 0 ? meals[nextI] : null;
  const doneTotal = [...Array(Math.max(0, dayN()))].filter((_, i) => isDone(ymd(addDays(parse(s.startDate), i)))).length;
  return `
  <div class="row">
    <button type="button" class="avatar" data-go="goals" aria-label="Цель и настройки">${esc(s.name[0] || 'Т')}</button>
    <div class="grow"><div class="muted small">${hello}</div><div class="sb" style="font-size:20px">${esc(s.name)}</div></div>
    <span class="pill-lime">${ic('flame', 'style="width:18px;height:18px"')}День ${Math.max(1, dayN())} из ${totalDays()}</span>
  </div>
  <button type="button" class="ask" data-go="coach"><span class="ring sm"></span><span class="grow">Спросить ИИ: чем заменить продукт…</span><span class="icon-btn lime">${ic('mic')}</span></button>
  <div class="card" style="padding:20px">
    <div class="between"><span class="muted">${lw && lw.k === tk ? 'Вес сегодня' : 'Последний вес'}</span><button type="button" class="btn white xs" data-act="logWeight">Внести вес</button></div>
    <div class="row" style="align-items:baseline;gap:8px"><span class="big lime">${kg(cur)}</span><span class="lime" style="font-size:20px">кг</span><span class="grow"></span><span class="sb small ${lost >= 0 ? 'green' : 'orange'}">${lost >= 0 ? '−' : '+'}${kg(Math.abs(lost))} кг</span></div>
    <div class="track"><i style="width:${Math.round(pct * 100)}%"></i></div>
    <div class="between small dim"><span>Старт ${kg(s.startWeight)} кг</span><span>Цель ${kg(s.goal)} кг · бонус ${kg(s.bonus)}</span></div>
  </div>
  <div class="between"><h2>Неделя</h2><span class="dim"><span class="green">${doneWeek}</span>/7 дней по плану</span></div>
  <div class="days">${week}</div>
  <div class="card ai" style="flex-direction:row;align-items:center;padding:14px 16px"><span class="ring"></span><span style="font-size:14px;line-height:1.4">${tip}</span></div>
  <div class="tiles">
    <button type="button" class="tile hl" data-go="diary">${ic('flame')}<span class="small">Ккал</span><span class="v">${eaten}<small> /${s.kcal}</small></span></button>
    <button type="button" class="tile" data-go="diary"><span class="muted">${ic('drop')}</span><span class="small muted">Вода</span><span class="v">${kg(dd.water)}<small class="dim"> /${kg(s.water)} л</small></span></button>
    <button type="button" class="tile" data-go="calendar"><span class="muted">${ic('cal')}</span><span class="small muted">По плану</span><span class="v">${doneTotal}<small class="dim"> /${Math.max(1, dayN())} дн</small></span></button>
  </div>
  ${next ? `<div class="card" style="flex-direction:row;align-items:center">
    <button type="button" class="grow" style="text-align:left;display:flex;flex-direction:column;gap:6px" data-go="menu"><span class="small lime">Следующий приём · ${next.time}</span><span class="sb" style="font-size:18px">${next.title}</span><span class="small muted">${esc(next.items.map(i => i[0] + ' ' + i[1]).join(', '))} · ${next.kcal} ккал</span></button>
    <button type="button" class="icon-btn lime" data-act="eatPlan" data-k="${tk}" data-i="${nextI}" aria-label="Отметить как съеденное">${ic('check')}</button></div>`
    : `<div class="card ai"><span class="sb">Все приёмы пищи на сегодня отмечены 🎉</span></div>`}
  <div class="grid2">
    <button type="button" class="btn ghost" data-go="menu">${ic('book')}Меню</button>
    <button type="button" class="btn ghost" data-go="goals">${ic('target')}Цель</button>
  </div>`;
};

function chartSVG(f) {
  const s = st(), s0 = parse(s.startDate), e0 = parse(s.endDate), total = Math.max(1, diffDays(s0, e0));
  const ent = weightEntries().filter(x => x.k >= s.startDate && x.k <= s.endDate);
  const ws = ent.map(x => x.w).concat([s.startWeight, planTarget(), s.goal]);
  if (f) ws.push(f.lo, f.hi);
  let ymin = Math.floor(Math.min(...ws) - 0.3), ymax = Math.ceil(Math.max(...ws) + 0.3);
  if (ymax - ymin < 3) ymin = ymax - 3;
  const W = 330, H = 200, L = 24, R = 8, T = 10, B = 26;
  const X = d => L + (W - L - R) * d / total, Y = w => T + (H - T - B) * (ymax - w) / (ymax - ymin);
  let g = '';
  for (let w = ymin; w <= ymax; w++) g += `<line x1="${L}" y1="${Y(w)}" x2="${W - R}" y2="${Y(w)}" stroke="#2E3133" stroke-dasharray="3 4"/><text x="0" y="${Y(w) + 3}" font-size="10" fill="#A4A49C">${w}</text>`;
  g += `<line x1="${L}" y1="${Y(s.goal)}" x2="${W - R}" y2="${Y(s.goal)}" stroke="#B2EE37" stroke-opacity=".55" stroke-dasharray="6 4"/><text x="${W - R - 40}" y="${Y(s.goal) - 5}" font-size="10" fill="#B2EE37">цель ${kg(s.goal, s.goal % 1 ? 1 : 0)}</text>`;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(t => Math.round(total * t));
  ticks.forEach(t => { const d = addDays(s0, t); g += `<text x="${X(t)}" y="${H - 6}" font-size="10" fill="#A4A49C" text-anchor="middle">${d.getDate()}.${pad(d.getMonth() + 1)}</text>`; });
  g += `<line x1="${X(0)}" y1="${Y(s.startWeight)}" x2="${X(total)}" y2="${Y(planTarget())}" stroke="#7C7C74" stroke-width="1.5" stroke-dasharray="5 5"/>`;
  const td = diffDays(s0, new Date());
  if (td >= 0 && td <= total) g += `<rect x="${X(td) - 8}" y="${T}" width="16" height="${H - T - B}" rx="8" fill="#B2EE37" fill-opacity=".1"/>`;
  if (f) {
    const x1 = X(f.lastX), xe = X(total);
    g += `<polygon points="${x1},${Y(f.trendNow)} ${xe},${Y(f.hi)} ${xe},${Y(f.lo)}" fill="#58F670" fill-opacity=".14"/>`;
    g += `<line x1="${x1}" y1="${Y(f.trendNow)}" x2="${xe}" y2="${Y(f.proj)}" stroke="#58F670" stroke-width="2.5" stroke-dasharray="2 5" stroke-linecap="round"/><circle cx="${xe}" cy="${Y(f.proj)}" r="4" fill="#58F670"/>`;
  }
  if (ent.length) {
    const pts = ent.map(x => `${X(diffDays(s0, x.d))},${Y(x.w)}`).join(' ');
    g += `<polyline points="${pts}" fill="none" stroke="#B2EE37" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`;
    const l = ent[ent.length - 1];
    g += `<circle cx="${X(diffDays(s0, l.d))}" cy="${Y(l.w)}" r="6" fill="#0F1012" stroke="#B2EE37" stroke-width="3"/>`;
  }
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="График веса и прогноз">${g}</svg>`;
}

VIEWS.progress = () => {
  const s = st(), f = forecast(), lw = latestWeight();
  const cur = lw ? lw.w : s.startWeight, lost = s.startWeight - cur;
  const ent = weightEntries().slice().reverse();
  const logRows = ent.map((x, i) => { const prev = ent[i + 1]; const d = prev ? x.w - prev.w : null; return `<div class="li"><span class="grow">${fmtDate(x.k)}</span><b style="width:60px">${kg(x.w)}</b><span style="width:52px;text-align:right" class="${d == null ? 'dim' : d <= 0 ? 'green' : 'orange'}">${d == null ? 'старт' : (d <= 0 ? '−' : '+') + kg(Math.abs(d))}</span><button type="button" class="x" data-act="delWeight" data-k="${x.k}" aria-label="Удалить запись">${ic('x', 'style="width:16px;height:16px"')}</button></div>`; }).join('');
  const editDate = S.ui.wDate || todayKey();
  return `
  <h1 class="center">Прогресс</h1>
  <div class="tiles">
    <div class="tile"><span class="small muted">Сброшено</span><span class="v">${kg(Math.max(0, lost))}<small> кг</small></span></div>
    <div class="tile hl"><span class="small">Темп</span><span class="v">${f ? '−' + kg(f.weekly) : '—'}<small> кг/нед</small></span></div>
    <div class="tile"><span class="small muted">До цели</span><span class="v">${kg(Math.max(0, cur - s.goal))}<small> кг</small></span></div>
  </div>
  <div class="card">
    <div><div class="muted small">Сейчас</div><div><span class="lime sb" style="font-size:40px;letter-spacing:-1px">${kg(cur)}</span> <span class="lime">кг</span></div></div>
    ${chartSVG(f)}
    <div class="row xs muted" style="flex-wrap:wrap;gap:14px"><span class="row" style="gap:6px"><i style="width:14px;height:3px;background:#B2EE37;border-radius:2px;display:inline-block"></i>Мой вес</span><span class="row" style="gap:6px"><i style="width:14px;border-top:2px dashed #7C7C74;display:inline-block"></i>План до ${kg(planTarget(), 0)}</span><span class="row" style="gap:6px"><i style="width:14px;border-top:3px dotted #58F670;display:inline-block"></i>Прогноз</span></div>
  </div>
  <div class="card ai">
    <div class="row"><span class="ring sm"></span><span class="sb grow">Прогноз</span><span class="xs dim">по ${f ? f.n : weightEntries().length} взвеш.</span></div>
    ${f ? `<div class="grid2">
      <div style="background:rgba(15,16,18,.5);border-radius:18px;padding:12px"><div class="xs muted">${fmtDate(s.endDate, false)}</div><div class="green sb" style="font-size:22px">${kg(f.proj)} кг</div><div class="xs dim">от ${kg(f.lo)} до ${kg(f.hi)}</div></div>
      <div style="background:rgba(15,16,18,.5);border-radius:18px;padding:12px"><div class="xs muted">Цель ${kg(s.goal)} кг</div><div class="lime sb" style="font-size:22px">${f.goalReached ? 'есть!' : f.goalDate ? '~' + f.goalDate.getDate() + ' ' + MONTHS[f.goalDate.getMonth()].slice(0, 3) : '—'}</div><div class="xs dim">${f.goalReached ? 'цель достигнута' : f.goalDate ? (f.goalDate <= parse(s.endDate) ? 'успеваете к сроку' : 'позже срока') : 'темп слишком мал'}</div></div>
    </div>
    <button type="button" class="btn lime sm" style="align-self:flex-start" data-act="askForecast">${ic('spark', 'style="width:16px;height:16px"')}Разобрать с ИИ</button>`
    : `<div style="font-size:14px;line-height:1.45">Внесите хотя бы 3 взвешивания — и я посчитаю, к какому весу вы придёте к ${fmtDate(s.endDate, false)}.</div>`}
  </div>
  <div class="card">
    <span class="sb">Внести вес</span>
    <div class="grid2"><div><label for="wDate">Дата</label><input id="wDate" type="date" value="${editDate}" max="${todayKey()}"></div><div><label for="wVal">Вес, кг</label><input id="wVal" type="text" inputmode="decimal" placeholder="70,4" value="${S.weights[editDate] ? kg(S.weights[editDate]) : ''}"></div></div>
    <button type="button" class="btn white block" data-act="saveWeight">Сохранить</button>
    <span class="xs dim">Утром, натощак, после туалета — так цифры честнее.</span>
  </div>
  <div class="between"><h2>Мои записи</h2><span class="small dim">${ent.length} из ${totalDays()} дней</span></div>
  <div class="list">${logRows || '<div class="empty">Пока нет записей</div>'}</div>`;
};
AFTER.progress = () => { const d = document.getElementById('wDate'); if (d) d.onchange = () => { S.ui.wDate = d.value; render(); }; };

VIEWS.diary = () => {
  const s = st(), k = S.ui.diaryDate || todayKey(), dd = peekDay(k);
  const eaten = eatenKcal(k), left = s.kcal - eaten, frac = Math.min(1, eaten / s.kcal);
  const C = 2 * Math.PI * 54;
  const meals = PLAN_MENU[menuIndex(k)].meals, eatenIdx = eatenPlanIdx(k);
  const glasses = Math.round(s.water / 0.25), filled = Math.round(dd.water / 0.25);
  const planCards = meals.map((m, i) => {
    if (eatenIdx.has(i)) {
      const it = dd.items.find(x => x.plan === i);
      return `<div class="card"><div class="row"><span class="check">${ic('check', 'style="width:16px;height:16px;stroke-width:2.5"')}</span><span class="sb grow" style="font-size:17px">${m.title}</span><b>${it.kcal} ккал</b></div><div class="small muted" style="line-height:1.6">${m.items.map(x => esc(x[0] + ' — ' + x[1])).join('<br>')}</div><button type="button" class="btn ghost xs" style="align-self:flex-start" data-act="delItem" data-k="${k}" data-id="${it.id}">Отменить</button></div>`;
    }
    return `<div class="card dashed" style="flex-direction:row;align-items:center"><span class="check off"></span><div class="grow"><div><span class="sb" style="font-size:17px">${m.title}</span> <span class="small dim">· по плану</span></div><div class="small muted">${esc(m.items.map(x => x[0] + ' ' + x[1]).join(', '))} · ${m.kcal} ккал</div></div><button type="button" class="btn lime sm" data-act="eatPlan" data-k="${k}" data-i="${i}">Съела</button></div>`;
  }).join('');
  const extras = dd.items.filter(x => x.plan == null);
  const extraList = extras.length ? `<div class="list">${extras.map(x => `<div class="li"><div class="grow"><div>${esc(x.name)}</div><div class="xs dim">${esc(x.meal || '')}${x.qty ? ' · ' + esc(x.qty) : ''}</div></div><b>${x.kcal}</b><span class="dim small">ккал</span><button type="button" class="x" data-act="delItem" data-k="${k}" data-id="${x.id}" aria-label="Удалить">${ic('x', 'style="width:16px;height:16px"')}</button></div>`).join('')}</div>` : '';
  return `
  <div class="between"><button type="button" class="icon-btn" data-act="dayShift" data-n="-1" aria-label="Предыдущий день">${ic('left')}</button>
    <div class="center"><h1 style="font-size:24px">Дневник</h1><div class="small muted">${WD_FULL[parse(k).getDay()]}, ${parse(k).getDate()} ${MONTHS[parse(k).getMonth()]}</div></div>
    <button type="button" class="icon-btn" data-act="dayShift" data-n="1" aria-label="Следующий день">${ic('right')}</button></div>
  <div class="card" style="flex-direction:row;align-items:center;gap:18px">
    <div style="position:relative;width:132px;height:132px;flex:none">
      <svg width="132" height="132" viewBox="0 0 132 132"><circle cx="66" cy="66" r="54" fill="none" stroke="#2A2D2F" stroke-width="12"/><circle cx="66" cy="66" r="54" fill="none" stroke="${left < 0 ? '#F5A04A' : '#B2EE37'}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${(C * frac).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 66 66)"/></svg>
      <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center"><b style="font-size:26px">${Math.abs(left)}</b><span class="xs muted">${left >= 0 ? 'ккал осталось' : 'ккал сверх нормы'}</span></div>
    </div>
    <div class="grow" style="display:flex;flex-direction:column;gap:10px;font-size:13px">
      <div class="between"><span class="muted">Съедено</span><b>${eaten} / ${s.kcal}</b></div>
      <div class="between"><span class="muted">Приёмов по плану</span><b>${eatenIdx.size} / 4</b></div>
      <div class="between"><span class="muted">Вне плана</span><b>${extras.reduce((a, b) => a + b.kcal, 0)} ккал</b></div>
    </div>
  </div>
  <div class="card"><div class="between"><span class="sb">Вода</span><span class="small"><b class="blue">${kg(dd.water)}</b> <span class="muted">/ ${kg(s.water)} л</span></span></div>
    <div class="water" style="grid-template-columns:repeat(${glasses},minmax(0,1fr))">${[...Array(glasses)].map((_, i) => `<button type="button" class="${i < filled ? 'on' : ''}" data-act="water" data-k="${k}" data-n="${i + 1}" aria-label="${(i + 1) * 250} мл"></button>`).join('')}</div>
    <span class="xs dim">Один квадрат — стакан 250 мл</span></div>
  ${planCards}
  ${extraList}
  <div class="card">
    <span class="sb">Добавить продукт вне плана</span>
    <div><label for="fName">Продукт</label><input id="fName" list="foods" placeholder="Например, яблоко" autocomplete="off"><datalist id="foods">${FOODS.map(f => `<option value="${esc(f[0])}">`).join('')}</datalist></div>
    <div class="grid2"><div><label for="fQty" id="fQtyL">Граммы</label><input id="fQty" type="text" inputmode="decimal" placeholder="100"></div><div><label for="fKcal">Ккал</label><input id="fKcal" type="text" inputmode="numeric" placeholder="авто"></div></div>
    <div><label for="fMeal">Приём пищи</label><select id="fMeal">${['Завтрак', 'Обед', 'Перекус', 'Ужин', 'Другое'].map(m => `<option>${m}</option>`).join('')}</select></div>
    <button type="button" class="btn white block" data-act="addFood">${ic('plus')}Добавить</button>
  </div>`;
};
AFTER.diary = () => {
  const n = document.getElementById('fName'), q = document.getElementById('fQty'), kc = document.getElementById('fKcal'), ql = document.getElementById('fQtyL');
  if (!n) return;
  let touched = false;
  kc.oninput = () => { touched = kc.value !== ''; };
  const calc = () => {
    const f = FOODS.find(x => x[0].toLowerCase() === n.value.trim().toLowerCase());
    ql.textContent = f && f[2] === 'шт' ? 'Штук' : 'Граммы';
    if (!f || touched) return;
    const qty = num(q.value);
    if (qty > 0) kc.value = Math.round(f[2] === 'шт' ? f[1] * qty : f[1] * qty / 100);
  };
  n.oninput = calc; q.oninput = calc;
};

function topups(base) {
  const need = st().kcal - base; const out = []; let sum = 0;
  if (need <= 60) return { out, sum };
  for (const t of TOPUPS) { if (sum + t.kcal <= need + 40) { out.push(t); sum += t.kcal; } if (need - sum <= 40) break; }
  return { out, sum };
}
VIEWS.menu = () => {
  const tab = S.ui.menuTab || 'menu';
  const di = S.ui.menuDay != null ? S.ui.menuDay : menuIndex(todayKey());
  const day = PLAN_MENU[di], base = day.meals.reduce((a, m) => a + m.kcal, 0);
  const tp = topups(base);
  const head = `<div class="between"><h1>Меню</h1></div><div class="tabs"><button type="button" class="${tab === 'menu' ? 'on' : ''}" data-act="menuTab" data-t="menu">Меню</button><button type="button" class="${tab === 'shop' ? 'on' : ''}" data-act="menuTab" data-t="shop">${'Покупки'}</button></div>`;
  if (tab === 'shop') {
    const done = Object.values(S.shopping).filter(Boolean).length, total = SHOPPING.reduce((a, g) => a + g.items.length, 0);
    return head + `<div class="between"><span class="muted small">Куплено ${done} из ${total}</span><button type="button" class="btn ghost xs" data-act="shopReset">Сбросить отметки</button></div>` +
      SHOPPING.map((g, gi) => `<h2 style="font-size:16px;margin-top:4px">${g.group}</h2><div class="list">${g.items.map((it, ii) => { const key = gi + ':' + ii, on = !!S.shopping[key]; return `<button type="button" class="cb ${on ? 'on' : ''}" data-act="shop" data-key="${key}"><span class="box">${on ? ic('check', 'style="width:14px;height:14px;stroke-width:3"') : ''}</span><span>${esc(it)}</span></button>`; }).join('')}</div>`).join('');
  }
  return head + `
  <div class="days">${PLAN_MENU.map((d, i) => `<button type="button" class="day ${i === di ? 'today' : ''}" data-act="menuDay" data-i="${i}"><b>${d.short}</b><span style="font-size:11px">${d.meals.reduce((a, m) => a + m.kcal, 0)}</span></button>`).join('')}</div>
  <div class="chips"><span class="chip on">${base} ккал по меню</span><span class="chip">норма ${st().kcal}</span>${tp.sum ? `<span class="chip">+${tp.sum} добавки</span>` : ''}</div>
  ${tp.out.length ? `<div class="card ai" style="flex-direction:row;align-items:flex-start"><span class="ring"></span><div style="display:flex;flex-direction:column;gap:8px;font-size:14px;line-height:1.4"><span>По меню ${base} ккал — меньше нормы ${st().kcal}. Чтобы не опускаться слишком низко, добавьте:</span>${tp.out.map(t => `<span>• ${t.name} — ${t.qty} <span class="dim">(+${t.kcal})</span></span>`).join('')}</div></div>` : ''}
  ${day.meals.map(m => `<div class="card"><div class="row" style="align-items:baseline;gap:8px"><span class="small lime">${m.time}</span><span class="sb grow" style="font-size:18px">${m.title}</span><b>${m.kcal} ккал</b></div>
    <div style="display:flex;flex-direction:column;gap:6px">${m.items.map(x => `<div class="mealrow"><span>${esc(x[0])}</span><span>${esc(x[1])}</span></div>`).join('')}</div>
    ${m.how ? `<div class="how"><b>Как готовить.</b> ${esc(m.how)}</div>` : ''}</div>`).join('')}`;
};

VIEWS.calendar = () => {
  const s = st(), tk = todayKey(), f = forecast();
  const ym = S.ui.calMonth || (tk < s.startDate ? s.startDate : tk > s.endDate ? s.endDate : tk).slice(0, 7);
  const [y, m] = ym.split('-').map(Number);
  const first = new Date(y, m - 1, 1), offset = (first.getDay() + 6) % 7;
  const startGrid = addDays(first, -offset);
  const checks = new Set(); for (let i = 7; i < totalDays(); i += 7) checks.add(ymd(addDays(parse(s.startDate), i)));
  const fcKey = f && f.goalDate ? ymd(f.goalDate) : null;
  const sel = S.ui.calSel || tk;
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = addDays(startGrid, i), k = ymd(d);
    if (i >= 35 && d.getMonth() !== m - 1) break;
    let cls = d.getMonth() !== m - 1 ? 'out' : '';
    if (k === tk) cls += ' today'; else if (k < tk && isDone(k)) cls += ' done'; else if (k === s.endDate) cls += ' goal'; else if (k === fcKey) cls += ' fc'; else if (checks.has(k) && k > tk) cls += ' check';
    if (k === sel) cls += ' sel';
    cells += `<button type="button" class="${cls}" data-act="calSel" data-k="${k}"><span>${d.getDate()}</span>${S.weights[k] ? '<i></i>' : ''}</button>`;
  }
  const dd = peekDay(sel);
  const cps = [...checks].concat([s.endDate]).map(k => { const w = S.weights[k]; return `<div class="li"><span class="grow">${fmtDate(k)}</span><b style="width:70px">${kg(planWeightAt(k))} кг</b><span class="small" style="width:96px;text-align:right">${w ? `<span class="${w <= planWeightAt(k) + 0.05 ? 'green' : 'orange'}">факт ${kg(w)}</span>` : k === s.endDate ? '<span class="dim">финиш</span>' : ''}</span></div>`; }).join('');
  return `
  <h1 class="center">Календарь</h1>
  <div class="between"><h2 style="font-size:20px">${MONTHS_N[m - 1]} ${y}</h2><div class="row" style="gap:8px"><button type="button" class="icon-btn" data-act="calMonth" data-n="-1" aria-label="Предыдущий месяц">${ic('left')}</button><button type="button" class="icon-btn" data-act="calMonth" data-n="1" aria-label="Следующий месяц">${ic('right')}</button></div></div>
  <div class="card" style="padding:16px 12px"><div class="cal">${['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map(d => `<span class="h">${d}</span>`).join('')}${cells}</div></div>
  <div class="legend"><span><i class="dot" style="background:var(--lime)"></i>День по плану</span><span><i class="dot" style="background:var(--white)"></i>Сегодня</span><span><i class="dot" style="border:2px solid var(--lime)"></i>Контрольное взвешивание</span><span><i class="dot" style="background:#1E4A28;border:2px solid var(--green)"></i>${kg(s.goal, 0)} кг по прогнозу</span></div>
  <div class="card"><div class="between"><span class="sb" style="font-size:17px">${fmtDate(sel)}</span><button type="button" class="btn ghost xs" data-act="openDay" data-k="${sel}">Дневник</button></div>
    <div class="tiles"><div class="tile" style="background:var(--bg)"><span class="xs muted">Вес</span><span class="v lime" style="font-size:17px">${S.weights[sel] ? kg(S.weights[sel]) + ' кг' : '—'}</span></div><div class="tile" style="background:var(--bg)"><span class="xs muted">Калории</span><span class="v" style="font-size:17px">${eatenKcal(sel) || '—'}</span></div><div class="tile" style="background:var(--bg)"><span class="xs muted">Вода</span><span class="v" style="font-size:17px">${dd.water ? kg(dd.water) + ' л' : '—'}</span></div></div></div>
  <h2>Ориентиры плана</h2>
  <div class="list">${cps}</div>`;
};

VIEWS.goals = () => {
  const s = st();
  const opt = (v, badge, t, sub) => `<button type="button" class="goalopt ${s.planTo === v ? 'on' : ''}" data-act="planTo" data-v="${v}"><span class="badge">${badge}</span><span class="grow"><b style="display:block;font-size:17px">${t}</b><span class="small">${sub}</span></span>${s.planTo === v ? ic('check') : ic('right')}</button>`;
  return `
  <div class="row"><button type="button" class="icon-btn" data-go="home" aria-label="Назад">${ic('left')}</button><h1 class="grow center" style="margin-right:44px;font-size:22px">Цель и настройки</h1></div>
  <div style="display:flex;flex-direction:column;gap:10px">
    ${opt('goal', kg(s.goal, 0), 'План до основной цели', `${kg(s.startWeight)} → ${kg(s.goal)} кг`)}
    ${opt('bonus', kg(s.bonus, 0), 'План до бонус-цели', `${kg(s.startWeight)} → ${kg(s.bonus)} кг`)}
  </div>
  <div class="card">
    <div class="grid2"><div><label for="sStart">Старт</label><input id="sStart" type="date" value="${s.startDate}"></div><div><label for="sEnd">Финиш</label><input id="sEnd" type="date" value="${s.endDate}"></div></div>
    <div class="grid2"><div><label for="sW0">Стартовый вес</label><input id="sW0" inputmode="decimal" value="${kg(s.startWeight)}"></div><div><label for="sGoal">Цель, кг</label><input id="sGoal" inputmode="decimal" value="${kg(s.goal)}"></div></div>
    <div class="grid2"><div><label for="sBonus">Бонус-цель, кг</label><input id="sBonus" inputmode="decimal" value="${kg(s.bonus)}"></div><div><label for="sKcal">Норма, ккал</label><input id="sKcal" inputmode="numeric" value="${s.kcal}"></div></div>
    <div class="grid2"><div><label for="sWater">Вода, л</label><input id="sWater" inputmode="decimal" value="${kg(s.water)}"></div><div><label for="sName">Имя</label><input id="sName" value="${esc(s.name)}"></div></div>
  </div>
  <div class="card"><span class="sb">Не ем</span>
    <div class="chips">${s.excluded.map((e, i) => `<span class="chip">${esc(e)}<button type="button" data-act="delEx" data-i="${i}" aria-label="Убрать ${esc(e)}" style="color:var(--text-3);display:inline-flex">${ic('x', 'style="width:14px;height:14px"')}</button></span>`).join('')}</div>
    <div class="row"><input id="exNew" placeholder="Добавить продукт" class="grow"><button type="button" class="icon-btn lime" data-act="addEx" aria-label="Добавить">${ic('plus')}</button></div>
  </div>
  <div class="card"><span class="sb">ИИ-коуч</span>
    <div><label for="sKey">Ключ Anthropic API</label><input id="sKey" type="password" autocomplete="off" placeholder="sk-ant-…" value="${esc(s.apiKey)}"></div>
    <div><label for="sModel">Модель</label><select id="sModel">${MODELS.map(([v, t]) => `<option value="${v}" ${s.model === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <span class="xs dim" style="line-height:1.45">Ключ хранится только на этом телефоне. Создать его можно на console.anthropic.com → API keys. Запросы оплачиваются по тарифу Anthropic.</span>
  </div>
  <button type="button" class="btn white block" data-act="saveSettings">${ic('check')}Сохранить</button>
  <div class="card"><span class="sb">Данные</span>
    <span class="xs dim">Сохраните копию, чтобы не потерять записи при переустановке.</span>
    <div class="grid2"><button type="button" class="btn ghost sm" data-act="exportData">Скопировать</button><button type="button" class="btn ghost sm" data-act="importData">Вставить копию</button></div>
    <button type="button" class="btn danger sm" data-act="resetAll">Сбросить всё</button>
  </div>`;
};

/* ---------- coach (Claude) ---------- */
const QUICK = ['Чем заменить продукт?', 'Пересчитай меню на сегодня', 'Какой прогноз к 31 декабря?', 'Сорвалась, что делать?'];
let chatBusy = false;
function mdLite(t) { return esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^#{1,3} (.+)$/gm, '<b>$1</b>').replace(/^[-*] /gm, '• '); }
VIEWS.coach = () => {
  const s = st();
  const msgs = S.chat.map(m => m.role === 'user' ? `<div class="msg user">${esc(m.content)}</div>` : `<div class="airow"><span class="ring"></span><div class="msg ai ${m.err ? 'err' : ''}">${mdLite(m.content)}</div></div>`).join('');
  return `
  <div class="row"><button type="button" class="icon-btn" data-act="clearChat" aria-label="Новый чат">${ic('trash')}</button><span class="grow center sb">ИИ-коуч</span><button type="button" class="icon-btn" data-go="goals" aria-label="Настройки">${ic('target')}</button></div>
  ${S.chat.length ? '' : `<h1 class="center" style="font-size:28px;line-height:1.2;margin-top:10px">Привет, ${esc(s.name)}!<br>Чем помочь сегодня?</h1>`}
  ${!s.apiKey ? `<div class="card ai"><span style="font-size:14px;line-height:1.45">Чтобы я мог отвечать, добавьте ключ Anthropic API в настройках.</span><button type="button" class="btn lime sm" style="align-self:flex-start" data-go="goals">Открыть настройки</button></div>` : ''}
  ${S.chat.length ? '' : `<div class="chips" style="justify-content:center">${QUICK.map(q => `<button type="button" class="chip" data-act="quick" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>`}
  ${msgs}
  ${chatBusy ? '<div class="airow"><span class="ring"></span><div class="msg ai"><span class="typing"><i></i><i></i><i></i></span></div></div>' : ''}
  <div id="chatEnd"></div>
  <div class="composer"><textarea id="chatIn" rows="1" placeholder="Спросите коуча…" aria-label="Сообщение коучу"></textarea><button type="button" class="icon-btn lime" data-act="send" aria-label="Отправить" ${chatBusy ? 'disabled' : ''}>${ic('send')}</button></div>`;
};
AFTER.coach = () => {
  const t = document.getElementById('chatIn'); if (!t) return;
  t.value = S.ui.draft || '';
  t.oninput = () => { S.ui.draft = t.value; t.style.height = 'auto'; t.style.height = Math.min(140, t.scrollHeight) + 'px'; };
};

function systemPrompt() {
  const s = st(), tk = todayKey(), f = forecast();
  const ws = weightEntries().slice(-14).map(x => `${x.k}: ${x.w} кг`).join('; ') || 'пока нет';
  const dd = peekDay(tk);
  const ate = dd.items.map(i => `${i.plan != null ? '[по плану] ' : ''}${i.name} — ${i.kcal} ккал`).join('; ') || 'пока ничего';
  const menu = PLAN_MENU[menuIndex(tk)].meals.map(m => `${m.title} ${m.time} (${m.kcal} ккал): ${m.items.map(i => i[0] + ' ' + i[1]).join(', ')}`).join('\n');
  const fc = f ? `тренд ${f.trendNow.toFixed(1)} кг, темп ${f.weekly.toFixed(2)} кг/нед, прогноз на ${s.endDate}: ${f.proj.toFixed(1)} кг (${f.lo.toFixed(1)}–${f.hi.toFixed(1)}), цель ${s.goal} кг ${f.goalReached ? 'уже достигнута' : f.goalDate ? 'ожидается ' + ymd(f.goalDate) : 'при текущем темпе не достигается'}` : 'мало данных (нужно ≥3 взвешиваний)';
  return `Ты — Claude, личный ИИ-коуч по снижению веса в приложении пользователя по имени ${s.name}. Отвечай по-русски, тепло, коротко и конкретно (обычно до 8–10 строк), без длинных вступлений. Можно использовать короткие списки.
Правила: советуй здоровый темп (не быстрее ~1 кг в неделю), не предлагай рацион ниже 1200 ккал, не осуждай за срывы. При симптомах или медицинских вопросах советуй обратиться к врачу. Учитывай продукты, которые человек не ест, и сезон (зима — без свежих ягод).

ДАННЫЕ (сегодня ${tk}, ${WD_FULL[new Date().getDay()]}):
- Цель: с ${s.startWeight} кг (${s.startDate}) до ${s.goal} кг к ${s.endDate}; бонус-цель ${s.bonus} кг.
- Норма: ${s.kcal} ккал в день, вода ${s.water} л.
- Не ест: ${s.excluded.join(', ')}.
- Взвешивания: ${ws}.
- Прогноз приложения: ${fc}.
- Сегодня съедено ${eatenKcal(tk)} ккал: ${ate}. Вода: ${dd.water} л.
- Меню на сегодня:
${menu}`;
}
async function sendChat(text) {
  const s = st(); text = (text || '').trim();
  if (!text || chatBusy) return;
  if (!s.apiKey) { toast('Добавьте ключ API в настройках'); go('goals', { focus: 'sKey' }); return; }
  S.chat.push({ role: 'user', content: text }); S.ui.draft = ''; chatBusy = true; save(); render();
  try {
    let hist = S.chat.filter(m => !m.err).slice(-20).map(m => ({ role: m.role, content: m.content }));
    while (hist.length && hist[0].role !== 'user') hist.shift();
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': s.apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: s.model, max_tokens: 1200, system: systemPrompt(), messages: hist })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((j.error && j.error.message) || ('Ошибка ' + r.status));
    const out = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n').trim() || '…';
    S.chat.push({ role: 'assistant', content: out });
  } catch (e) {
    const msg = /Failed to fetch|NetworkError|Load failed/i.test(e.message) ? 'Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.' : /api.key|authentication|x-api-key/i.test(e.message) ? 'Ключ API не подошёл. Проверьте его в настройках.' : 'Не получилось ответить: ' + e.message;
    S.chat.push({ role: 'assistant', content: msg, err: true });
  }
  chatBusy = false; save(); if (route === 'coach') render();
}

/* ---------- actions ---------- */
const ACT = {
  logWeight: () => { S.ui.wDate = todayKey(); go('progress', { focus: 'wVal' }); setTimeout(() => { const el = document.getElementById('wVal'); if (el) el.scrollIntoView({ block: 'center' }); }, 60); },
  saveWeight: () => {
    const d = document.getElementById('wDate').value, w = num(document.getElementById('wVal').value);
    if (!d) return toast('Выберите дату');
    if (!(w > 30 && w < 250)) return toast('Введите вес, например 70,4');
    S.weights[d] = Math.round(w * 10) / 10; S.ui.wDate = todayKey(); save(); toast('Вес сохранён'); render();
  },
  delWeight: el => { if (!confirm('Удалить запись за ' + fmtDate(el.dataset.k) + '?')) return; delete S.weights[el.dataset.k]; save(); render(); },
  eatPlan: el => { const k = el.dataset.k, i = +el.dataset.i, m = PLAN_MENU[menuIndex(k)].meals[i]; dayData(k).items.push({ id: Date.now(), plan: i, name: m.title + ' (по плану)', meal: m.title, kcal: m.kcal }); save(); toast(m.title + ' отмечен'); render(); },
  delItem: el => { const d = dayData(el.dataset.k); d.items = d.items.filter(x => String(x.id) !== el.dataset.id); save(); render(); },
  dayShift: el => { const k = S.ui.diaryDate || todayKey(); S.ui.diaryDate = ymd(addDays(parse(k), +el.dataset.n)); save(); render(); },
  openDay: el => { S.ui.diaryDate = el.dataset.k; go('diary'); },
  water: el => { const d = dayData(el.dataset.k), v = +el.dataset.n * 0.25; d.water = Math.abs(d.water - v) < 0.01 ? v - 0.25 : v; save(); render(); },
  addFood: () => {
    const name = document.getElementById('fName').value.trim(), qty = document.getElementById('fQty').value.trim(), kc = parseInt(document.getElementById('fKcal').value, 10), meal = document.getElementById('fMeal').value;
    if (!name) return toast('Введите продукт');
    if (!(kc >= 0)) return toast('Укажите калории');
    const f = FOODS.find(x => x[0].toLowerCase() === name.toLowerCase());
    const k = S.ui.diaryDate || todayKey();
    dayData(k).items.push({ id: Date.now(), name, meal, qty: qty ? qty + (f && f[2] === 'шт' ? ' шт.' : ' г') : '', kcal: kc }); save(); toast('Добавлено'); render();
  },
  menuDay: el => { S.ui.menuDay = +el.dataset.i; render(); },
  menuTab: el => { S.ui.menuTab = el.dataset.t; save(); render(); },
  shop: el => { S.shopping[el.dataset.key] = !S.shopping[el.dataset.key]; save(); render(); },
  shopReset: () => { S.shopping = {}; save(); render(); },
  calMonth: el => { const s = st(), tk = todayKey(); const ym = S.ui.calMonth || (tk < s.startDate ? s.startDate : tk > s.endDate ? s.endDate : tk).slice(0, 7); const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + +el.dataset.n, 1); S.ui.calMonth = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; render(); },
  calSel: el => { S.ui.calSel = el.dataset.k; render(); },
  planTo: el => { st().planTo = el.dataset.v; save(); render(); },
  delEx: el => { st().excluded.splice(+el.dataset.i, 1); save(); render(); },
  addEx: () => { const v = document.getElementById('exNew').value.trim(); if (v) { st().excluded.push(v); save(); render(); } },
  saveSettings: () => {
    const s = st(), g = id => document.getElementById(id).value;
    const n = { startDate: g('sStart'), endDate: g('sEnd'), startWeight: num(g('sW0')), goal: num(g('sGoal')), bonus: num(g('sBonus')), kcal: parseInt(g('sKcal'), 10), water: num(g('sWater')), name: g('sName').trim() || 'Вы', apiKey: g('sKey').trim(), model: g('sModel') };
    if (!n.startDate || !n.endDate || n.endDate <= n.startDate) return toast('Проверьте даты');
    if (!(n.startWeight > 30 && n.goal > 30 && n.bonus > 30)) return toast('Проверьте вес');
    if (!(n.kcal >= 1200)) return toast('Норма не ниже 1200 ккал');
    if (!(n.water > 0)) n.water = 2;
    Object.assign(s, n); save(); toast('Сохранено'); render();
  },
  exportData: async () => { const data = JSON.stringify({ ...S, settings: { ...S.settings, apiKey: '' } }); try { await navigator.clipboard.writeText(data); toast('Копия в буфере обмена'); } catch (e) { prompt('Скопируйте текст:', data); } },
  importData: () => { const t = prompt('Вставьте сохранённую копию:'); if (!t) return; try { const d = JSON.parse(t); if (!d.settings || !d.weights) throw 0; const key = S.settings.apiKey; S = { ...JSON.parse(JSON.stringify(DEFAULTS)), ...d, settings: { ...DEFAULTS.settings, ...d.settings, apiKey: d.settings.apiKey || key } }; save(); toast('Данные восстановлены'); render(); } catch (e) { toast('Не похоже на копию данных'); } },
  resetAll: () => { if (!confirm('Удалить все записи и настройки?')) return; const key = S.settings.apiKey; S = JSON.parse(JSON.stringify(DEFAULTS)); S.settings.apiKey = key; save(); go('home'); },
  quick: el => sendChat(el.dataset.q),
  send: () => sendChat(document.getElementById('chatIn').value),
  clearChat: () => { if (!S.chat.length || confirm('Начать новый чат?')) { S.chat = []; save(); render(); } },
  askForecast: () => { go('coach'); sendChat('Разбери мой прогноз: успеваю ли я к цели и что поправить на ближайшую неделю?'); }
};

document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]');
  if (g) { e.preventDefault(); if (g.dataset.go === 'diary' && g.closest('nav')) S.ui.diaryDate = todayKey(); go(g.dataset.go); return; }
  const a = e.target.closest('[data-act]');
  if (a && ACT[a.dataset.act]) { e.preventDefault(); ACT[a.dataset.act](a); }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'chatIn' && !e.shiftKey && window.innerWidth > 700) { e.preventDefault(); ACT.send(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden && route === 'home') render(); });
window.addEventListener('popstate', e => { go((e.state && e.state.r) || 'home', { fromPop: true }); });
history.replaceState({ r: 'home' }, '');

/* ---------- Android (Capacitor) ---------- */
(function nativeSetup() {
  const C = window.Capacitor;
  if (!C || !C.getPlatform || C.getPlatform() !== 'android') return;
  const r = document.documentElement.style;
  r.setProperty('--safe-top', '34px'); r.setProperty('--safe-bottom', '16px');
  try { const SB = C.Plugins && C.Plugins.StatusBar; if (SB) { SB.setOverlaysWebView({ overlay: true }); SB.setStyle({ style: 'DARK' }); } } catch (e) {}
})();

render();

