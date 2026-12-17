/*
  manages light/dark mode.

  three modes:

    auto     the page follows the real day: light while the sun is up, dark
             once it has set. the home page's hero also puts the sun and the
             moon where they really are (see sky() below).
    light    always light
    dark     always dark

  every visit starts in auto. a choice of light or dark is kept in session
  storage, so it holds from page to page, and through a reload, for as long
  as the tab stays open — and is gone the next time the site is opened.

  the switch in the header steps through them. from auto it goes to whichever
  of light/dark the page is not showing, so every press but the last changes
  what the visitor sees; the last press returns to auto.

  for trying it out, the clock can be set from the address bar:

    ?sky=18:30              start at that time today
    ?sky=2026-06-21T05:00   start at that date and time
    ?sky=demo               run a whole day every 90 seconds
*/

{
  const KEY = "dark-mode";
  const root = document.documentElement;
  const RAD = Math.PI / 180;
  const DAY = 86400000;

  // ----------------------------------------------------------------- clock

  const clock = (() => {
    const started = Date.now();
    let base = started;
    let rate = 1;
    let param = null;
    try {
      param = new URLSearchParams(window.location.search).get("sky");
    } catch (error) {
      // no address to read: keep real time
    }
    if (param === "demo") rate = DAY / 90000;
    else if (param) {
      const time = param.match(/^(\d{1,2}):(\d{2})$/);
      const set = time
        ? new Date(new Date().setHours(+time[1], +time[2], 0, 0))
        : new Date(param);
      if (!Number.isNaN(set.getTime())) base = set.getTime();
    }
    const now = () => new Date(base + (Date.now() - started) * rate);
    now.fast = rate > 1;
    return now;
  })();

  // ------------------------------------------------------------------- sky

  // where the sun and moon are for someone in Taipei, where the lab is, whose
  // clock reads what the visitor's does. good to a quarter of an hour for
  // the sun and to within the hour for the moon, which is all a picture
  // needs: the equation of time, and the tilt of the moon's orbit, are left
  // out.
  const LATITUDE = 25.04 * RAD;
  const TILT = 23.44 * RAD;
  const MONTH = 29.530588853 * DAY; // new moon to new moon
  const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);

  // height above the horizon, and how far along its path across the sky —
  // 0 as it rises, 1 as it sets, beyond those while it is down — of a body
  // at the given declination and hour angle
  const place = (declination, hourAngle) => {
    const altitude = Math.asin(
      Math.sin(LATITUDE) * Math.sin(declination) +
        Math.cos(LATITUDE) * Math.cos(declination) * Math.cos(hourAngle)
    );
    const half = Math.acos(-Math.tan(LATITUDE) * Math.tan(declination));
    return { altitude, path: (hourAngle + half) / (2 * half) };
  };

  // an angle brought into -π..π
  const wrap = (angle) => angle - 2 * Math.PI * Math.round(angle / (2 * Math.PI));

  const sky = (date = clock()) => {
    const year = (date - new Date(date.getFullYear(), 0, 1)) / DAY / 365.25;
    const hours = date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;

    // the sun: its place along the ecliptic, counted from the March equinox
    const season = 2 * Math.PI * (year - 79 / 365.25);
    const noon = wrap((hours - 12) * 15 * RAD);
    const sun = place(Math.asin(Math.sin(TILT) * Math.sin(season)), noon);

    // the moon runs ahead of the sun along the ecliptic by its age
    const age = ((((date - NEW_MOON) / MONTH) % 1) + 1) % 1;
    const ahead = age * 2 * Math.PI;
    const moon = place(
      Math.asin(Math.sin(TILT) * Math.sin(season + ahead)),
      wrap(noon - ahead)
    );
    moon.lit = (1 - Math.cos(ahead)) / 2; // share of the face in sunlight
    moon.age = age; // 0 new, 0.5 full

    // up from the moment the top of the disc clears the horizon
    return { sun, moon, day: sun.altitude > -0.83 * RAD };
  };

  window.skyNow = sky;
  window.skyNow.fast = clock.fast;

  // ------------------------------------------------------------------ mode

  let mode = "auto";
  try {
    const saved = window.sessionStorage.getItem(KEY);
    if (saved === "light" || saved === "dark") mode = saved;
    // the choice used to be kept for good, in local storage: clear that away
    window.localStorage.removeItem(KEY);
  } catch (error) {
    // storage shut off: stay on auto
  }

  const LABELS = {
    auto: "Auto: follows the real day and night",
    light: "Light",
    dark: "Dark",
  };

  const apply = () => {
    const dark = mode === "auto" ? !sky().day : mode === "dark";
    // only written when it changes, so nothing watching it is woken for nothing
    if (root.dataset.dark !== String(dark)) root.dataset.dark = String(dark);
    if (root.dataset.mode !== mode) root.dataset.mode = mode;
    const toggle = document.querySelector(".dark-toggle");
    if (!toggle) return;
    const label = `${LABELS[mode]} (press to change)`;
    toggle.setAttribute("aria-label", label);
    toggle.dataset.tooltip = LABELS[mode];
    toggle._tippy?.setContent(LABELS[mode]);
  };

  // immediately, before the page renders
  apply();

  // as soon as the switch exists, and once its tooltip has been made
  window.addEventListener("DOMContentLoaded", apply);
  window.addEventListener("load", apply);

  // sunrise and sunset arrive while the page is open
  window.setInterval(() => mode === "auto" && apply(), clock.fast ? 250 : 20000);
  document.addEventListener("visibilitychange", () => document.hidden || apply());

  // when the visitor presses the switch
  window.onDarkToggleChange = () => {
    const shown = root.dataset.dark === "true" ? "dark" : "light";
    const other = shown === "dark" ? "light" : "dark";
    const real = sky().day ? "light" : "dark";
    // by hand, the mode that matches the real day is the last stop before auto
    mode = mode === "auto" ? other : mode === real ? "auto" : other;
    try {
      if (mode === "auto") window.sessionStorage.removeItem(KEY);
      else window.sessionStorage.setItem(KEY, mode);
    } catch (error) {
      // the choice lasts for this page only
    }
    apply();
  };
}
