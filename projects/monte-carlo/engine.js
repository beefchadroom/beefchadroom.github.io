// Monte Carlo transport of photons, electrons and positrons in layers (z: depth, cm; energies in MeV).
// Photons: every interaction is simulated (Compton after Klein-Nishina, pair production, photoelectric effect).
// Electrons and positrons: mixed simulation. Collisions and bremsstrahlung above EC T and elastic collisions with a large
// deflection are single events; all smaller ones between two events are combined: their energy loss is continuous, their
// deflection is applied once, at a random point of the step (random hinge, Fernandez-Varea et al. 1993).
// Cross sections: mc-data.js, written by calc/mc_tables.mjs. Runs in the page, in worker.js and in Node (calc/).
const MEC = 0.51099895;

// random numbers: xoshiro128** (Blackman and Vigna 2021), period 2^128 - 1; jump() moves 2^64 numbers ahead, so that
// every worker has a sequence of its own
function Random(seed = 1, stream = 0) {
  let x = seed | 0; const mix = () => { x = (x + 0x9e3779b9) | 0; let z = x; z = Math.imul(z ^ (z >>> 16), 0x21f0aaad); z = Math.imul(z ^ (z >>> 15), 0x735a2d97); return z ^ (z >>> 15); };
  let a = mix(), b = mix(), c = mix(), d = mix();
  const next = () => {  // equally distributed in (0, 1)
    const m = Math.imul(b, 5), r = Math.imul((m << 7) | (m >>> 25), 9), t = b << 9;
    c ^= a; d ^= b; b ^= c; a ^= d; c ^= t; d = (d << 11) | (d >>> 21);
    return ((r >>> 0) + 0.5) * 2.3283064365386963e-10;
  };
  next.jump = () => {
    let p = 0, q = 0, r = 0, s = 0;
    for (const J of [0x8764000b, 0xf542d2d3, 0x6fa035c3, 0x77f2db5b]) for (let i = 0; i < 32; i++) { if (J & (1 << i)) { p ^= a; q ^= b; r ^= c; s ^= d; } next(); }
    a = p; b = q; c = r; d = s;
  };
  for (let i = 0; i < stream; i++) next.jump();
  return next;
}

// tables of all materials as typed arrays: value and difference to the next grid point side by side
const TAB = (() => {
  const { N, E0, E1 } = MCD, h = Math.log(E1 / E0) / N, pack = a => { const t = new Float64Array(2 * N + 2); for (let i = 0; i <= N; i++) { t[2 * i] = a[i]; t[2 * i + 1] = i < N ? a[i + 1] - a[i] : 0; } return t; }, o = {};
  for (const [m, d] of Object.entries(MCD.mat)) {
    const src = d.same ? MCD.mat[d.same] : d, f = d.same ? d.rho / src.rho : 1, scale = (a, k) => pack(a.map(v => v * k));
    const part = q => Object.fromEntries(Object.entries(q).map(([k, a]) => [k, scale(a, k === "A" || k === "U" ? 1 : f)])), flat = a => Float64Array.from(a.flatMap(r => r ?? new Array(MCD.NQ + 1).fill(0)));
    o[m] = { name: m, rho: d.rho, B: d.B, C: pack(d.C), P: pack(d.P), F: pack(d.F), e: part(src.e), p: part(src.p), br: flat(src.br), pp: flat(src.pp) };
  }
  o.vacuum = { name: "vacuum", rho: 0 };
  return { mat: o, h, L0: Math.log(E0), hq: Math.log(E1 / E0) / MCD.NE };
})();

// geo: { layers: [[material, thickness], ...], half: half width of the phantom }
// opt: { pcut, ecut: photons and electrons below are absorbed where they are; electrons: false = kerma; trace: function }
// score(z, x, y, e): energy e deposited at this point
function Transport(geo, opt, rnd, score) {
  const mats = geo.layers.map(l => TAB.mat[l[0]]), top = [0]; for (const l of geo.layers) top.push(top.at(-1) + l[1]);
  const NL = mats.length, HALF = geo.half ?? 15, { pcut = 0.05, ecut = 0.2, electrons = true, step = 0.1 } = opt, { L0, h, hq } = TAB, NQ = MCD.NQ, NE = MCD.NE, EC = MCD.EC, N = MCD.N;
  const S = new Float64Array(9 * 4000); let ns = 0;  // stack of particles still to be followed: kind, E, x, y, z, u, v, w, layer
  let u = 0, v = 0, w = 1, trace = opt.trace || null, IX = 0, FX = 0;
  const count = { photon: 0, compton: 0, pair: 0, photo: 0, steps: 0, electrons: 0 };
  const push = (k, E, x, y, z, a, b, c, l) => { if (ns > 3990) return score(z, x, y, E); const q = 9 * ns++; S[q] = k; S[q + 1] = E; S[q + 2] = x; S[q + 3] = y; S[q + 4] = z; S[q + 5] = a; S[q + 6] = b; S[q + 7] = c; S[q + 8] = l; };
  const at = E => { let q = (Math.log(E) - L0) / h; if (q < 0) q = 0; else if (q > N - 1e-6) q = N - 1e-6; IX = 2 * (q | 0); FX = q - (q | 0); };
  const get = t => t[IX] + FX * t[IX + 1];
  const quant = (t, E) => {  // a value from the table of quantiles, for a random energy level next to E
    let q = (Math.log(E) - L0) / hq; if (q < 0) q = 0; else if (q > NE - 1e-6) q = NE - 1e-6;
    let i = q | 0; if (rnd() < q - i) i++; if (t[i * (NQ + 1) + NQ] === 0) i++;
    const r = rnd() * NQ, j = r | 0, k = i * (NQ + 1) + j; return t[k] + (r - j) * (t[k + 1] - t[k]);
  };
  // new direction from (a, b, c), turned by the angle with the cosine ct around a random azimuth; back = true: around the
  // opposite azimuth of the last turn (the partner in Compton scattering and in collisions)
  let cp = 1, sp = 0;
  const turn = (a, b, c, ct, back) => {
    if (back) { cp = -cp; sp = -sp; }
    else { let p, q, r; do { p = 2 * rnd() - 1; q = rnd(); r = p * p + q * q; } while (r > 1); cp = (p * p - q * q) / r; sp = 2 * p * q / r; }  // cosine and sine of an angle distributed evenly
    const s2 = 1 - ct * ct, st = s2 > 0 ? Math.sqrt(s2) : 0, r2 = a * a + b * b;
    if (r2 < 1e-18) { u = st * cp; v = st * sp; w = c > 0 ? ct : -ct; return; }
    const r = Math.sqrt(r2), k = st / r;
    u = a * ct + k * (a * c * cp - b * sp); v = b * ct + k * (b * c * cp + a * sp); w = c * ct - r * st * cp;
    const n = (3 - (u * u + v * v + w * w)) / 2; u *= n; v *= n; w *= n;  // keeps the length 1 against rounding
  };
  const PI2 = 2 * Math.PI, layerAt = z => { let i = 0; while (i < NL - 1 && z >= top[i + 1]) i++; return i; };
  const dipole = T => { const g = T / MEC + 1, b = Math.sqrt(1 - 1 / (g * g)), r = 2 * rnd() - 1; return (r + b) / (r * b + 1); };  // dN/dcos ~ (1 - beta cos)^-2

  function photon(E, x, y, z, l) {
    for (;;) {
      if (E < pcut) { if (z > 0) { score(z, x, y, E); if (trace) trace("absorbed", 0, E, x, y, z); } return; }
      at(E);
      let s = -Math.log(rnd()), M = mats[l], c = 0, p = 0, f = 0, x0 = x, y0 = y, z0 = z;
      for (;;) {  // free path in mean free paths, through the layers
        if (M.rho) { c = get(M.C); p = get(M.P); f = get(M.F); } else c = p = f = 0;
        const mu = c + p + f, edge = w > 0 ? (top[l + 1] - z) / w : w < 0 ? (top[l] - z) / w : Infinity, d = mu > 0 ? s / mu : Infinity;
        if (d < edge) { x += d * u; y += d * v; z += d * w; break; }
        if (!(edge < 1e9)) { l = -1; break; }
        x += edge * u; y += edge * v; s -= edge * mu; l += w > 0 ? 1 : -1; z = w > 0 ? top[l] : top[l + 1];
        if (l < 0 || l >= NL) { l = -1; break; }
        M = mats[l];
      }
      if (l < 0 || Math.abs(x) > HALF || Math.abs(y) > HALF) { if (trace) trace("photon", E, 0, x0, y0, z0, x, y, z); if (trace) trace("escape", 0, E, x, y, z); return; }
      if (trace) trace("photon", E, 0, x0, y0, z0, x, y, z);
      count.photon++;
      const q = rnd() * (c + p + f), a = u, b = v, g = w;
      if (q < c) {  // Compton: E'/E = e between 1/(1 + 2k) and 1
        count.compton++;
        const k = E / MEC, e0 = 1 / (1 + 2 * k), l0 = -Math.log(e0), l1 = l0 + (1 - e0 * e0) / 2; let e, t, s2;
        do {
          e = rnd() * l1 < l0 ? Math.exp(-l0 * rnd()) : Math.sqrt(e0 * e0 + (1 - e0 * e0) * rnd());
          t = (1 - e) / (k * e); s2 = t * (2 - t);
        } while (rnd() > 1 - e * s2 / (1 + e * e));
        const E2 = e * E, T = E - E2, ct = 1 - t;
        if (trace) trace("compton", E, T, x, y, z, Math.acos(Math.max(-1, Math.min(1, ct))));
        const pe = Math.sqrt(T * (T + 2 * MEC));
        turn(a, b, g, pe > 1e-9 ? Math.min(1, Math.max(-1, (E - E2 * ct) / pe)) : 0); born(-1, T, x, y, z, l);
        turn(a, b, g, ct, true); E = E2;
      } else if (q < c + p) {  // pair production
        count.pair++;
        const T = E - 2 * MEC, r = quant(M.pp, E), Tp = r * T;
        if (trace) trace("pair", E, Tp, x, y, z);
        turn(a, b, g, dipole(Tp)); born(1, Tp, x, y, z, l);
        turn(a, b, g, dipole(T - Tp)); born(-1, T - Tp, x, y, z, l);
        return;
      } else {  // photoelectric effect: direction after Sauter
        count.photo++;
        const T = E > M.B ? E - M.B : E, ga = T / MEC + 1, be = Math.sqrt(1 - 1 / (ga * ga)), A = 1 / be - 1, m = be * ga * (ga - 1) * (ga - 2) / 2; let n, r;
        do { r = rnd(); n = 2 * A / ((A + 2) ** 2 - 4 * r) * (2 * r + (A + 2) * Math.sqrt(r)); } while (rnd() * 2 * (1 / A + m) > (2 - n) * (1 / (A + n) + m));
        if (trace) trace("photo", E, T, x, y, z);
        if (E > T) score(z, x, y, E - T);
        turn(a, b, g, 1 - n); born(-1, T, x, y, z, l);
        return;
      }
    }
  }
  // a released electron (-1) or positron (+1) in the direction (u, v, w)
  function born(s, T, x, y, z, l) {
    if (electrons && T > ecut) return push(s, T, x, y, z, u, v, w, l);
    score(z, x, y, T); if (s > 0) annihilate(x, y, z, l);
  }
  function annihilate(x, y, z, l) {  // at rest: two photons of 511 keV back to back
    const c = 2 * rnd() - 1, p = PI2 * rnd(), q = Math.sqrt(1 - c * c), a = q * Math.cos(p), b = q * Math.sin(p);
    if (trace) trace("annihilation", 0, 0, x, y, z);
    push(0, MEC, x, y, z, a, b, c, l); push(0, MEC, x, y, z, -a, -b, -c, l);
  }

  function electron(s, T, x, y, z, l) {
    count.electrons++;
    for (;;) {
      let M = mats[l], Q = s < 0 ? M.e : M.p;
      if (!M.rho) {  // vacuum: straight on
        const e = w > 0 ? (top[l + 1] - z) / w : (top[l] - z) / w, x0 = x, y0 = y, z0 = z;
        if (!(e < 1e6)) return;
        x += e * u; y += e * v; l += w > 0 ? 1 : -1; if (trace) trace(s < 0 ? "electron" : "positron", T, 0, x0, y0, z0, x, y, z + e * w);
        if (l < 0 || l >= NL) return; z = w > 0 ? top[l] : top[l + 1]; continue;
      }
      at(T);
      const L = get(Q.L), R = get(Q.R), m = get(Q.M), b = get(Q.B), H = get(Q.H), sum = m + b + H, d = -Math.log(rnd()) / sum, most = step * T / (L + R), full = d > most, s0 = full ? most : d;
      // soft deflection of the whole step: an artificial distribution with the exact <mu> and <mu^2>
      const g1 = Math.exp(-s0 * get(Q.S1)), m1 = (1 - g1) / 2, m2 = m1 - (1 - Math.exp(-s0 * get(Q.S2))) / 6;
      const part = s0 * rnd(); let left = part, hinge = false, out = false;
      count.steps++;
      const loss = L + R, T0 = T;
      for (;;) {  // to the hinge, then on to the end of the step
        const e = w > 0 ? (top[l + 1] - z) / w : w < 0 ? (top[l] - z) / w : Infinity, go = Math.min(left, e), dE = Math.min(go * loss, T), r = rnd() * go, x0 = x, y0 = y, z0 = z;
        score(z + r * w, x + r * u, y + r * v, dE); T -= dE;  // soft bremsstrahlung (photons below EC T) is absorbed here as well
        x += go * u; y += go * v; z += go * w;
        if (trace) trace(s < 0 ? "electron" : "positron", T, dE, x0, y0, z0, x, y, z);
        if (go === e) { l += w > 0 ? 1 : -1; if (l >= 0 && l < NL) z = w > 0 ? top[l] : top[l + 1]; else l = -1; out = true; break; }  // new layer: the step ends here
        if (hinge) break;
        hinge = true; left = s0 - part;
        const q = (2 * m1 - 3 * m2) / (1 - 2 * m1), k = 1 + q - 2 * m1, mu = rnd() < k ? q * rnd() : q + (1 - q) * rnd();
        turn(u, v, w, 1 - 2 * mu);
      }
      if (l < 0 || Math.abs(x) > HALF || Math.abs(y) > HALF) { if (trace) trace("out", s, T, x, y, z); return; }
      if (T < ecut) { score(z, x, y, T); if (s > 0) annihilate(x, y, z, l); return; }
      if (out || full) continue;
      const q = rnd() * sum, a = u, c = v, f = w;
      if (q < H) {  // elastic collision with a large deflection: mu above U from K / (mu + A)^2
        const A = get(Q.A), U = get(Q.U), i0 = 1 / (U + A), i1 = 1 / (1 + A);
        turn(a, c, f, 1 - 2 * Math.min(1 / (i0 - rnd() * (i0 - i1)) - A, 1));
      } else if (q < H + m) {  // collision with an atomic electron: energy transfer W = e T
        const t = T / MEC, g = t + 1, b2 = 1 - 1 / (g * g); let e;
        if (s < 0) { const X = t * t / (g * g), Y = (2 * t + 1) / (g * g); do e = 1 / (1 / EC - rnd() * (1 / EC - 2)); while (rnd() * 2.25 > 1 + (e / (1 - e)) ** 2 + X * e * e - Y * e / (1 - e)); }  // Moller
        else { const y = 1 / (t + 2), Z = 1 - 2 * y, B1 = 2 - y * y, B2 = Z * (3 + y * y), B4 = Z ** 3, B3 = Z * Z + B4; do e = 1 / (1 / EC - rnd() * (1 / EC - 1)); while (rnd() > 1 - b2 * e * (B1 - e * (B2 - e * (B3 - e * B4)))); }  // Bhabha
        const W = e * T, T2 = T - W, f2 = T + 2 * MEC;
        if (W > ecut) { turn(a, c, f, Math.sqrt(W * f2 / (T * (W + 2 * MEC)))); if (trace) trace("delta", T, W, x, y, z); push(-1, W, x, y, z, u, v, w, l); } else score(z, x, y, W);
        T = T2;
        if (T < ecut) { score(z, x, y, T); if (s > 0) annihilate(x, y, z, l); return; }
        turn(a, c, f, Math.min(Math.sqrt(T2 * f2 / ((T2 + W) * (T2 + 2 * MEC))), 1), W > ecut);
      } else {  // bremsstrahlung photon
        const k = Math.min(quant(M.br, T), 1) * T;
        if (trace) trace("brems", T, k, x, y, z);
        if (k > pcut) { turn(a, c, f, dipole(T)); push(0, k, x, y, z, u, v, w, l); u = a; v = c; w = f; } else score(z, x, y, k);
        T -= k;
        if (T < ecut) { score(z, x, y, T); if (s > 0) annihilate(x, y, z, l); return; }
      }
    }
  }
  function run() { while (ns) { const q = 9 * --ns, k = S[q]; u = S[q + 5]; v = S[q + 6]; w = S[q + 7]; if (k) electron(k, S[q + 1], S[q + 2], S[q + 3], S[q + 4], S[q + 8]); else photon(S[q + 1], S[q + 2], S[q + 3], S[q + 4], S[q + 8]); } }
  return {
    count, layerAt,
    // one history: a primary particle (kind 0 photon, -1 electron, 1 positron) and everything it releases
    history(kind, E, x, y, z, a, b, c) { push(kind, E, x, y, z, a, b, c, layerAt(z)); run(); },
    set trace(f) { trace = f; },
  };
}

// photon beam from a point source at the distance ssd in front of the surface: square field w x w (cm) at the surface
function Beam(E, w, ssd, rnd) {
  const list = typeof E === "number" ? [[E, 1]] : MCD.beam[E].w, cum = []; let s = 0; for (const [, p] of list) cum.push(s += p);
  return T => {
    let e = list[0][0]; if (list.length > 1) { const r = rnd() * s; let i = 0; while (cum[i] < r) i++; e = list[i][0]; }
    const x = (rnd() - 0.5) * w, y = (rnd() - 0.5) * w, r = 1 / Math.sqrt(x * x + y * y + ssd * ssd);
    T.history(0, e, x, y, 0, x * r, y * r, ssd * r);
  };
}

// scores the dose in voxels and its uncertainty, history by history (Walters et al. 2002)
//   axis: dose on the central axis (|x|, |y| < a) by depth, map: dose in the plane y = 0 (|y| < a) by depth and x
//   layers: thicknesses; every layer is divided into voxels of about dz, so that voxels always end at the interfaces
function Tally({ depth, layers = [depth], dz, half, dx, a = 1 }) {
  const num = layers.map(d => Math.max(1, Math.round(d / dz))), nz = num.reduce((s, n) => s + n, 0), edges = new Float64Array(nz + 1), nx = Math.round(2 * half / dx), size = nz * (nx + 1), sum = new Float64Array(size), sq = new Float64Array(size), now = new Float64Array(size), last = new Float64Array(size).fill(-1);
  const top = [0], first = [0], per = layers.map((d, i) => num[i] / d); layers.forEach((d, i) => { for (let k = 0; k <= num[i]; k++) edges[first[i] + k] = top[i] + d * k / num[i]; top.push(top[i] + d); first.push(first[i] + num[i]); });
  const t = { nz, nx, edges, sum, sq, n: 0, total: 0 }, L = layers.length;  // cells 0 .. nz - 1: axis, then the map row by row (one row per depth)
  const add = (i, e) => { if (last[i] === t.n) now[i] += e; else { sum[i] += now[i]; sq[i] += now[i] * now[i]; now[i] = e; last[i] = t.n; } };
  t.score = (z, x, y, e) => {
    t.total += e;
    if (y > a || y < -a || z < 0 || z > top[L]) return;
    let l = 0; while (l < L - 1 && z >= top[l + 1]) l++;
    let k = first[l] + ((z - top[l]) * per[l] | 0); if (k >= first[l + 1]) k = first[l + 1] - 1;
    if (x < a && x > -a) add(k, e);
    const j = (x + half) / dx | 0; if (x >= -half && j < nx) add(nz + k * nx + j, e);
  };
  t.flush = () => { for (let i = 0; i < size; i++) { sum[i] += now[i]; sq[i] += now[i] * now[i]; now[i] = 0; last[i] = -1; } };
  return t;
}
