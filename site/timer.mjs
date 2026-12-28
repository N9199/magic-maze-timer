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
      return { ...state, remaining: next, deadline: now + next, flips: state.flips + 1 };
    }
    case "pause":
      return state.phase === "running" ? { ...state, phase: "paused", remaining: left, deadline: null } : state;
    case "resume":
      return state.phase === "paused" ? { ...state, phase: "running", deadline: now + left } : state;
    case "reset":
      return initial();
    default:
      return state;
  }
}
export function format(ms) {
  const seconds = Math.ceil(clamp(ms) / 1000);
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
export function restore(value) {
  if (!value || !["ready", "running", "paused", "expired"].includes(value.phase) ||
      !Number.isFinite(value.remaining) || value.remaining < 0 || value.remaining > DURATION ||
      !Number.isInteger(value.flips) || value.flips < 0 ||
      (value.phase === "running" ? !Number.isFinite(value.deadline) : value.deadline !== null))
    return initial();
  return value;
}
