// background worker: marches a share of the start slabs for the ultra-fine depth dose (see depthDose in electrons.js)
importScripts("materials.js");
var MAT = MATERIALS;
importScripts("electrons.js");
onmessage = ({ data: { id, E, st, ssd, parallel, part } }) => {
  const lat = depthDose(E, st, ssd, parallel, "ultra", { part });
  postMessage({ id, lat }, lat.map(a => a.buffer));
};
