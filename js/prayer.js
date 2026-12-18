// prayer.js — calculates the 5 daily prayer times from latitude and longitude.
// It works fully offline. The math follows the well-known "PrayTimes" formulas
// (sun declination + equation of time), simplified to keep it easy to read.

// Calculation methods: the sun angle below the horizon for Fajr and Isha.
// If ishaMinutes is set, Isha is that many minutes after Maghrib instead.
const PRAYER_METHODS = {
  Egypt:   { name: 'Egyptian General Authority', fajr: 19.5, isha: 17.5 },
  MWL:     { name: 'Muslim World League',        fajr: 18,   isha: 17 },
  ISNA:    { name: 'North America (ISNA)',       fajr: 15,   isha: 15 },
  Makkah:  { name: 'Umm al-Qura, Makkah',        fajr: 18.5, ishaMinutes: 90 },
  Karachi: { name: 'Karachi University',         fajr: 18,   isha: 18 },
};

const PRAYER_NAMES = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const PRAYER_LABELS = { fajr: 'Fajr', sunrise: 'Sunrise', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' };

// Small degree-based math helpers
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const sinD = (d) => Math.sin(rad(d));
const cosD = (d) => Math.cos(rad(d));
const tanD = (d) => Math.tan(rad(d));
const fixAngle = (a) => a - 360 * Math.floor(a / 360);
const fixHour = (h) => h - 24 * Math.floor(h / 24);

// Sun declination and equation of time for a Julian date
function sunPosition(jd) {
  const D = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * D);
  const q = fixAngle(280.459 + 0.98564736 * D);
  const L = fixAngle(q + 1.915 * sinD(g) + 0.020 * sinD(2 * g));
  const e = 23.439 - 0.00000036 * D;
  const RA = fixHour(deg(Math.atan2(cosD(e) * sinD(L), cosD(L))) / 15);
  const declination = deg(Math.asin(sinD(e) * sinD(L)));
  const equationOfTime = q / 15 - RA;
  return { declination, equationOfTime };
}

function julianDate(year, month, day) {
  if (month <= 2) { year -= 1; month += 12; }
  const A = Math.floor(year / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (year + 4716)) + Math.floor(30.6001 * (month + 1)) + day + B - 1524.5;
}

// Returns { fajr, sunrise, dhuhr, asr, maghrib, isha } as JavaScript Date objects
// date: a Date for the day, lat/lon: numbers, method: key of PRAYER_METHODS,
// asrFactor: 1 = standard (Shafi, Maliki, Hanbali), 2 = Hanafi
function getPrayerTimes(date, lat, lon, method = 'Egypt', asrFactor = 1) {
  const m = PRAYER_METHODS[method] || PRAYER_METHODS.Egypt;
  const y = date.getFullYear(), mo = date.getMonth() + 1, d = date.getDate();
  // Time zone of the device for that day (handles summer time)
  const timezone = -new Date(y, mo - 1, d, 12).getTimezoneOffset() / 60;
  const jd = julianDate(y, mo, d) - lon / (15 * 24);
  const { declination, equationOfTime } = sunPosition(jd + 0.5);

  const noon = fixHour(12 - equationOfTime);
  // Hours between noon and the moment the sun reaches a given angle
  const hoursFromNoon = (angle) => {
    const x = (-sinD(angle) - sinD(declination) * sinD(lat)) / (cosD(declination) * cosD(lat));
    return deg(Math.acos(Math.max(-1, Math.min(1, x)))) / 15;
  };
  const asrAngle = -deg(Math.atan(1 / (asrFactor + tanD(Math.abs(lat - declination)))));

  const shift = timezone - lon / 15; // local solar time -> clock time
  const hours = {
    fajr: noon - hoursFromNoon(m.fajr),
    sunrise: noon - hoursFromNoon(0.833),
    dhuhr: noon + 1 / 60, // one minute after the sun passes the meridian
    asr: noon + hoursFromNoon(asrAngle),
    maghrib: noon + hoursFromNoon(0.833),
  };
  hours.isha = m.ishaMinutes ? hours.maghrib + m.ishaMinutes / 60 : noon + hoursFromNoon(m.isha);

  const result = {};
  for (const key in hours) {
    const minutes = Math.round((hours[key] + shift) * 60);
    result[key] = new Date(y, mo - 1, d, 0, minutes);
  }
  return result;
}
