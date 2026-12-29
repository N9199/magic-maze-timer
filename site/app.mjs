import { DURATION, initial, remaining, advance, reduce, displaySeconds, formatSeconds, formatFlip, restore } from "./timer.mjs";
import { createAlarm } from "./alarm.mjs";

const $ = id => document.getElementById(id);
const app = $("app"), time = $("time"), status = $("status"), preview = $("preview"), hint = $("hint");
const action = $("action"), hourglass = $("hourglass"), pause = $("pause"), reset = $("reset"), sound = $("sound"), testSound = $("test-sound");
const upper = $("upper"), lower = $("lower"), meter = $("meter-fill");
const storageKey = "magic-maze-timer-v1";
let state = initial(), soundEnabled = true;
let wakeLock, wakePending = false, soundFeedbackTimer, alarmBlocked = false;
const audio = createAlarm($("alarm-audio"), feedback => {
  alarmBlocked = feedback === "blocked";
  testSound.textContent = feedback === "playing" ? "Playing" : "Retry";
  clearTimeout(soundFeedbackTimer);
  soundFeedbackTimer = setTimeout(() => { testSound.textContent = "Test"; }, 1800);
  update();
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
async function keepAwake() {
  if (!inGame() || document.visibilityState !== "visible") {
    const old = wakeLock; wakeLock = null;
    if (old) await old.release().catch(() => {});
    return;
  }
  if (!navigator.wakeLock || wakePending || wakeLock) return;
  wakePending = true;
  try {
    const lock = await navigator.wakeLock.request("screen");
    if (!inGame() || document.visibilityState !== "visible") { await lock.release(); return; }
    wakeLock = lock;
    lock.addEventListener("release", () => { if (wakeLock === lock) wakeLock = null; });
  } catch {} finally { wakePending = false; }
}
function setText(el, text) { if (el.textContent !== text) el.textContent = text; }
function setAttr(el, key, value) { if (el.getAttribute(key) !== value) el.setAttribute(key, value); }
function update(now = Date.now()) {
  const next = advance(state, now);
  if (next !== state) {
    state = next;
    save();
    alarm();
    void keepAwake();
  }
  const left = remaining(state, now), fraction = left / DURATION;
  const phase = state.phase, seconds = displaySeconds(left);
  app.dataset.phase = phase;
  app.dataset.urgent = String(left <= 30_000 && phase !== "ready");
  setText(time, formatSeconds(seconds));
  setAttr(time, "aria-label", Math.floor(seconds / 60) + " minutes " + (seconds % 60) + " seconds remaining");
  setText(status, ({ready:"READY TO PLAY",running:left <= 30_000 ? "TIME IS RUNNING LOW" : "TIME REMAINING",paused:"PAUSED",flipped:"FLIPPED · PAUSED",expired:"TIME IS UP"})[phase]);
  setText(preview, inGame() ? "After next flip: " + formatFlip(left)
    : phase === "expired" ? "Start a new game when ready." : "Three-minute sand timer");
  // Cross-sectional area of an ideal triangular chamber.
  upper.style.height = (Math.sqrt(fraction) * 100) + "%";
  lower.style.height = ((1 - Math.sqrt(fraction)) * 100) + "%";
  meter.style.width = (fraction * 100) + "%";
  const label = ({ready:"Start game",running:"↻ Flip & pause",flipped:"Resume",paused:"Resume",expired:"New game"})[phase];
  setText(action, label);
  setAttr(hourglass, "aria-label", "Hourglass: " + label.replace("↻ ", ""));
  pause.disabled = phase !== "running";
  reset.disabled = phase === "ready" || phase === "expired";
  setText(hint, alarmBlocked && soundEnabled ? "Alarm playback was blocked. Tap Test to retry."
    : phase === "running" ? "Tap the hourglass to flip and pause."
    : phase === "flipped" ? "Tap the hourglass again to resume."
    : phase === "paused" ? "Tap the hourglass to resume."
    : phase === "expired" ? "No more time remains." : "Tap the hourglass or Start game to begin.");
  setText(sound, soundEnabled ? "Sound on" : "Sound off");
  setAttr(sound, "aria-pressed", String(soundEnabled));
  setAttr(sound, "aria-label", sound.textContent);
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
  update();
}
function tapHourglass() {
  dispatch(({ready:"start",running:"flip",paused:"resume",flipped:"resume",expired:"reset"})[state.phase]);
}
hourglass.addEventListener("click", tapHourglass);
action.addEventListener("click", tapHourglass);
pause.addEventListener("click", () => dispatch("pause"));
reset.addEventListener("click", () => {
  if (window.confirm("End this game and reset the timer?")) dispatch("reset");
});
sound.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  alarmBlocked = false;
  if (soundEnabled) audio.prepare(); else audio.stop();
  save(); update();
});
testSound.addEventListener("click", () => { void audio.play({test:true}); });
document.addEventListener("visibilitychange", () => { update(); void keepAwake(); });
window.addEventListener("pageshow", () => { update(); void keepAwake(); });
window.addEventListener("pagehide", save);
update();
void keepAwake();
setInterval(update, 50);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
