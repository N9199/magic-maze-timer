import { DURATION, initial, remaining, advance, reduce, format, restore } from "./timer.mjs";

const $ = id => document.getElementById(id);
const app = $("app"), time = $("time"), status = $("status"), preview = $("preview"), hint = $("hint");
const action = $("action"), pause = $("pause"), reset = $("reset"), sound = $("sound");
const upper = $("upper"), lower = $("lower"), meter = $("meter-fill");
const storageKey = "magic-maze-timer-v1";
let state = initial(), soundEnabled = true;
let audio, wakeLock, wakePending = false;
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

function prepareAudio() {
  if (!soundEnabled) return;
  try {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume().catch(() => {});
  } catch {}
}
function alarm() {
  if (!soundEnabled) return;
  try {
    if (audio?.state === "running") {
      for (let i = 0; i < 3; i++) {
        const at = audio.currentTime + i * .25;
        const osc = audio.createOscillator(), level = audio.createGain();
        osc.type = "sine"; osc.frequency.value = 660;
        level.gain.setValueAtTime(.001, at);
        level.gain.exponentialRampToValueAtTime(.22, at + .015);
        level.gain.exponentialRampToValueAtTime(.001, at + .18);
        osc.connect(level).connect(audio.destination);
        osc.start(at); osc.stop(at + .19);
      }
    }
  } catch {}
  try { navigator.vibrate?.([160, 80, 160, 80, 200]); } catch {}
}
async function keepAwake() {
  if (state.phase !== "running" || document.visibilityState !== "visible") {
    const old = wakeLock; wakeLock = null;
    if (old) await old.release().catch(() => {});
    return;
  }
  if (!navigator.wakeLock || wakePending || wakeLock) return;
  wakePending = true;
  try {
    const lock = await navigator.wakeLock.request("screen");
    if (state.phase !== "running" || document.visibilityState !== "visible") { await lock.release(); return; }
    wakeLock = lock;
    lock.addEventListener("release", () => { if (wakeLock === lock) wakeLock = null; });
  } catch {} finally { wakePending = false; }
}
function update(now = Date.now()) {
  const next = advance(state, now);
  if (next !== state) {
    state = next;
    save();
    alarm();
    void keepAwake();
  }
  const left = remaining(state, now), fraction = left / DURATION;
  app.dataset.phase = state.phase;
  app.dataset.urgent = String(left <= 30_000 && state.phase !== "ready");
  time.textContent = format(left);
  const seconds = Math.ceil(left / 1000);
  time.setAttribute("aria-label", Math.floor(seconds / 60) + " minutes " + (seconds % 60) + " seconds remaining");
  const phase = state.phase;
  const statusText = ({ready:"READY TO PLAY",running:left <= 30_000 ? "TIME IS RUNNING LOW" : "TIME REMAINING",paused:"PAUSED",expired:"TIME IS UP"})[phase];
  if (status.textContent !== statusText) status.textContent = statusText;
  preview.textContent = phase === "running" || phase === "paused"
    ? "After flip: " + format(DURATION - left)
    : phase === "expired" ? "Start a new game when ready." : "Three-minute sand timer";
  // Cross-sectional area of a triangular chamber, rather than linear height.
  upper.style.height = (Math.sqrt(fraction) * 100) + "%";
  lower.style.height = ((1 - Math.sqrt(fraction)) * 100) + "%";
  meter.style.width = (fraction * 100) + "%";
  action.textContent = phase === "ready" ? "Start game" : phase === "paused" ? "Resume" : phase === "expired" ? "New game" : "↻ Flip timer";
  pause.disabled = phase !== "running";
  reset.disabled = phase === "ready" || phase === "expired";
  hint.textContent = phase === "running"
    ? "Flip when you reach an unused timer space. It can shorten or extend the time."
    : phase === "paused" ? "The timer is frozen until you resume." : phase === "expired" ? "No more time remains." : "Flip the timer when you reach an unused timer space.";
  sound.textContent = soundEnabled ? "Sound on" : "Sound off";
  sound.setAttribute("aria-pressed", String(soundEnabled));
  sound.setAttribute("aria-label", sound.textContent);
}
function dispatch(kind) {
  prepareAudio();
  const previous = state;
  state = reduce(state, kind, Date.now());
  if (state !== previous) {
    save();
    if (state.phase === "expired" && previous.phase !== "expired") alarm();
    void keepAwake();
  }
  update();
}
action.addEventListener("click", () => {
  dispatch(({ready:"start",running:"flip",paused:"resume",expired:"reset"})[state.phase]);
});
pause.addEventListener("click", () => dispatch("pause"));
reset.addEventListener("click", () => {
  if (window.confirm("End this game and reset the timer?")) dispatch("reset");
});
sound.addEventListener("click", () => { soundEnabled = !soundEnabled; prepareAudio(); save(); update(); });
document.addEventListener("visibilitychange", () => { update(); void keepAwake(); });
window.addEventListener("pageshow", () => { update(); void keepAwake(); });
window.addEventListener("pagehide", save);
update();
void keepAwake();
setInterval(update, 50);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
