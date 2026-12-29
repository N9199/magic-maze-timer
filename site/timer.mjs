// Reversible virtual sand timer. All values are milliseconds; rounding is UI-only.
export const DURATION = 180_000;
const clamp = (n) => Math.max(0, Math.min(DURATION, n));
export const initial = () => ({ phase: "ready", remaining: DURATION, deadline: null, flips: 0 });
export function remaining(state, now) {
  return clamp(state.phase === "running" ? state.deadline - now : state.remaining);
}
export function advance(state, now) {
  if (state.phase === "running" && remaining(state, now) === 0)
    return { ...state, phase: "expired", remaining: 0, deadline: null };
  return state;
}
export function reduce(state, action, now) {
  state = advance(state, now);
  const left = remaining(state, now);
  switch (action) {
    case "start":
      return state.phase === "ready" ? { ...state, phase: "running", deadline: now + left } : state;
    case "flip": {
      if (state.phase !== "running") return state;
      const next = DURATION - left;
      if (next === 0) return { ...state, phase: "expired", remaining: 0, deadline: null, flips: state.flips + 1 };
      return { ...state, phase: "flipped", remaining: next, deadline: null, flips: state.flips + 1 };
    }
    case "pause":
      return state.phase === "running" ? { ...state, phase: "paused", remaining: left, deadline: null } : state;
    case "resume":
      return (state.phase === "paused" || state.phase === "flipped") ? { ...state, phase: "running", deadline: now + left } : state;
    case "reset":
      return initial();
    default:
      return state;
  }
}
// Complementary rounding: both halves always add to 180 seconds, and
// neither nonempty chamber displays zero. Ties round away from the midpoint.
export function displaySeconds(ms) {
  ms = clamp(ms);
  if (ms === 0 || ms === DURATION) return ms / 1000;
  const rounded = ms % 1000 === 500 && ms < DURATION / 2
    ? Math.floor(ms / 1000) : Math.round(ms / 1000);
  return Math.max(1, Math.min(DURATION / 1000 - 1, rounded));
}
export function formatSeconds(seconds) {
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
export function format(ms) {
  return formatSeconds(displaySeconds(ms));
}
export function formatFlip(ms) {
  return formatSeconds(DURATION / 1000 - displaySeconds(ms));
}
export function restore(value) {
  if (!value || !["ready", "running", "paused", "flipped", "expired"].includes(value.phase) ||
      !Number.isFinite(value.remaining) || value.remaining < 0 || value.remaining > DURATION ||
      !Number.isInteger(value.flips) || value.flips < 0 ||
      (value.phase === "running" ? !Number.isFinite(value.deadline) : value.deadline !== null))
    return initial();
  return value;
}

// Next integer-millisecond point at which the rounded display changes.
// The deadline is measured independently of the animation or callback rate.
export function nextDisplayDelay(left) {
  const shown = displaySeconds(left);
  if (shown <= 1) return left;
  if (shown === 180) return 1;
  const boundary = (shown - .5) * 1000;
  return Math.max(1, left - boundary + (boundary >= DURATION / 2 ? 1 : 0));
}
