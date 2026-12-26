// background worker for the Physics pop-up: the cloud of electrons (explain-cloud.js) for { m, T0 }; for m = "lambda" the
// length in g/cm2 over which the direction is forgotten
importScripts("materials.js");
var MAT = MATERIALS;
importScripts("electrons.js", "explain-cloud.js");
function lengths() {
  const T = Array.from({ length: 61 }, (_, i) => 0.1 * 200 ** (i / 60)), of = m => T.map(t => MAT[m].rho / glAt(m, 1, t)[1]);
  return { T, water: of("water"), lead: of("lead") };
}
onmessage = ({ data }) => {
  const frames = data.m === "lambda" ? lengths() : data.paths ? electronPaths(data.m, data.T0) : cloudPictures(data.m, data.T0);
  postMessage({ ...data, frames }, frames.now ? [frames.now.buffer, frames.dep.buffer] : []);
};
