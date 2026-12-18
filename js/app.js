// app.js — the main logic of the planner.
// All data lives in one object called `data`, saved to localStorage after every change.
// The screen is drawn by small functions that return HTML text (render...).
// Buttons use data-action="..." and are handled by one click listener at the bottom.

/* =========================================================
   1. DATA
   ========================================================= */
const STORAGE_KEY = 'planner-v2';
const OLD_STORAGE_KEY = 'pastel-planner'; // version 1 of the app

const DEFAULT_DATA = {
  profile: { name: '', theme: 'plum', onboarded: false },
  prayers: {},   // { "2026-12-18": { fajr: true, ... } }
  habits: [],    // [ { id, name } ]
  habitLog: {},  // { "2026-12-18": ["h1", "h2"] }
  goals: [],     // [ { id, text, area, done } ]
  water: {},     // { "2026-12-18": 5 }
  weights: [],   // [ { date, kg } ]
  intentions: {},// { "2026-12-18": "Be patient today" }
  plan: null,    // the plan the assistant made during onboarding
  home: ['focus', 'prayers', 'water', 'habits', 'goals', 'week', 'weight', 'reminders'],
  settings: {
    lat: 30.0444, lon: 31.2357, place: 'Cairo (default)',
    method: 'Egypt', asr: 1,
    prayerRemind: true, prayerBefore: 0,
    waterRemind: true, waterStart: '09:00', waterEnd: '22:00', waterEvery: 90, waterGoal: 8,
    snackRemind: true, snackTimes: ['11:00', '16:30'],
    weightGoal: null,
  },
  notified: {},
};

function loadData() {
  try {
    let saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved) {
      // Bring over data from version 1, if there is any
      const old = JSON.parse(localStorage.getItem(OLD_STORAGE_KEY));
      if (old) {
        saved = old;
        saved.habits = (old.habits || []).map((h) => ({ id: h.id, name: `${h.emoji || ''} ${h.name}`.trim() }));
      }
    }
    if (saved) {
      return {
        ...structuredClone(DEFAULT_DATA),
        ...saved,
        profile: { ...DEFAULT_DATA.profile, ...saved.profile },
        settings: { ...DEFAULT_DATA.settings, ...saved.settings },
      };
    }
  } catch (e) {
    console.warn('Could not read saved data', e);
  }
  return structuredClone(DEFAULT_DATA);
}

let data = loadData();

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

/* =========================================================
   2. HELPERS
   ========================================================= */
const $ = (id) => document.getElementById(id);

function dateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}

function timeText(date) {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function timeToday(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
}

// Escape text typed by the user before putting it in HTML
function esc(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function newId(prefix) {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 2400);
}

// Little burst of glowing dots around an element
function sparkle(el) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  for (let i = 0; i < 12; i++) {
    const s = document.createElement('span');
    s.className = 'spark';
    const angle = (i / 12) * Math.PI * 2;
    s.style.left = r.left + r.width / 2 + 'px';
    s.style.top = r.top + r.height / 2 + 'px';
    s.style.setProperty('--dx', Math.cos(angle) * 50 + 'px');
    s.style.setProperty('--dy', Math.sin(angle) * 50 + 'px');
    document.body.appendChild(s);
    setTimeout(() => s.remove(), 900);
  }
}

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return 'Good night';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

/* =========================================================
   3. TRACKER LOGIC (prayers, habits, weight)
   ========================================================= */
function todayPrayerTimes(date = new Date()) {
  const s = data.settings;
  return getPrayerTimes(date, s.lat, s.lon, s.method, Number(s.asr));
}

function prayerDone(day, name) {
  return Boolean(data.prayers[day] && data.prayers[day][name]);
}

function nextPrayer() {
  const now = new Date();
  const times = todayPrayerTimes();
  for (const name of PRAYER_NAMES) {
    if (times[name] > now) return { name, time: times[name] };
  }
  return { name: 'fajr', time: todayPrayerTimes(daysAgo(-1)).fajr };
}

function prayerStreak() {
  let streak = 0;
  let i = PRAYER_NAMES.every((p) => prayerDone(dateKey(), p)) ? 0 : 1;
  while (PRAYER_NAMES.every((p) => prayerDone(dateKey(daysAgo(i)), p))) { streak++; i++; }
  return streak;
}

function habitDone(id, day = dateKey()) {
  return (data.habitLog[day] || []).includes(id);
}

function habitStreak(id) {
  let streak = 0;
  let i = habitDone(id) ? 0 : 1;
  while (habitDone(id, dateKey(daysAgo(i)))) { streak++; i++; }
  return streak;
}

function sortedWeights() {
  return [...data.weights].sort((a, b) => a.date.localeCompare(b.date));
}

function minutesText(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
}

/* =========================================================
   4. SMALL DRAWING HELPERS
   ========================================================= */
// 28 little squares, one per day. fn(dateKey) returns 'on', 'half' or ''
function heatmap(fn, color) {
  let cells = '';
  for (let i = 27; i >= 0; i--) {
    const k = dateKey(daysAgo(i));
    cells += `<i class="${fn(k)}" title="${k}"></i>`;
  }
  return `<div class="heat" style="--c:${color}">${cells}</div>`;
}

let chartCount = 0;
function weightChart(points, height = 150, labels = true) {
  if (points.length === 0) return '<p class="muted small">No weight saved yet.</p>';
  const id = 'fill' + chartCount++;
  const width = 320, pad = labels ? 30 : 6;
  const goal = data.settings.weightGoal;
  const values = points.map((p) => p.kg).concat(goal ? [goal] : []);
  let min = Math.min(...values), max = Math.max(...values);
  if (max - min < 1) { min -= 0.5; max += 0.5; }
  const x = (i) => pad + (points.length === 1 ? (width - 2 * pad) / 2 : (i * (width - 2 * pad)) / (points.length - 1));
  const y = (kg) => 8 + ((max - kg) * (height - 28)) / (max - min);
  const line = points.map((p, i) => `${x(i)},${y(p.kg)}`).join(' ');
  const area = `${x(0)},${height - 20} ${line} ${x(points.length - 1)},${height - 20}`;
  return `<svg class="chart" viewBox="0 0 ${width} ${height}">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="var(--accent)" stop-opacity="0.45"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/>
    </linearGradient></defs>
    <polygon points="${area}" fill="url(#${id})"></polygon>
    ${goal ? `<line class="goal" x1="${pad}" x2="${width - pad}" y1="${y(goal)}" y2="${y(goal)}"></line>` : ''}
    <polyline class="line" points="${line}"></polyline>
    ${points.map((p, i) => `<circle class="pt" cx="${x(i)}" cy="${y(p.kg)}" r="4"><title>${p.date}: ${p.kg} kg</title></circle>`).join('')}
    ${labels ? `<text x="0" y="${y(max) + 4}">${max.toFixed(1)}</text><text x="0" y="${y(min) + 4}">${min.toFixed(1)}</text>
    <text x="${pad}" y="${height - 4}">${points[0].date.slice(5)}</text>
    <text x="${width - pad}" y="${height - 4}" text-anchor="end">${points[points.length - 1].date.slice(5)}</text>` : ''}
  </svg>`;
}

/* =========================================================
   5. CARDS ("widgets") — used on Home and in the sections
   ========================================================= */
const WIDGETS = {
  focus: { name: '✨ Daily focus', render: focusCard },
  prayers: { name: '🌙 Prayers', render: prayersCard },
  water: { name: '💧 Water', render: waterCard },
  habits: { name: '🌱 Habits', render: habitsCard },
  goals: { name: '🎯 Goals', render: goalsCard },
  week: { name: '📊 This week', render: weekCard },
  weight: { name: '⚖️ Weight', render: weightCard },
  reminders: { name: '🔔 Reminders', render: remindersCard },
};

// Wraps the inside of a card. On Home it also gets move / hide buttons.
function card(id, title, pill, inner, extraClass = '') {
  const tools = `<div class="widget-tools">
    <button class="icon-btn" data-action="w-up" data-id="${id}" aria-label="Move up">↑</button>
    <button class="icon-btn" data-action="w-down" data-id="${id}" aria-label="Move down">↓</button>
    <button class="icon-btn" data-action="w-hide" data-id="${id}" aria-label="Hide">✕</button></div>`;
  return `<div class="card glass reveal ${extraClass}">
    <div class="card-head"><h2 class="display">${title}</h2>${pill ? `<span class="pill">${pill}</span>` : ''}${tools}</div>
    ${inner}</div>`;
}

function focusCard() {
  const name = data.profile.name ? `, ${esc(data.profile.name)}` : '';
  const open = data.goals.filter((g) => !g.done).slice(0, 2);
  const intention = data.intentions[dateKey()];
  return card('focus', `${greeting()}${name}`, '', `
    <p class="quote metal-text">“${affirmationOfTheDay()}”</p>
    ${intention ? `<p class="small" style="margin-top:12px">💭 Today's intention: <b>${esc(intention)}</b></p>` : ''}
    ${open.length ? `<h3>Focus this month</h3><ul class="list">${open.map((g) => `<li><span class="dot" style="color:var(--${g.area});background:var(--${g.area})"></span><span class="grow">${esc(g.text)}</span></li>`).join('')}</ul>` : ''}
    <div class="btn-row"><button class="btn small" data-action="open-assistant">Ask my assistant</button></div>`, 'wide');
}

function prayersCard() {
  const day = dateKey();
  const times = todayPrayerTimes();
  const next = nextPrayer();
  return card('prayers', '🌙 Prayers', `${PRAYER_LABELS[next.name]} in ${minutesText(next.time - new Date())}`, `
    <div class="prayer-row">${PRAYER_NAMES.map((p) => `
      <div><button class="${prayerDone(day, p) ? 'done' : ''}" data-action="prayer" data-id="${p}" aria-label="${PRAYER_LABELS[p]}">✓</button>
      <b>${PRAYER_LABELS[p]}</b><small>${timeText(times[p])}</small></div>`).join('')}
    </div>`);
}

function waterCard() {
  const count = data.water[dateKey()] || 0;
  const goal = data.settings.waterGoal;
  return card('water', '💧 Water', `${count} / ${goal} glasses`, `
    <div class="ring-row">
      <div class="ring" id="waterRing" style="--pct:${Math.min(100, (count / goal) * 100)}"><span>${count}</span></div>
      <div class="btn-row" style="margin:0">
        <button class="btn" data-action="water-add">+ 1 glass</button>
        <button class="btn ghost small" data-action="water-remove">Undo</button>
      </div>
    </div>`);
}

function habitsCard() {
  const done = data.habits.filter((h) => habitDone(h.id)).length;
  return card('habits', '🌱 Habits', `${done} / ${data.habits.length}`, `
    <ul class="list">${data.habits.map((h) => `
      <li><button class="check ${habitDone(h.id) ? 'done' : ''}" style="--c:var(--habits)" data-action="habit" data-id="${h.id}">✓</button>
      <span class="grow ${habitDone(h.id) ? 'done-text' : ''}">${esc(h.name)}</span><span class="streak">🔥 ${habitStreak(h.id)}</span></li>`).join('')
      || '<li class="muted">No habits yet. Add some in Habits.</li>'}</ul>`);
}

function goalsCard() {
  const open = data.goals.filter((g) => !g.done);
  return card('goals', '🎯 Goals', `${data.goals.length - open.length} / ${data.goals.length} done`, `
    <ul class="list">${open.slice(0, 5).map((g) => `
      <li><button class="check" style="--c:var(--${g.area})" data-action="goal" data-id="${g.id}">✓</button>
      <span class="grow">${esc(g.text)}</span></li>`).join('') || '<li class="muted">No open goals. Add one in Habits.</li>'}</ul>`);
}

function weekCard() {
  let prayers = 0, water = 0, habitsDone = 0;
  for (let i = 0; i < 7; i++) {
    const k = dateKey(daysAgo(i));
    prayers += PRAYER_NAMES.filter((p) => prayerDone(k, p)).length;
    water += data.water[k] || 0;
    habitsDone += (data.habitLog[k] || []).length;
  }
  const habitPct = data.habits.length ? Math.round((habitsDone / (data.habits.length * 7)) * 100) : 0;
  const stat = (num, label, color) => `<div style="text-align:center"><div class="big-number" style="color:${color}">${num}</div><span class="small muted">${label}</span></div>`;
  return card('week', '📊 This week', 'last 7 days', `
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">
      ${stat(prayers, 'prayers of 35', 'var(--rituals)')}
      ${stat((water / 7).toFixed(1), 'glasses a day', 'var(--health)')}
      ${stat(habitPct + '%', 'habits done', 'var(--habits)')}
    </div>`);
}

function weightCard() {
  const points = sortedWeights();
  const last = points[points.length - 1];
  return card('weight', '⚖️ Weight', last ? `${last.kg} kg` : '', weightChart(points.slice(-14), 90, false));
}

function upcomingReminders() {
  const now = new Date();
  return todaysReminders().filter((r) => r.time > now);
}

function remindersCard() {
  const list = upcomingReminders().slice(0, 4);
  return card('reminders', '🔔 Next reminders', '', `
    <ul class="list">${list.map((r) => `<li><span class="grow">${r.title}</span><span class="muted">${timeText(r.time)}</span></li>`).join('')
      || '<li class="muted">No more reminders today. Rest well 🌙</li>'}</ul>`);
}

/* =========================================================
   6. PAGES
   ========================================================= */
const PAGE_TITLES = { home: 'Home', health: 'Health', habits: 'Habits', rituals: 'Rituals', settings: 'Settings' };
let currentPage = 'home';

function banner(eyebrow, title, text, color) {
  return `<div class="card glass reveal wide banner">
    <p class="eyebrow"><span class="dot" style="color:${color};background:${color}"></span>${eyebrow}</p>
    <h2 class="display" style="font-size:clamp(26px,7vw,38px)">${title}</h2><p class="muted">${text}</p></div>`;
}

function renderHome() {
  $('homeGrid').innerHTML = data.home.map((id) => WIDGETS[id] ? WIDGETS[id].render() : '').join('') +
    `<div class="card glass reveal wide" style="text-align:center">
      <button class="btn ghost" data-action="toggle-edit">✏️ Customize home</button></div>`;
  const hidden = Object.keys(WIDGETS).filter((id) => !data.home.includes(id));
  $('hiddenWidgets').innerHTML = hidden.map((id) => `<button class="chip" data-action="w-add" data-id="${id}">+ ${WIDGETS[id].name}</button>`).join('')
    || '<span class="muted small">All cards are on your home.</span>';
}

function renderHealth() {
  const points = sortedWeights();
  const last = points[points.length - 1];
  const s = data.settings;
  let change = '';
  if (points.length >= 2) {
    const diff = (last.kg - points[0].kg).toFixed(1);
    change = `${diff > 0 ? '+' : ''}${diff} kg since ${points[0].date}`;
  }
  $('healthGrid').innerHTML =
    banner('Health', 'Care for your <em>body</em>', 'Water, weight and gentle reminders. Meals, calories and cycle tracking come next.', 'var(--health)') +
    waterCard() +
    `<div class="card glass reveal">
      <div class="card-head"><h2 class="display">⚖️ Weight</h2>${last ? `<span class="pill">${last.kg} kg</span>` : ''}</div>
      <form class="add-row" data-form="weight">
        <input name="kg" type="number" step="0.1" min="20" max="300" placeholder="kg" required>
        <input name="date" type="date" value="${dateKey()}" required>
        <button class="btn small" type="submit">Save</button>
      </form>
      <div style="margin-top:14px">${weightChart(points.slice(-30))}</div>
      <p class="small muted">${change}</p>
      <label class="label">Goal weight (kg)
        <input type="number" step="0.1" data-setting="weightGoal" data-type="number" value="${s.weightGoal || ''}" placeholder="optional"></label>
      <h3>History</h3>
      <ul class="list">${points.slice().reverse().slice(0, 10).map((p) => `
        <li><span class="grow">${p.date}</span><b>${p.kg} kg</b>
        <button class="icon-btn" data-action="weight-delete" data-id="${p.date}" aria-label="Delete">🗑</button></li>`).join('') || '<li class="muted">Nothing yet.</li>'}</ul>
    </div>` +
    `<div class="card glass reveal">
      <div class="card-head"><h2 class="display">🍎 Water and snacks</h2></div>
      <p class="small muted">Water every ${s.waterEvery} min from ${s.waterStart} to ${s.waterEnd}${s.waterRemind ? '' : ' (off)'}.<br>
      Snacks at ${s.snackTimes.join(', ') || 'no times yet'}${s.snackRemind ? '' : ' (off)'}.</p>
      <button class="btn ghost small" data-go="settings">Change reminders</button>
    </div>` +
    remindersCard();
}

function renderHabits() {
  const areaName = { health: 'Health', habits: 'Growth', rituals: 'Rituals' };
  $('habitsGrid').innerHTML =
    banner('Habits & goals', 'Small things you <em>repeat</em>', 'Tick a habit to grow its streak. Big goals live here too.', 'var(--habits)') +
    `<div class="card glass reveal">
      <div class="card-head"><h2 class="display">🌱 Daily habits</h2><span class="pill">${data.habits.filter((h) => habitDone(h.id)).length} / ${data.habits.length}</span></div>
      <form class="add-row" data-form="habit"><input name="name" placeholder="New habit, e.g. 🧘 Stretch" required><button class="btn small">Add</button></form>
      <ul class="list" style="margin-top:8px">${data.habits.map((h) => `
        <li style="flex-wrap:wrap">
          <button class="check ${habitDone(h.id) ? 'done' : ''}" style="--c:var(--habits)" data-action="habit" data-id="${h.id}">✓</button>
          <span class="grow">${esc(h.name)}</span><span class="streak">🔥 ${habitStreak(h.id)} days</span>
          <button class="icon-btn" data-action="habit-delete" data-id="${h.id}" aria-label="Delete">🗑</button>
          <div style="width:100%">${heatmap((k) => (habitDone(h.id, k) ? 'on' : ''), 'var(--habits)')}</div>
        </li>`).join('') || '<li class="muted">No habits yet.</li>'}</ul>
    </div>` +
    `<div class="card glass reveal">
      <div class="card-head"><h2 class="display">🎯 Goals</h2><span class="pill">${data.goals.filter((g) => g.done).length} / ${data.goals.length} done</span></div>
      <form class="add-row" data-form="goal">
        <input name="text" placeholder="New goal…" required>
        <select name="area" style="width:auto;margin:0"><option value="habits">Growth</option><option value="health">Health</option><option value="rituals">Rituals</option></select>
        <button class="btn small">Add</button>
      </form>
      <ul class="list" style="margin-top:8px">${data.goals.map((g) => `
        <li><button class="check ${g.done ? 'done' : ''}" style="--c:var(--${g.area})" data-action="goal" data-id="${g.id}">✓</button>
        <span class="grow ${g.done ? 'done-text' : ''}">${esc(g.text)}<br><span class="small muted">${areaName[g.area]}</span></span>
        <button class="icon-btn" data-action="goal-delete" data-id="${g.id}" aria-label="Delete">🗑</button></li>`).join('') || '<li class="muted">No goals yet.</li>'}</ul>
    </div>`;
}

function renderRituals() {
  const day = dateKey();
  const times = todayPrayerTimes();
  const next = nextPrayer();
  const s = data.settings;
  const order = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
  $('ritualsGrid').innerHTML =
    banner('Rituals', 'Moments of <em>peace</em>', `Prayer times for ${esc(s.place)} · ${PRAYER_METHODS[s.method].name}`, 'var(--rituals)') +
    `<div class="card glass reveal">
      <div class="card-head"><h2 class="display">🕌 Today's prayers</h2><span class="pill">${PRAYER_LABELS[next.name]} in ${minutesText(next.time - new Date())}</span></div>
      <ul class="list prayer-list">${order.map((p) => `
        <li class="${p === next.name && times[p].getDate() === next.time.getDate() ? 'next' : ''}" ${p === 'sunrise' ? 'style="opacity:.6"' : ''}>
          ${p === 'sunrise' ? '<span style="width:32px">🌅</span>' : `<button class="check ${prayerDone(day, p) ? 'done' : ''}" style="--c:var(--rituals)" data-action="prayer" data-id="${p}">✓</button>`}
          <span class="grow">${PRAYER_LABELS[p]}</span><span class="time">${timeText(times[p])}</span></li>`).join('')}</ul>
    </div>` +
    `<div class="card glass reveal">
      <div class="card-head"><h2 class="display">🔥 Prayer streak</h2><span class="pill">${prayerStreak()} days</span></div>
      <p class="small muted">Days in a row with all 5 prayers marked. Bright = all 5, soft = some.</p>
      ${heatmap((k) => { const c = PRAYER_NAMES.filter((p) => prayerDone(k, p)).length; return c === 5 ? 'on' : c ? 'half' : ''; }, 'var(--rituals)')}
    </div>` +
    `<div class="card glass reveal">
      <div class="card-head"><h2 class="display">💭 Today's intention</h2></div>
      <p class="quote">“${affirmationOfTheDay()}”</p>
      <form class="add-row" data-form="intention">
        <input name="text" placeholder="One intention for today…" value="${esc(data.intentions[day] || '')}">
        <button class="btn small">Save</button></form>
    </div>`;
}

function renderSettings() {
  const s = data.settings;
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  const permText = {
    granted: '✅ Notifications are on.',
    denied: '🚫 Notifications are blocked. Turn them on in your phone or browser settings.',
    default: 'Tap "Allow notifications" to get reminders.',
    unsupported: 'On iPhone, first add this app to your Home Screen (Share → Add to Home Screen) and open it from there.',
  }[perm];
  const checked = (v) => (v ? 'checked' : '');

  $('settingsGrid').innerHTML = `
    <div class="card glass reveal">
      <div class="card-head"><h2 class="display">✨ You</h2></div>
      <label class="label">Your name <input data-setting="name" data-scope="profile" value="${esc(data.profile.name)}"></label>
      <h3>Style</h3>
      <div class="themes">${themeSwatches(data.profile.theme, 'set-theme')}</div>
      <div class="btn-row">
        <button class="btn ghost small" data-action="toggle-edit-from-settings">Customize home</button>
        <button class="btn ghost small" data-action="redo-plan">Redo my plan</button>
        <button class="btn ghost small" data-action="replay-intro">Replay intro</button>
      </div>
    </div>

    <div class="card glass reveal">
      <div class="card-head"><h2 class="display">🕌 Prayer times</h2></div>
      <button class="btn small" data-action="locate">📍 Use my location</button>
      <p class="small muted">Now: ${esc(s.place)} (${s.lat.toFixed(3)}, ${s.lon.toFixed(3)})</p>
      <div class="two">
        <label class="label">Latitude <input type="number" step="0.0001" data-setting="lat" data-type="number" value="${s.lat}"></label>
        <label class="label">Longitude <input type="number" step="0.0001" data-setting="lon" data-type="number" value="${s.lon}"></label>
      </div>
      <label class="label">Method <select data-setting="method">${Object.entries(PRAYER_METHODS).map(([k, m]) => `<option value="${k}" ${k === s.method ? 'selected' : ''}>${m.name}</option>`).join('')}</select></label>
      <label class="label">Asr <select data-setting="asr" data-type="number">
        <option value="1" ${s.asr == 1 ? 'selected' : ''}>Standard (Shafi, Maliki, Hanbali)</option>
        <option value="2" ${s.asr == 2 ? 'selected' : ''}>Hanafi</option></select></label>
    </div>

    <div class="card glass reveal">
      <div class="card-head"><h2 class="display">🔔 Reminders</h2></div>
      <div class="btn-row" style="margin-top:0">
        <button class="btn small" data-action="allow-notify">Allow notifications</button>
        <button class="btn ghost small" data-action="test-notify">Send a test</button>
      </div>
      <p class="small muted">${permText}</p>
      <h3>Prayers</h3>
      <label class="switch"><input type="checkbox" data-setting="prayerRemind" data-type="check" ${checked(s.prayerRemind)}> Remind me for prayers</label>
      <label class="label">Minutes before (0 = on time) <input type="number" min="0" max="60" data-setting="prayerBefore" data-type="number" value="${s.prayerBefore}"></label>
      <h3>Water</h3>
      <label class="switch"><input type="checkbox" data-setting="waterRemind" data-type="check" ${checked(s.waterRemind)}> Remind me to drink water</label>
      <div class="two">
        <label class="label">From <input type="time" data-setting="waterStart" value="${s.waterStart}"></label>
        <label class="label">Until <input type="time" data-setting="waterEnd" value="${s.waterEnd}"></label>
      </div>
      <div class="two">
        <label class="label">Every (minutes) <input type="number" min="15" max="360" step="5" data-setting="waterEvery" data-type="number" value="${s.waterEvery}"></label>
        <label class="label">Goal (glasses) <input type="number" min="1" max="20" data-setting="waterGoal" data-type="number" value="${s.waterGoal}"></label>
      </div>
      <h3>Snacks</h3>
      <label class="switch"><input type="checkbox" data-setting="snackRemind" data-type="check" ${checked(s.snackRemind)}> Remind me to eat a snack</label>
      <ul class="list">${s.snackTimes.map((t, i) => `<li><span class="grow">🍎 ${t}</span><button class="icon-btn" data-action="snack-delete" data-id="${i}" aria-label="Delete">🗑</button></li>`).join('') || '<li class="muted">No snack times yet.</li>'}</ul>
      <form class="add-row" data-form="snack"><input name="time" type="time" required><button class="btn small">Add time</button></form>
    </div>

    <div class="card glass reveal">
      <div class="card-head"><h2 class="display">💾 Your data</h2></div>
      <p class="small muted">Everything is saved only on this device. Export a backup to move it to your phone or laptop.</p>
      <div class="btn-row">
        <button class="btn small" data-action="export">Export backup</button>
        <label class="btn ghost small" style="cursor:pointer">Import backup<input type="file" id="importInput" accept=".json,application/json" hidden></label>
        <button class="btn danger small" data-action="reset">Delete all data</button>
      </div>
    </div>`;
}

const PAGE_RENDERERS = { home: renderHome, health: renderHealth, habits: renderHabits, rituals: renderRituals, settings: renderSettings };

function render() {
  $('topDate').textContent = new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
  $('pageTitle').textContent = PAGE_TITLES[currentPage];
  PAGE_RENDERERS[currentPage]();
  watchReveals();
}

function showPage(name) {
  currentPage = name;
  document.querySelectorAll('.page').forEach((p) => p.classList.toggle('active', p.id === 'page-' + name));
  document.querySelectorAll('.nav button').forEach((b) => b.classList.toggle('active', b.dataset.go === name));
  if (name !== 'home') $('page-home').classList.remove('editing');
  window.scrollTo({ top: 0 });
  render();
}

/* =========================================================
   7. SCROLL EFFECTS
   ========================================================= */
// Cards rise in when they scroll into view
const revealObserver = 'IntersectionObserver' in window
  ? new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('seen'); revealObserver.unobserve(e.target); } });
    }, { threshold: 0.08 })
  : null;

let firstRender = true;
function watchReveals() {
  document.querySelectorAll('.reveal:not(.seen)').forEach((el, i) => {
    if (!revealObserver || !firstRender) { el.classList.add('seen'); return; } // after the first load, no waiting
    el.style.transitionDelay = Math.min(i * 70, 400) + 'ms';
    revealObserver.observe(el);
  });
}

// Header gets glassy and smaller, and bubbles move slowly (parallax) while scrolling
window.addEventListener('scroll', () => {
  $('topBar').classList.toggle('scrolled', window.scrollY > 10);
  $('bubbles').style.transform = `translateY(${-window.scrollY * 0.15}px)`;
}, { passive: true });

/* =========================================================
   8. REMINDERS
   ========================================================= */
function todaysReminders() {
  const s = data.settings;
  const day = dateKey();
  const list = [];
  if (s.prayerRemind) {
    const times = todayPrayerTimes();
    for (const p of PRAYER_NAMES) {
      const t = new Date(times[p].getTime() - s.prayerBefore * 60000);
      const when = s.prayerBefore > 0 ? `in ${s.prayerBefore} minutes` : 'now';
      list.push({ key: `${day}-prayer-${p}`, time: t, title: `🕌 ${PRAYER_LABELS[p]}`, body: `${PRAYER_LABELS[p]} prayer is ${when} (${timeText(times[p])}).` });
    }
  }
  if (s.waterRemind && s.waterEvery >= 15) {
    let t = timeToday(s.waterStart);
    const end = timeToday(s.waterEnd);
    while (t <= end) {
      list.push({ key: `${day}-water-${t.getHours()}:${t.getMinutes()}`, time: new Date(t), title: '💧 Water time', body: 'Drink a glass of water and tap +1 in your planner.' });
      t = new Date(t.getTime() + s.waterEvery * 60000);
    }
  }
  if (s.snackRemind) {
    for (const hhmm of s.snackTimes) {
      list.push({ key: `${day}-snack-${hhmm}`, time: timeToday(hhmm), title: '🍎 Snack time', body: 'Time for a healthy snack!' });
    }
  }
  return list.sort((a, b) => a.time - b.time);
}

async function showNotification(title, body) {
  if (!('Notification' in window) || Notification.permission !== 'granted') {
    toast(`${title} · ${body}`);
    return;
  }
  const reg = navigator.serviceWorker && (await navigator.serviceWorker.getRegistration());
  if (reg) reg.showNotification(title, { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: title });
  else new Notification(title, { body, icon: 'icons/icon-192.png' });
}

function checkReminders() {
  const now = new Date();
  const today = dateKey();
  for (const key in data.notified) if (!key.startsWith(today)) delete data.notified[key];
  for (const r of todaysReminders()) {
    const late = now - r.time;
    if (late >= 0 && late < 10 * 60000 && !data.notified[r.key]) {
      data.notified[r.key] = true;
      showNotification(r.title, r.body);
    }
  }
  save();
}

/* =========================================================
   9. ONBOARDING
   ========================================================= */
const THEMES = {
  plum: { name: 'Plum & gold', colors: ['#3b2142', '#ecc98f'] },
  rose: { name: 'Rose quartz', colors: ['#f4d6e4', '#c9739b'] },
  pearl: { name: 'Pearl silver', colors: ['#dfe3ee', '#7d87ad'] },
  midnight: { name: 'Midnight chrome', colors: ['#18204a', '#a9bcff'] },
  sage: { name: 'Sage & bronze', colors: ['#24342c', '#d8b67e'] },
};

function themeSwatches(selected, action) {
  return Object.entries(THEMES).map(([k, t]) => `
    <button class="theme-swatch ${k === selected ? 'on' : ''}" data-action="${action}" data-id="${k}">
      <i style="background:linear-gradient(135deg, ${t.colors[0]} 45%, ${t.colors[1]})"></i>${t.name}</button>`).join('');
}

function applyTheme(name) {
  document.body.dataset.theme = name;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = THEMES[name].colors[0];
}

const ob = { step: 0, goals: [], habits: [], customGoals: [], customHabits: [], plan: null };
const OB_STEPS = 6;

function startOnboarding() {
  ob.step = 0;
  ob.goals = data.goals.map((g) => g.text);
  ob.habits = data.habits.map((h) => h.name);
  ob.customGoals = ob.goals.filter((g) => !GOAL_OPTIONS.some((o) => o.text === g));
  ob.customHabits = ob.habits.filter((h) => !HABIT_OPTIONS.includes(h));
  $('obName').value = data.profile.name;
  $('obWishes').value = '';
  $('obPrayers').checked = data.settings.prayerRemind;
  $('obWater').checked = data.settings.waterRemind;
  $('obSnacks').checked = data.settings.snackRemind;
  $('app').classList.remove('show');
  $('onboarding').classList.add('show');
  renderOnboarding();
}

function renderOnboarding() {
  document.querySelectorAll('.ob-step').forEach((s) => s.classList.toggle('active', Number(s.dataset.step) === ob.step));
  $('obProgress').innerHTML = Array.from({ length: OB_STEPS }, (_, i) => `<i class="${i <= ob.step ? 'on' : ''}"></i>`).join('');
  $('obThemes').innerHTML = themeSwatches(data.profile.theme, 'ob-theme');
  const chip = (list, value) => `<button class="chip ${ob[list].includes(value) ? 'on' : ''}" data-action="ob-chip" data-list="${list}" data-value="${esc(value)}">${esc(value)}</button>`;
  $('obGoals').innerHTML = GOAL_OPTIONS.map((o) => o.text).concat(ob.customGoals).map((g) => chip('goals', g)).join('');
  $('obHabits').innerHTML = HABIT_OPTIONS.concat(ob.customHabits).map((h) => chip('habits', h)).join('');
  $('obBack').style.visibility = ob.step === 0 || ob.step === 5 ? 'hidden' : 'visible';
  $('obNext').textContent = ob.step === 4 ? 'Create my plan ✨' : ob.step === 5 ? 'Start my planner ✨' : 'Next';
  $('obNext').style.visibility = ob.step === 5 && !ob.plan ? 'hidden' : 'visible'; // hide while the plan is being made
}

function onboardingNext() {
  if (ob.step < 4) { ob.step++; renderOnboarding(); return; }
  if (ob.step === 4) {
    ob.step = 5;
    ob.plan = null;
    $('obLoading').hidden = false;
    $('obPlan').hidden = true;
    renderOnboarding();
    // The assistant "thinks" for a moment, then shows the plan
    setTimeout(() => {
      ob.plan = buildPlan({
        name: $('obName').value.trim(), goals: ob.goals, habits: ob.habits,
        wishes: $('obWishes').value, prayers: $('obPrayers').checked,
      });
      showPlan(ob.plan);
      renderOnboarding();
    }, 2200);
    return;
  }
  finishOnboarding();
}

function showPlan(plan) {
  $('obLoading').hidden = true;
  $('obPlan').hidden = false;
  $('obPlan').innerHTML = `
    <p class="eyebrow">Your plan is ready</p>
    <h2 class="display">Your <em class="metal-text">life project</em></h2>
    <p class="muted">${esc(plan.message)}</p>
    <div class="plan-block"><h4>🎯 Goals</h4><ul>${plan.goals.map((g) => `<li>${esc(g)}</li>`).join('')}</ul></div>
    <div class="plan-block"><h4>🌱 Daily habits</h4><ul>${plan.habits.map((h) => `<li>${esc(h)}</li>`).join('')}</ul></div>
    <div class="plan-block"><h4>🕰️ Your daily rhythm</h4><ul>${Object.entries(plan.rhythm).map(([part, items]) => `<li><b>${part}:</b> ${items.map(esc).join(', ')}</li>`).join('')}</ul></div>
    <p class="small muted">You can change everything later in Habits and Settings.</p>`;
}

function finishOnboarding() {
  const plan = ob.plan;
  data.profile.name = $('obName').value.trim();
  data.profile.onboarded = true;
  data.plan = { rhythm: plan.rhythm, focus: plan.focus, created: dateKey() };
  data.settings.prayerRemind = $('obPrayers').checked;
  data.settings.waterRemind = $('obWater').checked;
  data.settings.snackRemind = $('obSnacks').checked;

  // Add the plan's goals and habits (keeping the ones that already exist)
  for (const text of plan.goals) {
    if (!data.goals.some((g) => g.text === text)) {
      const option = GOAL_OPTIONS.find((o) => o.text === text);
      data.goals.push({ id: newId('g'), text, area: option ? option.area : 'habits', done: false });
    }
  }
  for (const name of plan.habits) {
    if (!data.habits.some((h) => h.name === name)) data.habits.push({ id: newId('h'), name });
  }
  save();
  $('onboarding').classList.remove('show');
  openApp();
  toast(`Welcome${data.profile.name ? ', ' + data.profile.name : ''} ✨ Your planner is ready`);
}

/* =========================================================
   10. ASSISTANT SHEET
   ========================================================= */
const CHAT_SUGGESTIONS = ['How was my week?', 'Plan my day', 'My weight', 'My prayers', 'My habits', 'My goals'];

function openAssistant() {
  $('assistant').classList.add('show');
  $('dim').classList.add('show');
  if ($('chat').children.length === 0) {
    addMessage('bot', `${greeting()}${data.profile.name ? ', ' + data.profile.name : ''} 💫\nI'm your planner assistant. Ask me about your week, your habits, prayers, water or weight.`);
  }
  $('chatChips').innerHTML = CHAT_SUGGESTIONS.map((q) => `<button class="chip" data-action="ask" data-value="${q}">${q}</button>`).join('');
}

function closeAssistant() {
  $('assistant').classList.remove('show');
  $('dim').classList.remove('show');
}

function addMessage(who, text) {
  const div = document.createElement('div');
  div.className = 'msg ' + who;
  div.textContent = text;
  $('chat').appendChild(div);
  $('chat').scrollTop = $('chat').scrollHeight;
}

function ask(question) {
  if (!question.trim()) return;
  addMessage('me', question);
  setTimeout(() => addMessage('bot', assistantAnswer(question)), 450);
}

$('chatForm').addEventListener('submit', (e) => {
  e.preventDefault();
  ask($('chatInput').value);
  $('chatInput').value = '';
});

/* =========================================================
   11. ALL BUTTON ACTIONS
   ========================================================= */
const actions = {
  // Trackers
  prayer(el) {
    const day = dateKey();
    data.prayers[day] = data.prayers[day] || {};
    data.prayers[day][el.dataset.id] = !data.prayers[day][el.dataset.id];
    save();
    if (data.prayers[day][el.dataset.id]) sparkle(el);
    if (PRAYER_NAMES.every((p) => prayerDone(day, p))) toast('All 5 prayers done today 🌙 MashaAllah!');
    render();
  },
  'water-add'(el) {
    const k = dateKey();
    data.water[k] = (data.water[k] || 0) + 1;
    save();
    sparkle(el);
    if (data.water[k] === data.settings.waterGoal) toast('Water goal reached 💧 Well done!');
    render();
    $('waterRing') && $('waterRing').classList.add('pop');
  },
  'water-remove'() {
    const k = dateKey();
    data.water[k] = Math.max(0, (data.water[k] || 0) - 1);
    save();
    render();
  },
  habit(el) {
    const k = dateKey();
    const id = el.dataset.id;
    const list = data.habitLog[k] || [];
    data.habitLog[k] = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
    save();
    if (habitDone(id)) { sparkle(el); toast(`🔥 ${habitStreak(id)} day streak!`); }
    render();
  },
  'habit-delete'(el) {
    if (!confirm('Delete this habit and its history?')) return;
    data.habits = data.habits.filter((h) => h.id !== el.dataset.id);
    save();
    render();
  },
  goal(el) {
    const g = data.goals.find((x) => x.id === el.dataset.id);
    g.done = !g.done;
    save();
    if (g.done) { sparkle(el); toast('Goal achieved 🎉 So proud of you!'); }
    render();
  },
  'goal-delete'(el) {
    data.goals = data.goals.filter((g) => g.id !== el.dataset.id);
    save();
    render();
  },
  'weight-delete'(el) {
    data.weights = data.weights.filter((w) => w.date !== el.dataset.id);
    save();
    render();
  },
  'snack-delete'(el) {
    data.settings.snackTimes.splice(Number(el.dataset.id), 1);
    save();
    render();
  },

  // Home customization
  'toggle-edit'() {
    $('page-home').classList.toggle('editing');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },
  'toggle-edit-from-settings'() {
    showPage('home');
    $('page-home').classList.add('editing');
  },
  'w-up'(el) { moveWidget(el.dataset.id, -1); },
  'w-down'(el) { moveWidget(el.dataset.id, 1); },
  'w-hide'(el) {
    data.home = data.home.filter((id) => id !== el.dataset.id);
    save();
    render();
  },
  'w-add'(el) {
    data.home.push(el.dataset.id);
    save();
    render();
  },

  // Settings
  'set-theme'(el) {
    data.profile.theme = el.dataset.id;
    applyTheme(el.dataset.id);
    save();
    render();
  },
  locate() {
    if (!navigator.geolocation) return toast('Location is not available on this device');
    toast('Finding your location…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        data.settings.lat = pos.coords.latitude;
        data.settings.lon = pos.coords.longitude;
        data.settings.place = 'My location';
        save();
        toast('Prayer times updated 📍');
        render();
      },
      () => toast('Could not get your location. You can type it in.'),
      { timeout: 15000 }
    );
  },
  async 'allow-notify'() {
    if ('Notification' in window) await Notification.requestPermission();
    render();
  },
  'test-notify'() { showNotification('✨ Planner', 'Notifications work! You will get your reminders.'); },
  export() {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `planner-backup-${dateKey()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  },
  reset() {
    if (!confirm('Delete ALL your planner data on this device? Export a backup first if you want to keep it.')) return;
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(OLD_STORAGE_KEY);
    location.reload();
  },
  'redo-plan'() { startOnboarding(); },
  'replay-intro'() {
    $('app').classList.remove('show');
    const finish = playIntro(() => $('app').classList.add('show'));
    $('introBtn').onclick = finish;
  },

  // Onboarding
  'ob-theme'(el) {
    data.profile.theme = el.dataset.id;
    applyTheme(el.dataset.id);
    renderOnboarding();
  },
  'ob-chip'(el) {
    const list = ob[el.dataset.list];
    const value = el.dataset.value;
    ob[el.dataset.list] = list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
    renderOnboarding();
  },
  'ob-add-goal'() { addCustomChip('obGoalInput', 'goals', 'customGoals'); },
  'ob-add-habit'() { addCustomChip('obHabitInput', 'habits', 'customHabits'); },
  'ob-next'() { onboardingNext(); },
  'ob-back'() { ob.step = Math.max(0, ob.step - 1); renderOnboarding(); },

  // Assistant
  'open-assistant'() { openAssistant(); },
  'close-assistant'() { closeAssistant(); },
  ask(el) { ask(el.dataset.value); },
};

function moveWidget(id, direction) {
  const i = data.home.indexOf(id);
  const j = i + direction;
  if (j < 0 || j >= data.home.length) return;
  [data.home[i], data.home[j]] = [data.home[j], data.home[i]];
  save();
  render();
}

function addCustomChip(inputId, list, customList) {
  const value = $(inputId).value.trim();
  if (!value) return;
  if (!ob[customList].includes(value)) ob[customList].push(value);
  if (!ob[list].includes(value)) ob[list].push(value);
  $(inputId).value = '';
  renderOnboarding();
}

// One listener for every button in the app
document.addEventListener('click', (e) => {
  const actionEl = e.target.closest('[data-action]');
  if (actionEl && actions[actionEl.dataset.action]) {
    e.preventDefault();
    actions[actionEl.dataset.action](actionEl);
    return;
  }
  const goEl = e.target.closest('[data-go]');
  if (goEl) showPage(goEl.dataset.go);
});

// Pressing Enter in the onboarding "add your own" boxes
['obGoalInput', 'obHabitInput'].forEach((id) => {
  $(id).addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); actions[id === 'obGoalInput' ? 'ob-add-goal' : 'ob-add-habit'](); }
  });
});

// Settings inputs: save when they change
document.addEventListener('change', async (e) => {
  const el = e.target;
  if (el.id === 'importInput') return importBackup(el);
  if (!el.dataset.setting) return;
  let value = el.value;
  if (el.dataset.type === 'number') value = el.value === '' ? null : parseFloat(el.value);
  if (el.dataset.type === 'check') value = el.checked;
  if (el.dataset.scope === 'profile') {
    data.profile[el.dataset.setting] = value;
  } else {
    data.settings[el.dataset.setting] = value;
    if (el.dataset.setting === 'lat' || el.dataset.setting === 'lon') data.settings.place = 'Custom location';
  }
  save();
  render();
});

// Forms: add weight, habit, goal, snack time, intention
document.addEventListener('submit', (e) => {
  const form = e.target.closest('[data-form]');
  if (!form) return;
  e.preventDefault();
  const f = Object.fromEntries(new FormData(form));
  switch (form.dataset.form) {
    case 'weight':
      data.weights = data.weights.filter((w) => w.date !== f.date);
      data.weights.push({ date: f.date, kg: parseFloat(f.kg) });
      toast('Weight saved ⚖️');
      break;
    case 'habit':
      data.habits.push({ id: newId('h'), name: f.name.trim() });
      toast('Habit added 🌱');
      break;
    case 'goal':
      data.goals.push({ id: newId('g'), text: f.text.trim(), area: f.area, done: false });
      toast('Goal added 🎯');
      break;
    case 'snack':
      if (!data.settings.snackTimes.includes(f.time)) data.settings.snackTimes.push(f.time);
      data.settings.snackTimes.sort();
      break;
    case 'intention':
      data.intentions[dateKey()] = f.text.trim();
      toast('Intention saved 💭');
      break;
  }
  save();
  render();
});

async function importBackup(input) {
  const file = input.files[0];
  if (!file) return;
  try {
    const imported = JSON.parse(await file.text());
    if (!imported.settings) throw new Error('Not a planner backup');
    localStorage.setItem(STORAGE_KEY, JSON.stringify(imported));
    data = loadData();
    applyTheme(data.profile.theme);
    toast('Backup imported ✅');
    render();
  } catch (err) {
    toast('This file is not a valid backup');
  }
}

/* =========================================================
   12. START
   ========================================================= */
function openApp() {
  $('app').classList.add('show');
  showPage('home');
  firstRender = false;
  checkReminders(); // start reminders once the app is visible
}

applyTheme(data.profile.theme);
addRisingBubbles(14);

if (!data.profile.onboarded) {
  // First time: full intro, then the questions
  const finish = playIntro(startOnboarding);
  $('introBtn').onclick = finish;
} else {
  // Returning: a short "welcome back" entrance
  $('introTitle').innerHTML = `Welcome back${data.profile.name ? ',<br><em>' + esc(data.profile.name) + '</em>' : ''}`;
  $('introSub').textContent = affirmationOfTheDay();
  $('introBtn').textContent = 'Open my planner ✨';
  const finish = playIntro(openApp);
  $('introBtn').onclick = finish;
  setTimeout(() => { if ($('intro').classList.contains('show')) finish(); }, 3400);
}

setInterval(() => {
  if (!$('app').classList.contains('show')) return;
  checkReminders();
  if (['home', 'rituals', 'health'].includes(currentPage) && !document.querySelector('input:focus')) render();
}, 30000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && $('app').classList.contains('show')) { checkReminders(); render(); }
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch((err) => console.warn('Service worker failed', err));
}
