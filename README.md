# 🌸 Pastel Planner

A soft, pastel planner app for prayers, habits, weight, water and snacks.
It is a **PWA** (Progressive Web App): one website that you can install like an app on
**iPhone**, **Android (Xiaomi)** and **MacBook**. It is written in plain HTML, CSS and
JavaScript, with no frameworks and no build step.

## What is in version 1

| Tab | What it does |
| --- | --- |
| 🏠 **Today** | One card per tracker: the 5 prayers as tappable circles with the next prayer countdown, a water ring with **+1 glass**, today's habits with streaks, a small weight chart, and your next reminders. |
| 🕌 **Prayers** | Today's prayer times (with sunrise), calculated **offline from your location**. Tick each prayer, see your streak and a 4-week heatmap. |
| 🌱 **Habits** | Add your own habits with an emoji. One tap to complete, 🔥 streak counter, 4-week heatmap. |
| ⚖️ **Weight** | Save your weight by date, see a line chart, a goal line and your total change. |
| ✨ **Assistant** | A placeholder for the AI assistant, which will come in a later version. |
| ⚙️ **Settings** | Location and calculation method, prayer / water / snack reminders, water goal, backup export and import. |

All data is saved **only on your device** (in the browser's `localStorage`). Use
**Settings → Export backup** to download a `.json` file, and **Import backup** on another
device to move your data.

## Files

```
index.html      the pages and layout
css/style.css   the pastel design (one accent color per tracker)
js/prayer.js    prayer time calculation (no internet needed)
js/app.js       everything else: data, trackers, reminders, settings
sw.js           service worker: offline support + opening the app from a notification
manifest.json   app name, colors and icons for installing
icons/          app icons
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

- 🍽️ Meals and calories, 🩸 period tracker, 📚 skills and courses, 💞 intimacy
  (with a PIN lock for private sections)
- 🌙 Dark mode
- ✨ The AI assistant: weekly review, focus goals and "ask my planner"
- 🔔 Push server for reminders when the app is closed
