import { initial, remaining, advance, reduce, displaySeconds, restore, nextDisplayDelay } from "./timer.mjs";
import { createAlarm } from "./alarm.mjs";

import { createVisual, supportsCSSClock } from "./visual.mjs";

const $ = id => document.getElementById(id);
const app = $("app"), time = $("time"), status = $("status"), preview = $("preview"), resumeHint = $("resume-hint");
const themeColor = document.querySelector('meta[name="theme-color"]');
const hourglass = $("hourglass"), pause = $("pause"), reset = $("reset"), sound = $("sound"), testSound = $("test-sound");
const settings = $("settings"), dialog = $("settings-dialog"), closeSettings = $("close-settings"), soundFeedback = $("sound-feedback");
const display = document.querySelector(".display");
const requested = new URLSearchParams(location.search).get("renderer");
const preferred = requested === "css" || requested === "hybrid" ? requested : document.documentElement.dataset.renderer;
const visual = createVisual(display, preferred === "css" && supportsCSSClock() ? "css" : "hybrid");
if (visual.mode === "css") time.setAttribute("aria-label", "Time remaining");
const wakeStatus = $("wake-status");
const storageKey = "magic-maze-timer-v1";
let state = initial(), soundEnabled = true;
let wakeLock, wakePending = false, soundFeedbackTimer, alarmBlocked = false;
let wakeRetry, wakeDelay = 5000, expiryTimer, displayTimer;
const audio = createAlarm($("alarm-audio"), feedback => {
  alarmBlocked = feedback === "blocked";
  testSound.textContent = feedback === "playing" ? "Playing…" : "Retry";
  soundFeedback.hidden = feedback !== "blocked";
  soundFeedback.textContent = feedback === "blocked" ? "Playback blocked. Try again with your media volume turned up." : "";
  clearTimeout(soundFeedbackTimer);
  soundFeedbackTimer = setTimeout(() => { testSound.textContent = "Test alarm"; }, 1800);
  render();
});
try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (saved) {
    state = restore(saved.state);
    soundEnabled = saved.soundEnabled !== false;
  }
} catch {}
function save() {
  try { localStorage.setItem(storageKey, JSON.stringify({ state, soundEnabled })); } catch {}
}
function alarm() {
  if (!soundEnabled) return;
  void audio.play();
  try { navigator.vibrate?.([160, 80, 160, 80, 200]); } catch {}
}
function inGame() { return ["running", "paused", "flipped"].includes(state.phase); }
function wantsWakeLock() { return inGame() && document.visibilityState === "visible"; }
function retryWake() {
  if (!wantsWakeLock() || wakeRetry || !navigator.wakeLock) return;
  wakeRetry = setTimeout(() => { wakeRetry = null; void keepAwake(); }, wakeDelay);
  wakeDelay = Math.min(30000, wakeDelay * 2);
}
async function keepAwake() {
  if (!wantsWakeLock()) {
    clearTimeout(wakeRetry); wakeRetry = null; wakeDelay = 5000;
    const old = wakeLock; wakeLock = null;
    wakeStatus.textContent = "Screen lock: active during play when supported";
    if (old) await old.release().catch(() => {});
    return;
  }
  if (!navigator.wakeLock) { wakeStatus.textContent = "Screen lock unavailable on this browser"; return; }
  if (wakePending || wakeLock) return;
  clearTimeout(wakeRetry); wakeRetry = null;
  wakePending = true;
  try {
    const lock = await navigator.wakeLock.request("screen");
    if (!wantsWakeLock()) { await lock.release(); return; }
    wakeLock = lock; wakeDelay = 5000;
    wakeStatus.textContent = "Screen will stay awake";
    lock.addEventListener("release", () => {
      if (wakeLock === lock) {
        wakeLock = null;
        wakeStatus.textContent = "Screen lock released · retrying";
        retryWake();
      }
    });
  } catch {
    wakeStatus.textContent = "Screen lock unavailable · retrying";
    retryWake();
  } finally { wakePending = false; }
}
function setText(el, text) { if (el.textContent !== text) el.textContent = text; }
function setAttr(el, key, value) { if (el.getAttribute(key) !== value) el.setAttribute(key, value); }
function reconcile(now = Date.now()) {
  const next = advance(state, now);
  if (next !== state) {
    state = next; save(); alarm(); void keepAwake();
  }
}
function drawDigits(left) {
  if (visual.mode === "hybrid") {
    const seconds = displaySeconds(left);
    setAttr(time, "aria-label", Math.floor(seconds / 60) + " minutes " + (seconds % 60) + " seconds remaining");
  }
  visual.digits(left, inGame(), alarmBlocked && soundEnabled ? "Alarm blocked · test in settings" : "");
}
function render(now = Date.now()) {
  const left = remaining(state, now), phase = state.phase;
  const isPaused = phase === "paused" || phase === "flipped";
  app.dataset.phase = display.dataset.phase = phase;
  document.documentElement.dataset.paused = String(isPaused);
  setAttr(themeColor, "content", isPaused ? "#19384e" : "#151c24");
  app.dataset.urgent = String(left <= 30_000 && phase !== "ready");
  setText(status, ({ready:"Tap anywhere to start",running:"Tap anywhere to flip & pause",paused:"PAUSED",flipped:"PAUSED",expired:"Time’s up · tap to reset"})[phase]);
  resumeHint.hidden = !isPaused;
  preview.hidden = !inGame() && !(phase === "expired" && alarmBlocked && soundEnabled);
  drawDigits(left);
  const label = ({ready:"Start game",running:"Flip & pause",flipped:"Resume",paused:"Resume",expired:"New game"})[phase];
  setAttr(hourglass, "aria-label", "Timer: " + label);
  pause.disabled = !inGame();
  setText(pause, phase === "running" ? "Pause" : "Resume");
  reset.disabled = phase === "ready" || phase === "expired";
  setText(sound, soundEnabled ? "Sound on" : "Sound off");
  setAttr(sound, "aria-pressed", String(soundEnabled));
  setAttr(sound, "aria-label", sound.textContent);
}
// Only state changes/resynchronization restart the native sand animation.
// Hybrid schedules digit changes; CSS needs only the urgency and expiry events.
function scheduleDisplay() {
  clearTimeout(displayTimer);
  if (state.phase !== "running" || document.hidden) return;
  const left = remaining(state, Date.now());
  if (!left) return;
  const urgency = left > 30000 ? left - 30000 : Infinity;
  const delay = Math.min(urgency, visual.mode === "hybrid" ? nextDisplayDelay(left) : Infinity);
  if (delay < left) displayTimer = setTimeout(() => {
    const now = Date.now();
    if (!remaining(state, now)) { synchronize(); return; }
    app.dataset.urgent = String(remaining(state, now) <= 30000);
    if (visual.mode === "hybrid") drawDigits(remaining(state, now));
    scheduleDisplay();
  }, delay);
}
function synchronize() {
  clearTimeout(expiryTimer); clearTimeout(displayTimer);
  const now = Date.now();
  reconcile(now);
  const left = remaining(state, now), running = state.phase === "running";
  render(now);
  visual.sync(left, running && !document.hidden);
  if (running) {
    expiryTimer = setTimeout(synchronize, left);
    scheduleDisplay();
  }
}
function dispatch(kind) {
  if (soundEnabled && kind !== "reset") audio.prepare();
  if (kind === "reset") { audio.stop(); alarmBlocked = false; }
  const previous = state;
  state = reduce(state, kind, Date.now());
  if (state !== previous) {
    save();
    if (state.phase === "expired" && previous.phase !== "expired") alarm();
    void keepAwake();
  }
  synchronize();
}
function tapHourglass() {
  if (state.phase === "running" && !remaining(state, Date.now())) { synchronize(); return; }
  dispatch(({ready:"start",running:"flip",paused:"resume",flipped:"resume",expired:"reset"})[state.phase]);
}
hourglass.addEventListener("click", tapHourglass);
settings.addEventListener("click", () => dialog.showModal());
closeSettings.addEventListener("click", () => dialog.close());
dialog.addEventListener("click", event => { if (event.target === dialog) {
  const rect = dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
}});
pause.addEventListener("click", () => {
  dispatch(state.phase === "running" ? "pause" : "resume");
  dialog.close();
});
reset.addEventListener("click", () => {
  if (window.confirm("End this game and reset the timer?")) { dispatch("reset"); dialog.close(); }
});
sound.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  alarmBlocked = false;
  soundFeedback.hidden = true;
  if (soundEnabled) audio.prepare(); else audio.stop();
  save(); render();
});
testSound.addEventListener("click", () => { void audio.play({test:true}); });
document.addEventListener("visibilitychange", () => { synchronize(); void keepAwake(); });
window.addEventListener("pageshow", () => { synchronize(); void keepAwake(); });
window.addEventListener("pagehide", save);
synchronize();
void keepAwake();
const worker = document.documentElement.dataset.worker;
if (worker && "serviceWorker" in navigator) navigator.serviceWorker.register(worker).catch(() => {});
