// background worker: computes one depth dose at a time (see depthSteps in electrons.js; sc: of the photons that are not
// primary), in pieces, and rests in between so that it uses only its share of the time. Messages: { job } drops what is
// running and starts the new one, { share } sets the share (1: no rests).
importScripts("materials.js");
var MAT = MATERIALS;
importScripts("beams.js", "electrons.js", "photons.js", "unpack.js", "tables.js");
let it = null, id = 0, share = 1, timer = null;
const PIECE = 30;  // ms
function run() {
  timer = null;
  if (!it) return;
  const t = performance.now();
  let r;
  do r = it.next(); while (!r.done && performance.now() - t < PIECE);
  if (r.done) { it = null; postMessage({ id, dd: r.value }); return; }
  timer = setTimeout(run, (performance.now() - t) * (1 / share - 1));
}
onmessage = ({ data }) => {
  if (data.job) { it = depthSteps(...data.job); id = data.id; }
  if (data.share) share = data.share;
  clearTimeout(timer);
  timer = setTimeout(run, 0);  // a higher share takes effect at once
};
