# ✨ Planner — your life project

A glassy, metallic, bubbly planner for your **health**, **habits** and **rituals**.
It is a **PWA** (Progressive Web App): one website that installs like an app on
**iPhone**, **Android (Xiaomi)** and **MacBook**, and adapts to each screen. It is written in
plain HTML, CSS and JavaScript, with no frameworks and no build step.

## What's inside (version 2)

- **Entrance animation:** glowing particles swirl into a halo, then "You are the author" fades in.
  When you come back, it greets you by name.
- **Onboarding:** your name, a style (5 themes), the goals that would make your year,
  the habits you want to repeat, and your wishes in your own words.
- **Assistant:** it reads your answers (including keywords in your wishes, like "sleep" or
  "exams") and makes a plan with goals, daily habits and a morning / afternoon / evening rhythm.
  Tap the glowing orb at the top to ask it about your week, weight, water, prayers, habits or your day.
- **Home:** one main screen you can customize. Tap **Customize home** to move cards (↑ ↓),
  hide them (✕) or add them back.
- **Health 💧:** water ring with +1 glass, weight chart with a goal line and history, water and snack reminders.
- **Habits 🌱:** daily habits with 🔥 streaks and a 4-week grid, plus goals by area.
- **Rituals 🌙:** the 5 prayer times from your location, prayer streak, and a daily intention.
- **Settings ⚙️:** style, location and prayer method, all reminders, redo your plan, backup.

### Themes

Plum & gold (default), Rose quartz, Pearl silver, Midnight chrome, Sage & bronze.
Each theme is just a set of CSS variables at the top of `css/style.css`, so adding your own is easy.

### Screens

- **Phones:** one column, floating glass tab bar at the bottom, sizes scale with the screen
  (tested at 320px, iPhone 13 and Pixel 7 widths).
- **Mac / iPad:** the tab bar becomes a sidebar and cards flow in 2 to 3 columns.
- Cards rise in as you scroll, the header turns to glass, and the background bubbles move slowly.
- If your device has "reduce motion" turned on, the animations are switched off.

### About the assistant

Right now the assistant runs **on your device with simple rules** (`js/assistant.js`), so it
works offline and needs no account. To make it a real AI later (for example Claude), we would
add a tiny server that keeps the API key secret and forwards your question. The app already
has the place for it: `assistantAnswer()` is the only function that would change.

All data is saved **only on your device** (in `localStorage`). Use
**Settings → Export backup** to download a `.json` file, and **Import backup** on another
device to move your data. Your data from version 1 is brought over automatically.

## Files

```
index.html         the layout: intro, onboarding, pages, assistant
css/style.css      the glassy metallic design and the 5 themes
js/intro.js        the particle entrance animation and rising bubbles
js/assistant.js    goals, habits, plan builder and assistant answers
js/prayer.js       prayer time calculation (no internet needed)
js/app.js          data, pages, trackers, reminders, settings
sw.js              service worker: offline support + opening the app from a notification
manifest.json      app name, colors and icons for installing
icons/             app icons
```

## Run it on your computer

Service workers need a web server (opening `index.html` directly will not work fully).
In the project folder run:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## Put it online with GitHub Pages

1. On GitHub open the repository → **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**, pick `main` and `/ (root)`, and save.
3. After a minute your app is at `https://chimin14.github.io/planner/`.

## Install it as an app

- **iPhone (Safari):** open the link → Share button → **Add to Home Screen**. Open it from the
  Home Screen icon (notifications only work this way on iPhone).
- **Xiaomi / Android (Chrome):** open the link → menu ⋮ → **Install app** (or *Add to Home screen*).
- **MacBook:** in Chrome or Edge click the install icon in the address bar. In Safari
  (macOS Sonoma or newer) use **File → Add to Dock**.

Then open **Settings → Allow notifications** and tap **Send a test**.

## Prayer times

Times are calculated on the device with the standard astronomical formulas (the same ones
used by the PrayTimes library), so they work offline. Tap **Use my location** in Settings,
or type the latitude and longitude. The default is Cairo with the **Egyptian General
Authority** method. You can switch to Muslim World League, ISNA, Umm al-Qura or Karachi, and
choose the Standard or Hanafi Asr. Times can differ from your local mosque by a minute or two.

## Reminders: what works and what does not (honest version)

Reminders for prayers, water and snacks are checked **every 30 seconds while the app is
running**, and shown as a system notification.

| Situation | Do reminders arrive? |
| --- | --- |
| App open on screen (any device) | ✅ Yes |
| MacBook, app open in a window or browser tab in the background | ✅ Yes |
| Android, app just switched to the background | ⚠️ Sometimes, until the phone pauses it (Xiaomi's battery saver pauses apps quickly) |
| iPhone, app in the background | ❌ No, iOS pauses web apps right away |
| App fully closed (iPhone or Android) | ❌ No |

**Why?** A web app cannot schedule a notification for later on the phone itself. Browsers
only allow notifications while the page is running, or when a message comes from a
**push server**. If you missed a reminder in the last 10 minutes, it shows when you open
the app again.

**What would make reminders work when the app is closed:** a small push server (for
example a free serverless function on Cloudflare Workers, Vercel or Firebase) that stores
your reminder times and sends **Web Push** messages at the right moment. Web Push works on
Android, on Mac, and on iPhone with iOS 16.4 or newer when the app is added to the Home
Screen. This is a good next step, and the app is ready for it: the service worker already
opens the app when a notification is tapped.

## Coming next

- 🍽️ Meals and calories and 🩸 cycle tracking (Health), 📚 skills and courses (Habits),
  💞 intimacy (with a PIN lock for private sections)
- ✨ Connect the assistant to a real AI model
- 🔔 Push server for reminders when the app is closed
