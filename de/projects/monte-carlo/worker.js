// One worker of the simulation: follows histories without a pause and reports the sums of all voxels a few times per second.
importScripts("mc-data.js", "engine.js");
let job = null;
onmessage = e => {
  const c = e.data;
  if (!c) { job = null; return; }
  const rnd = Random(c.seed, c.stream), tally = Tally(c.tally), t = Transport(c.geo, c.opt, rnd, tally.score), beam = Beam(c.E, c.w, c.ssd, rnd), id = c.id;
  job = id;
  const report = () => { tally.flush(); postMessage({ id, stream: c.stream, n: tally.n, sum: tally.sum.slice(), sq: tally.sq.slice() }); };
  let last = 0, wait = 150;
  const part = () => {
    if (job !== id) return;
    const t0 = performance.now();
    while (tally.n < c.n && performance.now() - t0 < 50) for (let i = 0; i < 20 && tally.n < c.n; i++) { beam(t); tally.n++; }
    if (tally.n >= c.n) return report();
    if (performance.now() - last > wait) { report(); last = performance.now(); wait = Math.min(wait * 1.15, 600); }
    setTimeout(part, 0);
  };
  part();
};
