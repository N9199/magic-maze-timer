import { DURATION, displaySeconds, formatSeconds, formatFlip } from "./timer.mjs";

// The same physically meaningful fill curve for both implementations.
// For a triangular chamber, sand height is proportional to sqrt(volume).
// Sample uniformly in height (not time) for small error near the last grain.
export const drainEasing = "linear(" + Array.from({length: 65}, (_, i) => {
  const p = i / 64;
  return p.toFixed(6) + " " + ((1 - (1 - p) ** 2) * 100).toFixed(6) + "%";
}).join(",") + ")";

export function supportsCSSClock() {
  return typeof CSS !== "undefined" && "registerProperty" in CSS &&
    CSS.supports("transform", "scaleY(sqrt(.5))") &&
    CSS.supports("counter-reset", "x round(down, 1.5, 1)") &&
    CSS.supports("counter-reset", "x mod(61, 60)");
}

export function createVisual(root, mode) {
  const upper = root.querySelector(".upper .sand"), lower = root.querySelector(".lower .sand");
  const time = root.querySelector(".digits"), preview = root.querySelector(".preview");
  let animations = [];
  root.dataset.visual = mode;

  function stop() {
    for (const animation of animations) animation.cancel();
    animations = [];
  }

  function sync(left, running) {
    stop();
    if (mode === "css") {
      root.style.setProperty("--maze-ms", String(left));
      if (running && left > 0) {
        animations.push(root.animate([
          {"--maze-ms": String(left)},
          {"--maze-ms": "0"}
        ], {duration: left, fill: "forwards", easing: "linear"}));
      }
    } else {
      const top = Math.sqrt(left / DURATION);
      upper.style.transform = "scaleY(" + top + ")";
      lower.style.transform = "scaleY(" + (1 - top) + ")";
      if (running && left > 0) {
        const timing = {
          duration: left, fill: "forwards",
          easing: CSS.supports("animation-timing-function", drainEasing) ? drainEasing : "linear"
        };
        animations.push(
          upper.animate([{transform: upper.style.transform}, {transform: "scaleY(0)"}], timing),
          lower.animate([{transform: lower.style.transform}, {transform: "scaleY(1)"}], timing)
        );
      }
    }
  }

  function digits(left, active, fallback = "") {
    if (mode === "css") {
      root.dataset.active = String(active);
      if (time.textContent) time.textContent = "";
      const next = active ? "Flip → " : fallback;
      if (preview.textContent !== next) preview.textContent = next;
    } else {
      const number = formatSeconds(displaySeconds(left));
      const info = active ? "Flip → " + formatFlip(left) : fallback;
      if (time.textContent !== number) time.textContent = number;
      if (preview.textContent !== info) preview.textContent = info;
    }
  }
  return {sync, digits, stop, mode};
}
