export function createCSSVisual(root) {
  const time = root.querySelector(".digits"), preview = root.querySelector(".preview");
  let animation;
  root.dataset.visual = "css";
  function stop() {
    animation?.cancel();
    animation = null;
  }
  function sync(left, running) {
    stop();
    root.style.setProperty("--maze-ms", String(left));
    if (running && left > 0) {
      animation = root.animate([{"--maze-ms": String(left)}, {"--maze-ms": "0"}],
        {duration: left, fill: "forwards", easing: "linear"});
    }
  }
  function digits(active, fallback = "") {
    root.dataset.active = String(active);
    if (time.textContent) time.textContent = "";
    const next = active ? "Flip → " : fallback;
    if (preview.textContent !== next) preview.textContent = next;
  }
  return {sync, digits, stop};
}
