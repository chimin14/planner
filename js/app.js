// app.js — the main logic of the planner.
// All data is kept in one object and saved to localStorage after every change.

/* =========================================================
   1. DATA: load, save, defaults
   ========================================================= */
const STORAGE_KEY = 'pastel-planner';

const DEFAULT_DATA = {
  prayers: {},   // { "2026-12-18": { fajr: true, dhuhr: false, ... } }
  habits: [      // list of habits the user tracks
    { id: 'h1', emoji: '📖', name: 'Read 10 pages' },
    { id: 'h2', emoji: '🚶‍♀️', name: 'Walk 20 minutes' },
  ],
  habitLog: {},  // { "2026-12-18": ["h1", "h2"] } = habits done that day
  water: {},     // { "2026-12-18": 5 } = glasses that day
  weights: [],   // [ { date: "2026-12-18", kg: 60.5 } ]
  settings: {
    lat: 30.0444, lon: 31.2357, place: 'Cairo (default)',
    method: 'Egypt', asr: 1,
    prayerRemind: true, prayerBefore: 0,
    waterRemind: true, waterStart: '09:00', waterEnd: '22:00', waterEvery: 90, waterGoal: 8,
    snackRemind: true, snackTimes: ['11:00', '16:30'],
    weightGoal: null,
  },
  notified: {},  // reminders already shown today, so they don't repeat
};

function loadData() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved) {
      // Merge with defaults so new settings appear after an update
      return { ...DEFAULT_DATA, ...saved, settings: { ...DEFAULT_DATA.settings, ...saved.settings } };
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
   2. SMALL HELPERS
   ========================================================= */
const $ = (id) => document.getElementById(id);

// Date -> "2026-12-18" (in local time, not UTC)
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

// "14:30" -> Date today at 14:30
function timeToday(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
}

function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 2200);
}

function pop(el) {
  el.classList.remove('pop');
  void el.offsetWidth; // restart the animation
  el.classList.add('pop');
}

// Escape text before putting it into HTML (habit names come from the user)
function esc(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

/* =========================================================
   3. NAVIGATION between pages
   ========================================================= */
const PAGE_TITLES = { today: 'Today', prayers: 'Prayers', habits: 'Habits', weight: 'Weight', ai: 'Assistant', settings: 'Settings' };

function showPage(name) {
  document.querySelectorAll('.page').forEach((p) => p.classList.remove('active'));
  $('page-' + name).classList.add('active');
  document.querySelectorAll('.tab-bar button').forEach((b) => b.classList.toggle('active', b.dataset.go === name));
  $('pageTitle').textContent = PAGE_TITLES[name];
  window.scrollTo(0, 0);
  render();
}

document.addEventListener('click', (e) => {
  // Clicking a button inside a card should not also open the card's page
  if (e.target.closest('button:not([data-go]), input, label')) return;
  const target = e.target.closest('[data-go]');
  if (target) showPage(target.dataset.go);
});

/* =========================================================
   4. PRAYERS
   ========================================================= */
function todayPrayerTimes(date = new Date()) {
  const s = data.settings;
  return getPrayerTimes(date, s.lat, s.lon, s.method, Number(s.asr));
}

function prayerDone(day, name) {
  return Boolean(data.prayers[day] && data.prayers[day][name]);
}

function togglePrayer(name, day = dateKey()) {
  data.prayers[day] = data.prayers[day] || {};
  data.prayers[day][name] = !data.prayers[day][name];
  save();
  const count = PRAYER_NAMES.filter((p) => prayerDone(day, p)).length;
  if (count === 5 && data.prayers[day][name]) toast('All 5 prayers done today 🌙 MashaAllah!');
  render();
}

// The next prayer that has not started yet (may be tomorrow's Fajr)
function nextPrayer() {
  const now = new Date();
  const times = todayPrayerTimes();
  for (const name of PRAYER_NAMES) {
    if (times[name] > now) return { name, time: times[name] };
  }
  const tomorrow = daysAgo(-1);
  return { name: 'fajr', time: todayPrayerTimes(tomorrow).fajr };
}

function prayerStreak() {
  let streak = 0;
  // If today is not complete yet, start counting from yesterday
  let i = PRAYER_NAMES.every((p) => prayerDone(dateKey(), p)) ? 0 : 1;
  while (PRAYER_NAMES.every((p) => prayerDone(dateKey(daysAgo(i)), p))) {
    streak++;
    i++;
  }
  return streak;
}

function renderPrayers() {
  const day = dateKey();
  const times = todayPrayerTimes();
  const next = nextPrayer();
  const minutesLeft = Math.round((next.time - new Date()) / 60000);
  const left = minutesLeft >= 60 ? `${Math.floor(minutesLeft / 60)}h ${minutesLeft % 60}m` : `${minutesLeft}m`;
  $('todayNextPrayer').textContent = `${PRAYER_LABELS[next.name]} in ${left}`;

  // Today card: 5 tappable circles
  $('todayPrayerDots').innerHTML = PRAYER_NAMES.map((p) => `
    <div class="prayer-dot">
      <button class="${prayerDone(day, p) ? 'done' : ''}" data-prayer="${p}">${prayerDone(day, p) ? '✓' : ''}</button>
      ${PRAYER_LABELS[p]}<br>${timeText(times[p])}
    </div>`).join('');

  // Prayers page: full list including sunrise
  const order = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
  $('prayerList').innerHTML = order.map((p) => {
    const isNext = p === next.name && times[p].getDate() === next.time.getDate();
    const button = p === 'sunrise'
      ? '<span class="check" style="visibility:hidden"></span>'
      : `<button class="check ${prayerDone(day, p) ? 'done' : ''}" data-prayer="${p}">✓</button>`;
    return `<li class="${isNext ? 'next' : ''} ${p === 'sunrise' ? 'sunrise' : ''}">
      ${button}<span class="name">${PRAYER_LABELS[p]}</span><span class="time">${timeText(times[p])}</span></li>`;
  }).join('');

  const s = data.settings;
  $('prayerLocation').textContent = `📍 ${s.place} · ${PRAYER_METHODS[s.method].name}`;
  $('prayerStreak').textContent = `${prayerStreak()} days`;

  // Last 28 days heatmap: full = all 5, half = some
  let cells = '';
  for (let i = 27; i >= 0; i--) {
    const k = dateKey(daysAgo(i));
    const count = PRAYER_NAMES.filter((p) => prayerDone(k, p)).length;
    cells += `<div class="${count === 5 ? 'on' : count > 0 ? 'half' : ''}" title="${k}: ${count}/5"></div>`;
  }
  $('prayerHeatmap').innerHTML = cells;
}

document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-prayer]');
  if (btn) { togglePrayer(btn.dataset.prayer); }
});

/* =========================================================
   5. WATER
   ========================================================= */
function renderWater() {
  const count = data.water[dateKey()] || 0;
  const goal = data.settings.waterGoal;
  $('waterCount').textContent = count;
  $('waterText').textContent = `${count} / ${goal} glasses`;
  $('waterRing').style.setProperty('--pct', Math.min(100, (count / goal) * 100));
}

$('waterAdd').addEventListener('click', () => {
  const k = dateKey();
  data.water[k] = (data.water[k] || 0) + 1;
  save();
  if (data.water[k] === data.settings.waterGoal) toast('Water goal reached 💧 Well done!');
  render();
  pop($('waterRing'));
});

$('waterRemove').addEventListener('click', () => {
  const k = dateKey();
  data.water[k] = Math.max(0, (data.water[k] || 0) - 1);
  save();
  render();
});

/* =========================================================
   6. HABITS
   ========================================================= */
function habitDone(id, day = dateKey()) {
  return (data.habitLog[day] || []).includes(id);
}

function toggleHabit(id) {
  const k = dateKey();
  const list = data.habitLog[k] || [];
  data.habitLog[k] = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  save();
  if (habitDone(id)) toast(`Streak: ${habitStreak(id)} days 🔥`);
  render();
}

function habitStreak(id) {
  let streak = 0;
  let i = habitDone(id) ? 0 : 1; // today not done yet? count from yesterday
  while (habitDone(id, dateKey(daysAgo(i)))) {
    streak++;
    i++;
  }
  return streak;
}

function renderHabits() {
  const done = data.habits.filter((h) => habitDone(h.id)).length;
  $('todayHabitCount').textContent = `${done} / ${data.habits.length}`;

  $('todayHabits').innerHTML = data.habits.map((h) => `
    <li>
      <button class="check ${habitDone(h.id) ? 'done' : ''}" data-habit="${h.id}">✓</button>
      <span>${esc(h.emoji)} ${esc(h.name)}</span>
      <span class="streak">🔥 ${habitStreak(h.id)}</span>
    </li>`).join('') || '<li class="muted">No habits yet. Add one in the Habits tab.</li>';

  // Habits page: one card per habit with a 28-day heatmap
  $('habitCards').innerHTML = data.habits.map((h) => {
    let cells = '';
    for (let i = 27; i >= 0; i--) {
      cells += `<div class="${habitDone(h.id, dateKey(daysAgo(i))) ? 'on' : ''}"></div>`;
    }
    return `<div class="card accent-habit">
      <div class="card-head">
        <h2>${esc(h.emoji)} ${esc(h.name)}</h2>
        <button class="link-btn" data-delete-habit="${h.id}" aria-label="Delete">🗑</button>
      </div>
      <ul class="habit-list"><li>
        <button class="check ${habitDone(h.id) ? 'done' : ''}" data-habit="${h.id}">✓</button>
        <span>${habitDone(h.id) ? 'Done today' : 'Not done yet today'}</span>
        <span class="streak">🔥 ${habitStreak(h.id)} day streak</span>
      </li></ul>
      <div class="heatmap">${cells}</div>
    </div>`;
  }).join('');
}

document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-habit]');
  if (btn) toggleHabit(btn.dataset.habit);

  const del = e.target.closest('[data-delete-habit]');
  if (del && confirm('Delete this habit and its history?')) {
    data.habits = data.habits.filter((h) => h.id !== del.dataset.deleteHabit);
    save();
    render();
  }
});

$('habitForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('habitName').value.trim();
  if (!name) return;
  data.habits.push({ id: 'h' + Date.now(), emoji: $('habitEmoji').value.trim() || '🌸', name });
  save();
  $('habitName').value = '';
  $('habitEmoji').value = '';
  toast('Habit added 🌱');
  render();
});

/* =========================================================
   7. WEIGHT
   ========================================================= */
function sortedWeights() {
  return [...data.weights].sort((a, b) => a.date.localeCompare(b.date));
}

// Draws a simple line chart as SVG
function weightChartSVG(points, height = 160, showLabels = true) {
  if (points.length === 0) return '<p class="muted small">No weight saved yet. Add your first entry in the Weight tab.</p>';
  const width = 320, pad = showLabels ? 28 : 8;
  const goal = data.settings.weightGoal;
  const values = points.map((p) => p.kg).concat(goal ? [goal] : []);
  let min = Math.min(...values), max = Math.max(...values);
  if (max - min < 1) { min -= 0.5; max += 0.5; }

  const x = (i) => pad + (points.length === 1 ? (width - 2 * pad) / 2 : (i * (width - 2 * pad)) / (points.length - 1));
  const y = (kg) => 10 + ((max - kg) * (height - 30)) / (max - min);

  const line = points.map((p, i) => `${x(i)},${y(p.kg)}`).join(' ');
  const area = `${x(0)},${height - 20} ${line} ${x(points.length - 1)},${height - 20}`;
  const dots = points.map((p, i) => `<circle class="dot" cx="${x(i)}" cy="${y(p.kg)}" r="4"><title>${p.date}: ${p.kg} kg</title></circle>`).join('');
  const goalLine = goal ? `<line class="goal" x1="${pad}" x2="${width - pad}" y1="${y(goal)}" y2="${y(goal)}"></line>` : '';
  const labels = showLabels ? `
    <text x="0" y="${y(max) + 4}">${max.toFixed(1)}</text>
    <text x="0" y="${y(min) + 4}">${min.toFixed(1)}</text>
    <text x="${pad}" y="${height - 4}">${points[0].date.slice(5)}</text>
    <text x="${width - pad}" y="${height - 4}" text-anchor="end">${points[points.length - 1].date.slice(5)}</text>` : '';

  return `<svg class="chart" viewBox="0 0 ${width} ${height}">
    <polygon class="area" points="${area}"></polygon>${goalLine}
    <polyline class="line" points="${line}"></polyline>${dots}${labels}</svg>`;
}

function renderWeight() {
  const points = sortedWeights();
  const last = points[points.length - 1];
  $('todayWeight').textContent = last ? `${last.kg} kg` : '—';
  $('todayWeightChart').innerHTML = weightChartSVG(points.slice(-14), 90, false);
  $('weightChart').innerHTML = weightChartSVG(points.slice(-30));

  if (points.length >= 2) {
    const diff = (last.kg - points[0].kg).toFixed(1);
    $('weightChange').textContent = `${diff > 0 ? '+' : ''}${diff} kg since ${points[0].date}`;
  } else {
    $('weightChange').textContent = '';
  }
  if (document.activeElement !== $('weightGoal')) $('weightGoal').value = data.settings.weightGoal || '';

  $('weightHistory').innerHTML = points.slice().reverse().map((p) => `
    <li><span>${p.date}</span><span><b>${p.kg} kg</b>
    <button class="link-btn" data-delete-weight="${p.date}" aria-label="Delete">🗑</button></span></li>`).join('')
    || '<li class="muted">Nothing yet.</li>';
}

$('weightForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const kg = parseFloat($('weightValue').value);
  const date = $('weightDate').value;
  if (!kg || !date) return;
  data.weights = data.weights.filter((w) => w.date !== date); // one entry per day
  data.weights.push({ date, kg });
  save();
  $('weightValue').value = '';
  toast('Weight saved ⚖️');
  render();
});

$('weightGoal').addEventListener('change', () => {
  data.settings.weightGoal = parseFloat($('weightGoal').value) || null;
  save();
  render();
});

document.addEventListener('click', (e) => {
  const del = e.target.closest('[data-delete-weight]');
  if (del) {
    data.weights = data.weights.filter((w) => w.date !== del.dataset.deleteWeight);
    save();
    render();
  }
});

/* =========================================================
   8. REMINDERS (prayers, water, snacks)
   ========================================================= */
// Builds the list of all reminders for today: [{ key, time, title, body }]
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
      list.push({ key: `${day}-water-${timeText(t)}`, time: new Date(t), title: '💧 Water time', body: 'Drink a glass of water and tap +1 in your planner.' });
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
    toast(`${title}: ${body}`); // fallback: show inside the app
    return;
  }
  // On phones, notifications must be shown by the service worker
  const reg = navigator.serviceWorker && (await navigator.serviceWorker.getRegistration());
  if (reg) {
    reg.showNotification(title, { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: title });
  } else {
    new Notification(title, { body, icon: 'icons/icon-192.png' });
  }
}

// Runs every 30 seconds while the app is open
function checkReminders() {
  const now = new Date();
  const today = dateKey();
  // Forget yesterday's "already shown" list
  for (const key in data.notified) {
    if (!key.startsWith(today)) delete data.notified[key];
  }
  for (const r of todaysReminders()) {
    const late = now - r.time;
    // Due in the last 10 minutes and not shown yet
    if (late >= 0 && late < 10 * 60000 && !data.notified[r.key]) {
      data.notified[r.key] = true;
      showNotification(r.title, r.body);
    }
  }
  save();
}

function renderReminders() {
  const now = new Date();
  const upcoming = todaysReminders().filter((r) => r.time > now).slice(0, 4);
  $('todayReminders').innerHTML = upcoming.map((r) => `<li><span>${r.title}</span><span class="muted">${timeText(r.time)}</span></li>`).join('')
    || '<li class="muted">No more reminders today. Rest well 🌙</li>';
}

/* =========================================================
   9. SETTINGS
   ========================================================= */
// Fill the method dropdown once
$('methodSelect').innerHTML = Object.entries(PRAYER_METHODS).map(([k, m]) => `<option value="${k}">${m.name}</option>`).join('');

function renderSettings() {
  const s = data.settings;
  $('locationText').textContent = `Current: ${s.place} (${s.lat.toFixed(3)}, ${s.lon.toFixed(3)})`;
  $('latInput').value = s.lat;
  $('lonInput').value = s.lon;
  $('methodSelect').value = s.method;
  $('asrSelect').value = s.asr;
  $('prayerRemindOn').checked = s.prayerRemind;
  $('prayerRemindBefore').value = s.prayerBefore;
  $('waterRemindOn').checked = s.waterRemind;
  $('waterStart').value = s.waterStart;
  $('waterEnd').value = s.waterEnd;
  $('waterEvery').value = s.waterEvery;
  $('waterGoal').value = s.waterGoal;
  $('snackRemindOn').checked = s.snackRemind;
  $('snackList').innerHTML = s.snackTimes.map((t, i) => `
    <li><span>🍎 ${t}</span><button class="link-btn" data-delete-snack="${i}" aria-label="Delete">🗑</button></li>`).join('')
    || '<li class="muted">No snack times yet.</li>';

  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  $('notifyStatus').textContent = {
    granted: '✅ Notifications are on. Reminders show while the app is open or running in the background.',
    denied: '🚫 Notifications are blocked. Turn them on in your phone or browser settings.',
    default: 'Tap "Allow notifications" to get reminders.',
    unsupported: 'On iPhone, first add this app to your Home Screen (Share → Add to Home Screen), then open it from there.',
  }[perm];
}

// Save any settings field when it changes
function bindSetting(id, key, type = 'text') {
  $(id).addEventListener('change', () => {
    const el = $(id);
    let value = el.value;
    if (type === 'number') value = parseFloat(value) || 0;
    if (type === 'check') value = el.checked;
    data.settings[key] = value;
    save();
    render();
  });
}
bindSetting('methodSelect', 'method');
bindSetting('asrSelect', 'asr', 'number');
bindSetting('prayerRemindOn', 'prayerRemind', 'check');
bindSetting('prayerRemindBefore', 'prayerBefore', 'number');
bindSetting('waterRemindOn', 'waterRemind', 'check');
bindSetting('waterStart', 'waterStart');
bindSetting('waterEnd', 'waterEnd');
bindSetting('waterEvery', 'waterEvery', 'number');
bindSetting('waterGoal', 'waterGoal', 'number');
bindSetting('snackRemindOn', 'snackRemind', 'check');

// Typing coordinates by hand
['latInput', 'lonInput'].forEach((id) => {
  $(id).addEventListener('change', () => {
    const lat = parseFloat($('latInput').value), lon = parseFloat($('lonInput').value);
    if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      data.settings.lat = lat;
      data.settings.lon = lon;
      data.settings.place = 'Custom location';
      save();
      render();
    }
  });
});

$('locateBtn').addEventListener('click', () => {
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
    () => toast('Could not get location. You can type it in below.'),
    { enableHighAccuracy: false, timeout: 15000 }
  );
});

$('snackAdd').addEventListener('click', () => {
  const t = $('snackTime').value;
  if (!t) return toast('Pick a time first');
  if (!data.settings.snackTimes.includes(t)) data.settings.snackTimes.push(t);
  data.settings.snackTimes.sort();
  save();
  render();
});

document.addEventListener('click', (e) => {
  const del = e.target.closest('[data-delete-snack]');
  if (del) {
    data.settings.snackTimes.splice(Number(del.dataset.deleteSnack), 1);
    save();
    render();
  }
});

$('notifyBtn').addEventListener('click', async () => {
  if (!('Notification' in window)) return renderSettings();
  await Notification.requestPermission();
  render();
});

$('testNotifyBtn').addEventListener('click', () => showNotification('🌸 Planner', 'Notifications work! You will get your reminders.'));

// Backup: download all data as a JSON file
$('exportBtn').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `planner-backup-${dateKey()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
});

$('importInput').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const imported = JSON.parse(await file.text());
    if (!imported.settings) throw new Error('Not a planner backup');
    localStorage.setItem(STORAGE_KEY, JSON.stringify(imported));
    data = loadData();
    toast('Backup imported ✅');
    render();
  } catch (err) {
    toast('This file is not a valid backup');
  }
  e.target.value = '';
});

$('resetBtn').addEventListener('click', () => {
  if (confirm('Delete ALL your planner data on this device? Export a backup first if you want to keep it.')) {
    localStorage.removeItem(STORAGE_KEY);
    data = loadData();
    render();
    toast('All data deleted');
  }
});

/* =========================================================
   10. START THE APP
   ========================================================= */
function render() {
  $('topDate').textContent = new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
  $('weightDate').value = $('weightDate').value || dateKey();
  renderPrayers();
  renderWater();
  renderHabits();
  renderWeight();
  renderReminders();
  renderSettings();
}

render();
checkReminders();
setInterval(() => { checkReminders(); renderPrayers(); renderReminders(); }, 30000);
// When the user comes back to the app, refresh right away
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) { checkReminders(); render(); }
});

// Register the service worker: makes the app installable and work offline
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch((err) => console.warn('Service worker failed', err));
}
