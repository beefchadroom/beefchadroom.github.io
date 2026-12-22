// background worker: computes one ultra-fine depth dose (see depthDose in electrons.js) and sends it back
importScripts("materials.js");
var MAT = MATERIALS;
importScripts("electrons.js");
onmessage = ({ data: { id, E, st, ssd, parallel } }) => {
  const r = depthDose(E, st, ssd, parallel, "ultra");
  postMessage({ id, r: { ...r } }, [r.share.buffer, r.wide.buffer]);
};
