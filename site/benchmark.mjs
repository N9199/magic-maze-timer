import { createVisual, supportsCSSClock } from "./visual.mjs";
import { displaySeconds } from "./timer-display.mjs";
const arena = document.getElementById("arena"), out = document.getElementById("out");
const status = document.getElementById("state"), sample = document.getElementById("sample");
const run = document.getElementById("run"), check = document.getElementById("check");
const makeCard = () => {
  const card = document.createElement("div");
  card.className = "timer-bench";
  card.dataset.phase = "running";
  card.innerHTML = '<div class="glass-area"><div class="glass-frame"><div class="cap"></div><div class="glass"><div class="chamber upper"><div class="sand"></div></div><div class="neck"></div><div class="chamber lower"><div class="sand"></div></div><div class="falling"></div></div><div class="cap"></div></div></div><div><div class="digits"></div><p class="preview"></p></div>';
  return card;
};
const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
const quantile = (xs, q) => xs.length ? xs.slice().sort((a,b)=>a-b)[Math.min(xs.length-1,Math.floor(xs.length*q))] : 0;
function create(mode, count) {
  arena.replaceChildren();
  arena.dataset.count = String(count);
  arena.style.setProperty("--cols", count === 1 ? 1 : 4);
  const cards = Array.from({length:count}, makeCard);
  cards.forEach(card => arena.append(card));
  const visuals = cards.map(card => createVisual(card, mode));
  return {cards, visuals};
}

// CSS math/counter checks are done on the running clock's resolved values,
// including the half-second boundaries and complementary sums.
check.onclick = async () => {
  if (!supportsCSSClock()) { sample.textContent = "CSS counters unsupported."; return; }
  const {cards,visuals} = create("css",1);
  const card = cards[0], visual = visuals[0], values = [180000,179999,179500,140499,140500,90000,89500,12345,1000,500,1,0];
  const lines = [];
  for (const ms of values) {
    card.dataset.phase = ms === 0 ? "expired" : ms === 180000 ? "ready" : "running";
    visual.sync(ms,false); visual.digits(ms,true);
    // Query the resolved counter-reset values rather than generated content.
    const digits = getComputedStyle(card.querySelector(".digits"),"::before").counterReset;
    const preview = getComputedStyle(card.querySelector(".preview"),"::after").counterReset;
    const parse = text => { const m=/m\s+(\d+)\s+s\s+(\d+)/.exec(text);return m ? Number(m[1])*60+Number(m[2]) : NaN; };
    const a=parse(digits), b=parse(preview);
    lines.push(`${ms}ms: ${digits} + ${preview} ${a===displaySeconds(ms)&&a+b===180?"PASS":"FAIL"}`);
  }
  sample.textContent = lines.join("\n");
  card.dataset.phase = "ready"; visual.sync(180000,false); visual.digits(180000,false);
};

async function trial(mode, count, probe, duration=2350) {
  const {cards,visuals} = create(mode,count);
  await frame(); await frame();
  let calls = 0, work = 0, timer = 0, running = true;
  const start = performance.now(), initial = 120000;
  for (const v of visuals) { v.sync(initial,true); v.digits(initial,true); }
  const renderDigits = () => {
    if (!running) return;
    const t = performance.now(), left = Math.max(0,initial-(t-start));
    for (const v of visuals) v.digits(left,true);
    calls++; work += performance.now()-t;
    timer = setTimeout(renderDigits, Math.max(1,1000-((performance.now()-start)%1000)));
  };
  if (mode === "hybrid") timer=setTimeout(renderDigits,1000);
  let prior = await frame(), frames=[], costs=[];
  while (prior-start < duration) {
    const t = await frame();
    frames.push(t-prior);prior=t;
    if(probe) {
      const t0=performance.now();
      // Identical readback on both renderers; this intentionally forces style
      // resolution. A stress metric, not end-to-end device CPU utilization.
      for(const card of cards) {
        getComputedStyle(card.querySelector(".upper .sand")).transform;
        getComputedStyle(card.querySelector(".lower .sand")).transform;
        getComputedStyle(card.querySelector(".digits"),"::before").counterReset;
        getComputedStyle(card.querySelector(".preview"),"::after").counterReset;
      }
      costs.push(performance.now()-t0);
    }
  }
  running=false;clearTimeout(timer);
  for(const v of visuals)v.stop();
  return {mode,count,probe,frames:frames.length,p95:quantile(frames,.95),median:quantile(frames,.5),missed:frames.filter(x=>x>25).length,probeMean:costs.length?costs.reduce((a,b)=>a+b,0)/costs.length:0,probeP95:quantile(costs,.95),calls,work};
}
run.onclick = async () => {
  run.disabled=check.disabled=true;
  if(!supportsCSSClock()) {status.textContent="CSS clock unsupported.";return;}
  const results=[];
  try {
    for (const [count,probe] of [[1,false],[16,false],[16,true]]) {
      for (const mode of ["css","hybrid","hybrid","css"]) {
        status.textContent=`Running ${mode} / ${count} timer(s) ${probe?"+ style readback":""} (${results.length+1}/12)…`;
        const r=await trial(mode,count,probe);
        results.push(r);
        out.textContent=results.map(r=>JSON.stringify(r)).join("\n");
      }
    }
    status.textContent="Finished. Results (each trial ~2.35 s):";
    const groups=[];
    for (const [count,probe] of [[1,false],[16,false],[16,true]]) {
      for (const mode of ["css","hybrid"]) {
        const g=results.filter(r=>r.mode===mode&&r.count===count&&r.probe===probe);
        const avg=k=>+(g.reduce((a,r)=>a+r[k],0)/g.length).toFixed(3);
        groups.push({mode,count,probe,medianFrameMs:avg("median"),p95FrameMs:avg("p95"),missedFrames:avg("missed"),meanProbeMs:avg("probeMean"),probeP95Ms:avg("probeP95"),jsCallbacks:avg("calls"),jsWorkMs:avg("work")});
      }
    }
    out.textContent=JSON.stringify({groups,results},null,2);
  }catch(e){status.textContent="Benchmark failed: "+e.message;} finally {run.disabled=check.disabled=false;}
};
