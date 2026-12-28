// background worker: computes one depth dose at a time (see depthSteps in electrons.js; sc: of the photons that are not
// primary), in pieces, and rests in between so that it uses only its share of the time. Messages: { job } drops what is
// running and starts the new one, { share } sets the share (1: no rests). ms: computing time without the rests.
// The name of the worker holds the parameters of a changed algorithm (tune.js), STANDARD in electrons.js
var TUNED = name ? JSON.parse(name) : null;
importScripts("materials.js");
var MAT = MATERIALS;
importScripts("beams.js", "electrons.js", "photons.js", "unpack.js");
if (PAR.lowest === STANDARD.lowest && PAR.cut === STANDARD.cut) importScripts("tables.js");  // they hold for these two values only
let it = null, id = 0, share = 1, timer = null, ms = 0;
const PIECE = 30;  // ms
function run() {
  timer = null;
  if (!it) return;
  const t = performance.now();
  let r;
  do r = it.next(); while (!r.done && performance.now() - t < PIECE);
  ms += performance.now() - t;
  if (r.done) { it = null; postMessage({ id, dd: r.value, ms }); return; }
  timer = setTimeout(run, (performance.now() - t) * (1 / share - 1));
}
onmessage = ({ data }) => {
  if (data.job) { it = depthSteps(...data.job); id = data.id; ms = 0; }
  if (data.share) share = data.share;
  clearTimeout(timer);
  timer = setTimeout(run, 0);  // a higher share takes effect at once
};
