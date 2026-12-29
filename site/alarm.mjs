// Use a real media element for iOS, with Web Audio as a fallback.
export function createAlarm(media, report) {
  let context, primed = false, priming = false, generation = 0;
  let fallbackNodes = [];
  function configureSession() {
    try {
      // On compatible iPhones, treat the requested alarm as playback rather
      // than ambient sound, which can be muted by the Ring/Silent switch.
      if (navigator.audioSession) navigator.audioSession.type = "playback";
    } catch {}
  }
  function unlockContext() {
    try {
      if (!context) context = new (window.AudioContext || window.webkitAudioContext)();
      if (context.state !== "running") context.resume().catch(() => {});
    } catch {}
  }
  function prepare() {
    configureSession();
    unlockContext();
    if (primed || priming) return;
    priming = true;
    const token = generation;
    // The file begins with silence; start it directly in the gesture and
    // stop at playback start to unlock this specific media element.
    try {
      media.currentTime = 0;
      Promise.resolve(media.play()).then(() => {
        primed = true;
        if (token === generation) {
          media.pause();
          media.currentTime = 0;
        }
      }).catch(() => {}).finally(() => { priming = false; });
    } catch { priming = false; }
  }
  function stop() {
    generation++;
    try { media.pause(); media.currentTime = 0; } catch {}
    for (const node of fallbackNodes) try { node.stop(); } catch {}
    fallbackNodes = [];
  }
  function fallback() {
    try {
      if (context?.state !== "running") return false;
      for (let i = 0; i < 3; i++) {
        const at = context.currentTime + i * .28;
        const osc = context.createOscillator(), level = context.createGain();
        osc.type = "sine"; osc.frequency.value = 880;
        level.gain.setValueAtTime(.001, at);
        level.gain.exponentialRampToValueAtTime(.4, at + .015);
        level.gain.exponentialRampToValueAtTime(.001, at + .22);
        osc.connect(level).connect(context.destination);
        osc.start(at); osc.stop(at + .23);
        fallbackNodes.push(osc);
      }
      return true;
    } catch { return false; }
  }
  async function play({test = false} = {}) {
    stop();
    configureSession();
    if (test) unlockContext();
    const token = generation;
    let timer;
    try {
      await Promise.race([
        Promise.resolve(media.play()),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("Audio playback timed out")), 1000); })
      ]);
      if (token === generation) {
        primed = true;
        report("playing");
      }
    } catch {
      if (token !== generation) return;
      try { media.pause(); } catch {}
      report(fallback() ? "playing" : "blocked");
    } finally { clearTimeout(timer); }
  }
  return {prepare, play, stop};
}
