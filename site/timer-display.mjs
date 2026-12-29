import { DURATION, clamp } from "./timer.mjs";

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
// Next integer-millisecond point at which the rounded display changes.
// The deadline is measured independently of the animation or callback rate.
export function nextDisplayDelay(left) {
  const shown = displaySeconds(left);
  if (shown <= 1) return left;
  if (shown === 180) return 1;
  const boundary = (shown - .5) * 1000;
  return Math.max(1, left - boundary + (boundary >= DURATION / 2 ? 1 : 0));
}
