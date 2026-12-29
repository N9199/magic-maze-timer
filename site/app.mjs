import { DURATION, initial, remaining, advance, reduce, displaySeconds, formatSeconds, formatFlip, restore } from "./timer.mjs?v=5";
import { createAlarm } from "./alarm.mjs?v=5";

const $ = id => document.getElementById(id);
const app = $("app"), time = $("time"), status = $("status"), preview = $("preview"), resumeHint = $("resume-hint");
const themeColor = document.querySelector('meta[name="theme-color"]');
const hourglass = $("hourglass"), pause = $("pause"), reset = $("reset"), sound = $("sound"), testSound = $("test-sound");
const settings = $("settings"), dialog = $("settings-dialog"), closeSettings = $("close-settings"), soundFeedback = $("sound-feedback");
const upper = $("upper"), lower = $("lower");
const storageKey = "magic-maze-timer-v1";
let state = initial(), soundEnabled = true;
let wakeLock, wakePending = false, soundFeedbackTimer, alarmBlocked = false;
const audio = createAlarm($("alarm-audio"), feedback => {
  alarmBlocked = feedback === "blocked";
  testSound.textContent = feedback === "playing" ? "Playing…" : "Retry";
  soundFeedback.hidden = feedback !== "blocked";
  soundFeedback.textContent = feedback === "blocked" ? "Playback blocked. Try again with your media volume turned up." : "";
  clearTimeout(soundFeedbackTimer);
  soundFeedbackTimer = setTimeout(() => { testSound.textContent = "Test alarm"; }, 1800);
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
  const isPaused = phase === "paused" || phase === "flipped";
  app.dataset.phase = phase;
  document.documentElement.dataset.paused = String(isPaused);
  setAttr(themeColor, "content", isPaused ? "#19384e" : "#151c24");
  app.dataset.urgent = String(left <= 30_000 && phase !== "ready");
  setText(time, formatSeconds(seconds));
  setAttr(time, "aria-label", Math.floor(seconds / 60) + " minutes " + (seconds % 60) + " seconds remaining");
  setText(status, ({ready:"Tap anywhere to start",running:"Tap anywhere to flip & pause",paused:"PAUSED",flipped:"PAUSED",expired:"Time’s up · tap to reset"})[phase]);
  resumeHint.hidden = !isPaused;
  preview.hidden = !inGame() && !(phase === "expired" && alarmBlocked && soundEnabled);
  setText(preview, inGame() ? "Flip → " + formatFlip(left)
    : alarmBlocked && soundEnabled ? "Alarm blocked · test in settings" : "");
  // Cross-sectional area of an ideal triangular chamber.
  upper.style.height = (Math.sqrt(fraction) * 100) + "%";
  lower.style.height = ((1 - Math.sqrt(fraction)) * 100) + "%";
  const label = ({ready:"Start game",running:"Flip & pause",flipped:"Resume",paused:"Resume",expired:"New game"})[phase];
  setAttr(hourglass, "aria-label", "Timer: " + label);
  pause.disabled = !inGame();
  setText(pause, phase === "running" ? "Pause" : "Resume");
  reset.disabled = phase === "ready" || phase === "expired";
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
  save(); update();
});
testSound.addEventListener("click", () => { void audio.play({test:true}); });
document.addEventListener("visibilitychange", () => { update(); void keepAwake(); });
window.addEventListener("pageshow", () => { update(); void keepAwake(); });
window.addEventListener("pagehide", save);
update();
void keepAwake();
setInterval(update, 50);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js?v=5").catch(() => {});
