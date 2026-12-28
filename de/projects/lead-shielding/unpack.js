// reads the files made by calc/start_results.mjs: tables.js (scattering rates, for the workers) and stored-*.js (finished results)
const unb64 = (s, T) => new T(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer), floats = s => Array.from(unb64(s, Float32Array));
function ddTables({ n, rates, gl }) {
  for (const k in rates) { const a = unb64(rates[k], Float32Array); RATES[k] = Array.from({ length: a.length / n }, (_, i) => Float64Array.from(a.subarray(i * n, (i + 1) * n))); }
  for (const k in gl) GLT[k] = unb64(gl[k], Float64Array);
}
function ddUnpack(list) {
  const own = ALGO; ALGO = "";  // they belong to the standard algorithm, also if the page calculates with another one
  for (const [job, r] of list) {
    const [length, at, val] = r.share, share = new Float64Array(length), a = unb64(at, Uint16Array), v = unb64(val, Float32Array), f = r.field;
    for (let i = 0, p = -1; i < a.length; i++) share[p += a[i]] = v[i];
    ddStore(...job.map(q => q ?? undefined), { N: r.N, edges: floats(r.edges), D: floats(r.D), mat: r.mat, share, wide: floats(r.wide),
      ...(f && { field: { N: f.N, edges: floats(f.edges), zc: floats(f.zc), mat: f.mat, prof: floats(f.prof), kerma: floats(f.kerma) } }) });
  }
  ALGO = own;
}
