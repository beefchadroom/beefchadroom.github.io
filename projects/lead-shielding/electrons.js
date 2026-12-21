// Electron transport: released electrons and positrons slow down on straight paths (CSDA) and deposit
// their collision energy along the way. Stopping power from the Bethe formula with the density effect.
const ME = 0.51099895, RE = 2.8179403262e-13, NA = 6.02214076e23, ALPHA = 1 / 137.035999084;

// collision stopping power of electrons, MeV cm2/g (Bethe, ICRU 37 form, Sternheimer density effect)
function sCol(m, T) {
  const M = MAT[m], t = T / ME, g = t + 1, b2 = 1 - 1 / (g * g);
  const x = Math.log10(Math.sqrt(g * g - 1)), p = M.stern;
  const delta = x < p.x0 ? 0 : x < p.x1 ? 4.6052 * x - p.C + p.a * (p.x1 - x) ** p.m : 4.6052 * x - p.C;
  const F = 1 - b2 + (t * t / 8 - (2 * t + 1) * Math.LN2) / ((t + 1) ** 2);
  const L = Math.log((t * t * (t + 2)) / (2 * (M.I * 1e-6 / ME) ** 2)) + F - delta;
  return 2 * Math.PI * RE * RE * ME * NA * M.ZA / b2 * L;
}
// radiative stopping power from the ratio S_rad/S_col = Z T / 800 MeV (Attix)
const sRad = (m, T) => sCol(m, T) * T * MAT[m].Zrad / 800;
const sTot = (m, T) => sCol(m, T) + sRad(m, T);

// multiple scattering: first transport cross section of screened Rutherford scattering (Moliere screening),
// G1 = n sigma_1 per cm, sigma_1 = 2 pi Z(Z+1) re^2 (mc2 / p beta c)^2 [ln(1 + 1/eta) - 1/(1 + eta)]
const ZEL = { H: 1, O: 8, Pb: 82 }, AEL = { H: 1.008, O: 15.999, Pb: 207.2 };
// both transport cross sections: sigma_l = int (1 - P_l(cos)) dsigma; returns [G1, G2] per cm
// screened Rutherford: sigma_1 ~ L - 1/(1+eta), sigma_2 ~ 3[(1 + 2 eta) L - 2], L = ln(1 + 1/eta)
function gl(m, T) {
  const tau = T / ME, pbc = T * (T + 2 * ME) / (T + ME), b2 = 1 - 1 / (tau + 1) ** 2;
  let G1 = 0, G2 = 0;
  for (const [el, w] of Object.entries(MAT[m].comp)) {
    const Z = ZEL[el], az = ALPHA * Z;
    const eta = 0.25 * (ALPHA * Z ** (1 / 3) / 0.885) ** 2 / (tau * (tau + 2)) * (1.13 + 3.76 * az * az / b2);
    const pre = MAT[m].rho * w * NA / AEL[el] * 2 * Math.PI * Z * (Z + 1) * RE * RE * (ME / pbc) ** 2, L = Math.log(1 + 1 / eta);
    G1 += pre * (L - 1 / (1 + eta));
    G2 += pre * 3 * ((1 + 2 * eta) * L - 2);
  }
  return [G1, G2];
}
function g1(m, T) {
  const tau = T / ME, pbc = T * (T + 2 * ME) / (T + ME), b2 = 1 - 1 / (tau + 1) ** 2;
  let G = 0;
  for (const [el, w] of Object.entries(MAT[m].comp)) {
    const Z = ZEL[el], az = ALPHA * Z;
    const eta = 0.25 * (ALPHA * Z ** (1 / 3) / 0.885) ** 2 / (tau * (tau + 2)) * (1.13 + 3.76 * az * az / b2);
    const sig = 2 * Math.PI * Z * (Z + 1) * RE * RE * (ME / pbc) ** 2 * (Math.log(1 + 1 / eta) - 1 / (1 + eta));
    G += MAT[m].rho * w * NA / AEL[el] * sig;
  }
  return G;
}

// CSDA range R(T) = int dT / S_tot on a log grid (Simpson in ln T), and its inverse; g/cm2
const T_MIN = 0.01, T_MAX = 20, NG = 400;
const TG = Array.from({ length: NG + 1 }, (_, i) => T_MIN * (T_MAX / T_MIN) ** (i / NG));
const RANGE = {};
function rangeTable(m) {
  if (RANGE[m]) return RANGE[m];
  const h = Math.log(T_MAX / T_MIN) / NG, f = TG.map(T => T / sTot(m, T));
  const R = [T_MIN / sTot(m, T_MIN) / 1.7];  // below 10 keV: R ~ T^1.7
  for (let i = 1; i <= NG; i++) R.push(R[i - 1] + h / 2 * (f[i - 1] + f[i]));  // trapezoid in ln T, h small
  return (RANGE[m] = R);
}
// fast lookups on precomputed tables: range and collision fraction on the log-T grid, energy on a uniform range grid
const NR = 4000, LOGSTEP = Math.log(T_MAX / T_MIN) / NG;
const TAB = {};
function tables(m) {
  if (TAB[m]) return TAB[m];
  const R = rangeTable(m), frac = TG.map(T => sCol(m, T) / sTot(m, T));
  const Rmax = R[NG], inv = new Float64Array(NR + 1), fracR = new Float64Array(NR + 1), g1R = new Float64Array(NR + 1), g2R = new Float64Array(NR + 1);
  for (let k = 0, i = 0; k <= NR; k++) {
    const r = k / NR * Rmax;
    while (i < NG - 1 && R[i + 1] < r) i++;
    inv[k] = r <= R[0] ? T_MIN * r / R[0] : TG[i] + (r - R[i]) / (R[i + 1] - R[i]) * (TG[i + 1] - TG[i]);
    fracR[k] = r <= R[0] ? frac[0] : frac[i] + (r - R[i]) / (R[i + 1] - R[i]) * (frac[i + 1] - frac[i]);
    [g1R[k], g2R[k]] = gl(m, Math.max(inv[k], T_MIN));
  }
  return (TAB[m] = { R, frac, Rmax, inv, fracR, g1R, g2R, step: Rmax / NR });
}
function range(m, T) {
  const t = tables(m);
  if (T <= T_MIN) return t.R[0] * T / T_MIN;
  const x = Math.log(Math.min(T, T_MAX) / T_MIN) / LOGSTEP, i = Math.min(Math.floor(x), NG - 1), f = x - i;
  return t.R[i] + f * (t.R[i + 1] - t.R[i]);
}
function energyLeft(m, r) {
  if (r <= 0) return 0;
  const t = tables(m), x = Math.min(r / t.Rmax, 1) * NR, k = Math.min(Math.floor(x), NR - 1), f = x - k;
  return t.inv[k] + f * (t.inv[k + 1] - t.inv[k]);
}
function collisionFraction(m, T) {
  const t = tables(m);
  if (T <= T_MIN) return t.frac[0];
  const x = Math.log(Math.min(T, T_MAX) / T_MIN) / LOGSTEP, i = Math.min(Math.floor(x), NG - 1), f = x - i;
  return t.frac[i] + f * (t.frac[i + 1] - t.frac[i]);
}

// ---- spectra of the released particles (probability densities in T) ----
const ZOF = { H: 1, O: 8, Pb: 82 }, AOF = { H: 1.008, O: 15.999, Pb: 207.2 };
const comptonTmax = E => E * 2 * (E / ME) / (1 + 2 * E / ME);
const comptonCos = (E, T) => Math.min((1 + E / ME) / (E / ME) * Math.sqrt(T / (T + 2 * ME)), 1);
function kleinNishinaDT(E, T) {  // d sigma / dT per electron, up to a constant
  const k = E / ME, s = T / E;
  return 2 + s * s / (k * k * (1 - s) ** 2) + s / (1 - s) * (s - 2 / k);
}
function betheHeitler(E, eps, Z) {  // d sigma / d eps (Thomas-Fermi screening, Butcher-Messel), up to 4 alpha re^2
  const d = 136 * ME / (Z ** (1 / 3) * E * eps * (1 - eps));
  const p1 = d <= 1 ? 20.867 - 3.242 * d + 0.625 * d * d : 21.12 - 4.184 * Math.log(d + 0.952);
  const p2 = d <= 1 ? 20.209 - 1.930 * d - 0.086 * d * d : p1;
  const c = Math.log(Z) / 3;
  return Z * Z * Math.max((eps * eps + (1 - eps) ** 2) * (p1 / 4 - c) + 2 / 3 * eps * (1 - eps) * (p2 / 4 - c), 0);
}
// bins [T, weight, cos]: weights sum to 1 per interaction (pair: per particle, two particles per interaction)
const SPEC = {};
function spectrum(m, E, kind, n = 48) {
  const key = `${m}|${E}|${kind}|${n}`;
  if (SPEC[key]) return SPEC[key];
  let bins = [];
  if (kind === "compton") {
    const tm = comptonTmax(E);
    for (let i = 0; i < n; i++) { const T = (i + 0.5) / n * tm; bins.push([T, kleinNishinaDT(E, T), comptonCos(E, T)]); }
  } else if (kind === "pair") {
    const tm = E - 2 * ME;
    for (let i = 0; i < n; i++) {
      const T = (i + 0.5) / n * tm, eps = (T + ME) / E;
      let w = 0;
      for (const [el, f] of Object.entries(MAT[m].comp)) w += f / AOF[el] * betheHeitler(E, eps, ZOF[el]);
      bins.push([T, w, 1]);
    }
  } else bins = [[E - MAT[m].B, 1, 1]];
  const sum = bins.reduce((s, b) => s + b[1], 0);
  return (SPEC[key] = bins.map(([T, w, c]) => [T, w / sum, c]));
}

// ---- depth dose with electron transport, per incident fluence (MeV cm2/g), cached ----
// slabs of equal thickness; electrons from each slab march forward on straight paths until they stop.
const DD = {};
// variable slabs: thin at every face (surface, material boundaries) where electrons build up or leave a layer,
// growing linearly with the distance to the nearest face up to a maximum inside the layer
const GRID = { ultra: { min: 0.002, grow: 0.06, max: 0.03, bins: 72 }, fine: { min: 0.004, grow: 0.1, max: 0.05, bins: 48 }, coarse: { min: 0.02, grow: 0.25, max: 0.15, bins: 24 } };
function slabs(st, g) {
  const edges = [0];
  let top = 0;
  for (const [, t] of st) {
    if (t <= 0) continue;
    const half = [];  // grading from the face to the middle; mirrored for the back half
    for (let x = 0; x < t / 2;) { const d = Math.min(g.min + g.grow * x, g.max); half.push(d); x += d; }
    const sum = half.reduce((a, b) => a + b, 0), k = t / 2 / sum;  // stretch so both halves meet exactly
    let z = top;
    for (const d of half) edges.push((z += d * k));
    for (let i = half.length - 1; i >= 0; i--) edges.push((z += half[i] * k));
    top += t;
    edges[edges.length - 1] = top;
  }
  return edges;
}
// multiple scattering (always part of the transport): mean direction <cos> decays as exp(-int G1 ds); a depth step h costs the path ds = h / <cos>
// two-stream parameters per material: cs, mean cosine at which the population counts as randomised and is split;
// m, mean |cos| of each stream. Fitted to our electron Monte Carlo (calc/electron_mc.mjs) for 6 and 15 MeV.
var STREAMS = { water: { cs: 0.55, m: 0.6 }, lead: { cs: 0.1, m: 0.8 } };
const NC = 8;         // thickness classes of the start slabs, for the smoothing
// Depth step h costs the path s: <cos> = cos0 exp(-G1 s) and dz = <cos> ds give cos(z) = cos0 - G1 (z - z0),
// so s = -ln(1 - G1 h / cos0) / G1 until the floor is reached, then h / cmin. Returns [s, cos at the end].
function pathFor(c0, G, h, cmin) {
  if (G * h < 1e-9 * c0) return [h / c0, c0];
  const h1 = Math.max(c0 - cmin, 0) / G;
  if (h <= h1) return [-Math.log(1 - G * h / c0) / G, c0 - G * h];
  return [(c0 > cmin ? Math.log(c0 / cmin) / G : 0) + (h - h1) / cmin, cmin];
}
// fine: true, false (coarse) or "ultra". The marching can be split over workers: part [w, nw] marches only the
// start slabs i with i % nw == w and returns the raw deposits; lat hands the summed deposits back in.
function depthDose(E, st, ssd, parallel, fine = true, { part = null, lat: latIn = null } = {}) {
  const key = JSON.stringify([E, st, ssd, parallel, fine]);
  if (DD[key] && !part) return DD[key];
  if (Object.keys(DD).length > 300) for (const k in DD) delete DD[k];
  const g = fine === "ultra" ? GRID.ultra : fine ? GRID.fine : GRID.coarse, edges = slabs(st, g), N = edges.length - 1;
  const mat = [], z = [], dzA = [];
  let top = 0, k = 0;
  for (let i = 0; i < N; i++) {
    const zc = (edges[i] + edges[i + 1]) / 2;
    while (k < st.length - 1 && zc > top + st[k][1]) top += st[k++][1];
    mat.push(st[k][0]); z.push(zc); dzA.push(edges[i + 1] - edges[i]);
  }
  // primary fluence at slab centres (inverse square normalised at 100 cm)
  const phi = [];
  let path = 0;
  for (let i = 0; i < N; i++) {
    const mu = mat[i] ? MAT[mat[i]].rho * MAT[mat[i]].mu[E] : 0;
    phi.push(Math.exp(-(path + mu * dzA[i] / 2)) * (parallel ? 1 : (100 / (ssd + z[i])) ** 2));
    path += mu * dzA[i];
  }
  // deposits kept apart by the thickness class of the slab they started from (see smoothing below)
  const lat = latIn || Array.from({ length: NC }, () => new Float64Array(N * NS)), clsOf = w => Math.min(Math.max(Math.round(Math.log(w / g.min) / Math.log(g.max / g.min) * (NC - 1)), 0), NC - 1);
  // March one electron population from slab j0 (first depth step h0) in direction dir (+1 deeper, -1 back).
  // Within one material count down the residual range Rr (g/cm2); convert at boundaries. Lateral moments of the
  // population along the path (Lewis): U = <ux^2>, C = <x ux>, X = <x^2>. Before diffusion the mean cosine falls
  // with depth; once it reaches cs the population is taken as randomised and split into a forward and a backward
  // stream, each moving with mean |cos| m, and weights (1 +- cs/m)/2 that keep the net flow (cs, m: STREAMS).
  function march(L, j0, h0, dir, T, cos, U, C, X, n, diffused) {
    let cur = null, tb = null, Rr = 0;
    for (let j = j0, h = h0; j >= 0 && j < N && T > 0; j += dir, h = dzA[j] ?? 0) {
      const mj = mat[j];
      if (!mj) { const ds = h / cos; X += (2 * C + U * ds) * ds; C += U * ds; continue; }  // gap: straight drift
      if (mj !== cur) { cur = mj; tb = tables(mj); Rr = range(mj, T); }
      const cs = STREAMS[mj].cs;
      const idx = R => Math.floor(Math.min(Math.max(R, 0) / tb.step, NR));
      let ds, cosN = cos, k;
      if (diffused) { ds = h / cos; k = idx((Rr + Math.max(Rr - MAT[mj].rho * ds, 0)) / 2); }
      else {  // path for the depth step h with G1 at the start energy, then once more at the mid energy
        [ds, cosN] = pathFor(cos, tb.g1R[idx(Rr)], h, cs);
        k = idx((Rr + Math.max(Rr - MAT[mj].rho * ds, 0)) / 2);
        [ds, cosN] = pathFor(cos, tb.g1R[k], h, cs);
      }
      const Rout = Rr - MAT[mj].rho * ds;
      const Tout = Rout <= 0 ? 0 : Math.min(energyLeft(mj, Rout), T);
      k = idx((Rr + Math.max(Rout, 0)) / 2);
      const e = n * (T - Tout) * tb.fracR[k];
      const G1 = tb.g1R[k], a = Math.exp(-G1 * ds), Un = 1 / 3 + (U - 1 / 3) * Math.exp(-tb.g2R[k] * ds);
      const Cn = C * a + (U + Un) / 2 * (G1 * ds > 1e-6 ? (1 - a) / G1 : ds);
      const Xn = X + (C + Cn) * ds;
      const sg = Math.sqrt((X + Xn) / 2);
      if (sg < SMIN) L[j * NS] += e;
      else {  // share between the two neighbouring width bins, linear in ln sigma
        const x = Math.min(Math.log(sg / SMIN) / SSTEP + 1, NS - 1), b = Math.min(Math.floor(x), NS - 2), f = x - b;
        L[j * NS + b] += e * (1 - f); L[j * NS + b + 1] += e * f;
      }
      U = Un; C = Cn; X = Xn; T = Tout; Rr = Rout; cos = cosN;
      if (!diffused && cos <= cs && T > 0) {
        const m = STREAMS[mj].m, wf = (1 + cs / m) / 2;
        if (j + dir >= 0 && j + dir < N) march(L, j + dir, dzA[j + dir], dir, T, m, U, C, X, n * wf, true);
        march(L, j, dzA[j], -dir, T, m, U, C, X, n * (1 - wf), true);  // back through this slab first
        return;
      }
    }
  }
  for (let i = 0; i < N && !latIn; i++) {
    const m = mat[i];
    if (!m || (part && i % part[1] !== part[0])) continue;
    const M = MAT[m], base = phi[i] * M.rho * dzA[i];
    for (const [kind, mult] of [["compton", 1], ["pair", 2], ["photo", 1]]) {
      const muK = M[kind][E];
      if (!muK || (kind === "pair" && E <= 2 * ME)) continue;
            // dense materials: only electrons from their last fraction of a mm get out, so sample the spectrum finer
      const L = lat[clsOf(dzA[i])];
      for (const [T0, w, c] of spectrum(m, E, kind, g.bins * (M.rho > 2 ? 4 : 1))) {
        const n = base * muK * w * mult;
        march(L, i, dzA[i] / 2, 1, T0, c, (1 - c * c) / 2, 0, 0, n * 1, false);
      }
    }
  }
  if (part) return lat;
  // Each slab's electrons were started from its centre. Averaging the start over the whole slab is the same as
  // smoothing their deposit with a top-hat of the slab's thickness: done per thickness class, exactly on the cumulative
  // energy, separately in every run of one material and mirrored at its faces, so no energy crosses a material face or is lost.
  const layers = [];
  for (let a = 0; a < N;) { let b = a + 1; while (b < N && mat[b] === mat[a]) b++; layers.push([a, b]); a = b; }  // runs of one material
  const lt = new Float64Array(N * NS), dep = new Float64Array(N);
  const Ec = new Float64Array(N + 1), Gc = new Float64Array(N + 1);
  for (let c = 0; c < NC; c++) {
    const Lc = lat[c], w = g.min * (g.max / g.min) ** (c / (NC - 1));
    if (!Lc.some(v => v)) continue;
    for (const [a, b] of layers) {
      if (!mat[a]) continue;
      const z0 = edges[a], z1 = edges[b], pos = [];  // per slab: 4 points as [slab, offset, mirrored part]
      for (let j = a; j < b; j++) for (const x of [edges[j + 1] + w / 2, edges[j + 1] - w / 2, edges[j] + w / 2, edges[j] - w / 2]) {
        let y = x, u = 0;
        if (y < z0) y = 2 * z0 - y;                    // G is even about the front face
        if (y > z1) { u = y - z1; y = z1 - u; }        // G(z1 + u) = 2 E u + G(z1 - u)
        y = Math.min(Math.max(y, z0), z1);
        let lo = a, hi = b;
        while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (edges[mid] > y) hi = mid; else lo = mid; }
        pos.push(lo, y - edges[lo], u);
      }
      for (let k = 0; k < NS; k++) {
        let any = false;
        Ec[a] = 0; Gc[a] = 0;
        for (let j = a; j < b; j++) { const v = Lc[j * NS + k]; if (v) any = true; Ec[j + 1] = Ec[j] + v; Gc[j + 1] = Gc[j] + (Ec[j] + Ec[j + 1]) / 2 * dzA[j]; }
        if (!any) continue;
        const Et = Ec[b];
        const G = q => { const j = pos[q], t = pos[q + 1]; return Gc[j] + Ec[j] * t + (Ec[j + 1] - Ec[j]) / dzA[j] * t * t / 2 + 2 * Et * pos[q + 2]; };
        for (let j = a, q = 0; j < b; j++, q += 12) {
          const v = (G(q) - G(q + 3) - G(q + 6) + G(q + 9)) / w;
          lt[j * NS + k] += v; dep[j] += v;
        }
      }
    }
  }
  const D = Array.from(dep, (e, i) => (mat[i] ? e / (MAT[mat[i]].rho * dzA[i]) : NaN));
  // per slab: share of the deposit in each lateral-width bin, and the widest bin used
  const share = new Float64Array(N * NS), wide = new Float64Array(N);
  for (let j = 0; j < N; j++) for (let b = 0; b < NS; b++) {
    const v = lt[j * NS + b];
    if (v > 0) { share[j * NS + b] = v / dep[j]; wide[j] = SIG[b]; }
  }
  return (DD[key] = { edges, D, N, share, wide });
}
function ddIndex(dd, z) {  // slab containing z (binary search on the edges)
  const e = dd.edges;
  if (z <= e[0]) return 0;
  let lo = 0, hi = dd.N;
  if (z >= e[hi]) return hi - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (e[mid] > z) hi = mid; else lo = mid; }
  return lo;
}
const ddReady = (E, st, ssd, parallel, fine) => !!DD[JSON.stringify([E, st, ssd, parallel, fine])];
const ddAt = (dd, z) => dd.D[ddIndex(dd, z)];

// lateral spread: each deposit is smeared over a Gaussian of width sigma = sqrt(<x^2>) (Fermi-Eyges form).
// widths are kept in log bins; bin 0 means sigma < 0.002 cm (no visible spread)
const NS = 28, SMIN = 0.002, SSTEP = Math.log(30 / SMIN) / (NS - 2);
const SIG = Array.from({ length: NS }, (_, b) => (b ? SMIN * Math.exp((b - 1) * SSTEP) : 0));
function erf(x) {  // Abramowitz-Stegun 7.1.26, |error| < 1.5e-7
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-x * x);
  return x < 0 ? -y : y;
}
// dose at depth z, lateral y, for a beam of half-width h: sum over widths of the Gaussian-smeared beam profile
function ddAtY(dd, z, y, h) {
  const j = ddIndex(dd, z), D = dd.D[j], a = Math.abs(y), w = 5 * dd.wide[j];
  if (h - a > w) return D;
  if (a - h > w) return 0;
  let f = 0;
  for (let b = 0; b < NS; b++) {
    const p = dd.share[j * NS + b];
    if (!p) continue;
    f += p * (b ? (erf((h + y) / (Math.SQRT2 * SIG[b])) + erf((h - y) / (Math.SQRT2 * SIG[b]))) / 2 : a <= h ? 1 : 0);
  }
  return D * f;
}
