// All photons that are not primary, per incident primary fluence:
//   Compton-scattered photons as a series, Phi_1 + Phi_2 + ...: Phi_1 is an integral over all places in the beam where a
//   primary photon can have scattered (square field, all layers), Phi_n+1 the same integral over the scatter of Phi_n;
//   photons made by the electrons: bremsstrahlung, and annihilation of the positrons at rest and in flight.
// Phi_1 is evaluated in full; the later flights by layers, 16 directions and energy levels, each group with the mean square
// of its sideways distance, from which the share of a finite field and phantom follows.
const PG = { fine: { min: PAR.photonMin, grow: PAR.photonGrow, max: PAR.photonMax }, coarse: { min: 0.08, grow: 0.4, max: 1 } };  // slabs, cm of water
const PQ = PAR.photonDirs, PR = PAR.photonRatio, E_MIN = PAR.photonLowest, NA1 = 2 * PAR.firstAngles;  // directions, ratio of the photon energy levels, lowest one (MeV), first-scatter angles
const PE = []; for (let e = 20; e > E_MIN; e *= PR) PE.push(e);
const NP = PE.length;

function xsAt(m, kind, E) {  // log-log on the grid of materials.js
  const X = MAT[m].xs, a = X.E, y = X[kind];
  let lo = 0, hi = a.length - 1;
  while (hi - lo > 1) { const md = (lo + hi) >> 1; if (a[md] > E) hi = md; else lo = md; }
  const t = Math.log(E / a[lo]) / Math.log(a[hi] / a[lo]);
  return y[lo] > 0 && y[hi] > 0 ? Math.exp(Math.log(y[lo]) + t * Math.log(y[hi] / y[lo])) : Math.max(y[lo] + t * (y[hi] - y[lo]), 0);
}
// Compton scattering of a photon E on a free electron: samples [E', cos theta, d sigma in cm2], even in ln E'
// (E' = E / (1 + eps u), u = 1 - cos theta; d sigma / d Omega = re^2 / 2 xi^2 (xi + eps u + cos^2 theta), xi = E' / E)
function comptonAngles(E, n) {  // each of the n parts: 8 points, mean energy kept
  const eps = E / ME, h = Math.log(1 + 2 * eps) / n / 8, out = [];
  for (let i = 0; i < n; i++) {
    let s = 0, e = 0;
    for (let k = 0; k < 8; k++) {
      const q = Math.exp((8 * i + k + 0.5) * h), u = (q - 1) / eps, c = 1 - u, xi = 1 / q;
      const v = Math.PI * RE * RE * xi * xi * (xi + eps * u + c * c) * q / eps * h; s += v; e += v * E * xi;
    }
    e /= s; out.push([e, 1 - (E / e - 1) / eps, s]);
  }
  return out;
}
const sigC = E => comptonAngles(E, 40).reduce((s, a) => s + a[2], 0);
const PX = {};  // per material and level: cm-1 for Compton and in total, energy absorption in cm2/g
function levelXS(m) {
  return (PX[m] ??= PE.map(E => {
    const c = MAT[m].rho * NA * MAT[m].ZA * sigC(E) * xsAt(m, "bound", E);
    const ph = MAT[m].rho * xsAt(m, "photo", E), pp = MAT[m].rho * xsAt(m, "pair", E);
    return { c, t: c + ph + pp + MAT[m].rho * nuclear(m, E), men: xsAt(m, "men", E), x: MAT[m].fluo && E > MAT[m].B ? ph * MAT[m].fluo.p : 0, a: 2 * pp };
  }));
}
// the two levels around E and the share of the upper one (mean energy kept)
function plevel(E) { const g = Math.min(Math.floor(Math.log(20 / E) / -Math.log(PR) + 1e-9), NP - 2); return [g, Math.min((E - PE[g + 1]) / (PE[g] - PE[g + 1]), 1)]; }
// shares of a cone (polar angle ct around the direction mu, azimuth uniform) in the direction bins, added to out
function coneAdd(out, o, mu, ct, w) {
  const W = gaussLegendre(PQ).w, a = mu * ct, b = Math.sqrt(Math.max((1 - mu * mu) * (1 - ct * ct), 0));
  let y = -1, prev = 0;
  for (let j = 0; j < PQ; j++) {
    y += W[j];
    const cdf = j === PQ - 1 ? 1 : b > 1e-12 ? 1 - Math.acos(Math.min(Math.max((y - a) / b, -1), 1)) / Math.PI : a <= y ? 1 : 0;
    out[o + j] += w * (cdf - prev); prev = cdf;
  }
}
// probability per Compton scattering from level g and direction i to level g2 and direction j (W), the same times
// cos theta (C, for the x u_x moment), and the energy that falls below the lowest level (low)
let PSC = null;
function scatterTable() {
  if (PSC) return PSC;
  const x = gaussLegendre(PQ).x;
  return (PSC = PE.map(E => {
    const s = comptonAngles(E, PAR.nextAngles), tot = s.reduce((a, b) => a + b[2], 0), to = {}; let low = 0;
    for (const [E2, ct, ds] of s) {
      const p = ds / tot;
      if (E2 <= PE[NP - 1]) { low += p * E2; continue; }
      const [g2, f] = plevel(E2), one = new Float64Array(PQ * PQ);
      for (let i = 0; i < PQ; i++) coneAdd(one, i * PQ, x[i], ct, p);
      for (const [l, w] of [[g2, f], [g2 + 1, 1 - f]]) {
        const M = (to[l] ??= { W: new Float64Array(PQ * PQ), C: new Float64Array(PQ * PQ) });
        for (let i = 0; i < PQ * PQ; i++) { M.W[i] += one[i] * w; M.C[i] += one[i] * w * ct; }
      }
    }
    return { to: Object.entries(to).map(([l, M]) => ({ l: +l, ...M })), low };
  }));
}
// second scatter of a photon E1 with direction mu: shares per level and direction, the same times cos theta, and the
// energy below the lowest level
const P2 = {};
function secondScatter(E1, mu) {
  const key = E1 + "|" + mu;
  if (P2[key]) return P2[key];
  const s2 = comptonAngles(E1, Math.max(Math.round(0.8 * PAR.nextAngles), 1)), tot = s2.reduce((a, b) => a + b[2], 0), rowW = {}, rowC = {}; let lo = 0;
  for (const [E2, ct, ds] of s2) {
    const p = ds / tot;
    if (E2 <= PE[NP - 1]) { lo += p * E2; continue; }
    const [g2, f2] = plevel(E2), one = new Float64Array(PQ); coneAdd(one, 0, mu, ct, p);
    for (const [l, wl] of [[g2, f2], [g2 + 1, 1 - f2]]) { const W = (rowW[l] ??= new Float64Array(PQ)), C = (rowC[l] ??= new Float64Array(PQ)); for (let b = 0; b < PQ; b++) { W[b] += one[b] * wl; C[b] += one[b] * wl * ct; } }
  }
  return (P2[key] = { rowW, rowC, lo });
}
// share of a circle (radius r, centre at the lateral place f) inside the square field of half-width 1
function circleInSquare(r, f) {
  if (r < 1e-9) return f < 1 ? 1 : f > 1 ? 0 : 0.5;
  const c = Math.acos(Math.min(1 / r, 1)), as = v => Math.asin(Math.min(Math.max(v, -1), 1)), lo = as(-(1 + f) / r), hi = as((1 - f) / r);
  return Math.max(hi - lo - Math.max(Math.min(hi, c) - Math.max(lo, -c), 0), 0) / Math.PI;
}
const PF = [0, 0.3, 0.5, 0.7, 0.8, 0.87, 0.92, 0.96, 0.985, 1, 1.015, 1.04, 1.08, 1.14, 1.25, 1.4, 1.7, 2, 2.5, 3.2, 4.5, 7, 12];  // y / half-width
const NF = PF.length, CR = 600;
const CIRC = PF.map(f => { const rm = Math.hypot(1 + f, 1), t = new Float64Array(CR + 2); for (let i = 0; i <= CR; i++) t[i] = circleInSquare(i / CR * rm, f); return { k: CR / rm, t }; });
const circ = (n, r) => { const x = r * CIRC[n].k; if (x >= CR) return 0; const i = x | 0, t = CIRC[n].t; return t[i] + (x - i) * (t[i + 1] - t[i]); };
// a beam of half-width h smeared by the sideways spread of mean square X (per direction): value at (y, 0). After n free
// flights with exponentially distributed lengths and random azimuth, <x^4> / <x^2>^2 = 3 + 6 / n: more peaked than a
// Gaussian and with longer tails. Gaussians whose variance follows a gamma distribution of order n / 2 have exactly that
// ratio; three points of its Gauss quadrature are used.
function gammaPoints(k) {  // three-point Gauss quadrature for t^(k-1) e^-t, mean scaled to 1
  const c = [k, k + 2, k + 4], b = [k, 2 * (k + 1)], P = x => { const p1 = x - c[0], p2 = (x - c[1]) * p1 - b[0]; return [(x - c[2]) * p2 - b[1] * p1, p1, p2]; };
  const out = [];
  for (let x = 1e-6, f = P(x)[0]; x < 40 && out.length < 3; x *= 1.02) {
    const g = P(x * 1.02)[0];
    if (f * g < 0) { let u = x, v = x * 1.02; for (let i = 0; i < 60; i++) { const m = (u + v) / 2; if (P(m)[0] * P(u)[0] <= 0) v = m; else u = m; } const [, p1, p2] = P(u); out.push([u / k, 1 / (1 + p1 * p1 / b[0] + p2 * p2 / (b[0] * b[1]))]); }
    f = g;
  }
  return out;
}
const NFL = 8, MIX = Array.from({ length: NFL }, (_, n) => (PAR.gaussians > 1 ? gammaPoints((n + 1) / 2) : [[1, 1]]));  // by number of flights 1 .. 8 (and more)
const smear1 = (X, h, y) => { if (X < 1e-8) return y < h ? 1 : y > h ? 0 : 0.5; const s = Math.sqrt(2 * X); return erf(h / s) * (erf((h + y) / s) + erf((h - y) / s)) / 2; };
const smear = (n, X, h, y) => { let v = 0; for (const [s, w] of MIX[n]) v += w * smear1(X * s, h, y); return v; };
// the same at the places PF, from tables in ln(X / h^2)
const AX0 = Math.log(1e-5), AXH = 0.08, AXN = 300, AXT = MIX.map(() => []);
function onProfile(n, X, h, f) {
  const u = X / (h * h);
  if (u < 1e-5) return smear(n, X, h, PF[f] * h);
  const t = (AXT[n][f] ??= Float64Array.from({ length: AXN + 2 }, (_, i) => smear(n, Math.exp(AX0 + i * AXH), 1, PF[f]))), x = Math.min((Math.log(u) - AX0) / AXH, AXN), i = x | 0;
  return t[i] + (x - i) * (t[i + 1] - t[i]);
}
const onAxis = (n, X, h) => (X < 1e-5 * h * h ? 1 : onProfile(n, X, h, 0));
// share of such a beam inside a phantom of half-width H (both directions)
function inside(X, h, H) {
  if (X < 1e-8 || (H - h) ** 2 > 40 * X) return 1;
  const s = Math.sqrt(X), A = x => x * erf(x / (Math.SQRT2 * s)) + s * Math.sqrt(2 / Math.PI) * Math.exp(-x * x / (2 * X));
  return Math.min((A(H + h) - A(H - h)) / (2 * h), 1) ** 2;
}

// ---- neutrons of the nuclear photoeffect in lead ----
// one per event, released in all directions with about 1.5 MeV, straight through the lead; dose in water by elastic
// collisions: half the energy to a proton, 2 A / (A + 1)^2 of it to oxygen; removal 0.1 per cm of water.
// Cross section of hydrogen: Gammel's fit. An estimate: at most 1 to 2 % of the dose.
const NEN = 1.5, SH = (E => 3 * Math.PI / (1.206 * E + (-1.86 + 0.09415 * E + 0.0001306 * E * E) ** 2) + Math.PI / (1.206 * E + (0.4223 + 0.13 * E) ** 2))(NEN) * 1e-24;
const NKERMA = NEN * NA * (0.111894 / 1.008 * SH / 2 + 0.888106 / 15.999 * 2e-24 * 0.111);  // MeV cm2/g
function neutronDose(F, z) {  // per incident fluence at depth z on the axis: field as a disc of the same area
  let d = 0;
  for (let i = 0; i < F.N; i++) if (F.nuc[i]) d += F.nuc[i] / 4 * Math.log(1 + 4 * F.h[i] ** 2 / Math.PI / Math.max((z - F.zc[i]) ** 2, 1e-4)) * Math.exp(-0.1 * waterBetween(F, F.zc[i], z));
  return d * NKERMA;
}
const waterBetween = (F, a, b) => { let s = 0; if (a > b) [a, b] = [b, a]; for (let i = 0; i < F.N; i++) if (F.mat[i] === "water") s += Math.max(Math.min(F.edges[i + 1], b) - Math.max(F.edges[i], a), 0); return s; };

// ---- photons made by electrons ----
// what one electron level (T0 .. T1) radiates in material m: photons per photon level and MeV radiated, the share of the
// energy below the lowest level, and the turn from the electron's to the photon's direction (angles of order m c^2 / E)
const BR = {};
function bremTable(m, T) {
  const key = m + "|" + T.toFixed(6);
  if (BR[key]) return BR[key];
  const num = new Float64Array(NP), E0 = T / ME + 1, n = 60; let low = 0, sum = 0;
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n * T; const f = bremShape(m, T, k);
    sum += f;
    if (k <= PE[NP - 1]) low += f; else { const [g, u] = plevel(k); num[g] += f / k * u; num[g + 1] += f / k * (1 - u); }
  }
  const W = new Float64Array(PQ * PQ), x = gaussLegendre(PQ).x;
  // 1 / (1 + (theta E / m c^2)^2)^2: angles of equal share
  const na = PAR.bremAngles;
  for (const q of Array.from({ length: na }, (_, i) => (2 * i + 1) / (2 * na))) for (let i = 0; i < PQ; i++) coneAdd(W, i * PQ, x[i], Math.cos(Math.min(Math.sqrt(q / (1 - q)) / E0, Math.PI / 2)), 1 / na);
  return (BR[key] = { num: num.map(v => v / sum), low: low / sum, W });
}
// annihilation in flight of a positron T: two photons, in the centre of mass back to back,
// transformed to the laboratory: shares per photon level, direction to direction
const flightMean = T => flightTable(T).map(([l, W]) => {  // photons per level and their mean cosine to the positron
  const x = gaussLegendre(PQ).x, o = (PQ - 1) * PQ; let v = 0, c = 0; for (let b = 0; b < PQ; b++) { v += W[o + b]; c += W[o + b] * x[b]; }
  return [l, v, Math.min(c / v / x[PQ - 1], 1)];
});
const AF = {};
function flightTable(T) {
  const key = T.toFixed(6);
  if (AF[key]) return AF[key];
  const g = T / ME + 1, b = Math.sqrt((g - 1) / (g + 1)), G2 = (g + 1) / 2, x = gaussLegendre(PQ).x, to = {}, n = PAR.annihilationAngles; let sum = 0; const s = [];
  for (let i = 0; i < n; i++) {
    const c = -1 + (i + 0.5) * 2 / n, s2 = 1 - c * c, d = 1 - b * b * c * c, w = (1 + b * b + b * b * s2) / d - 2 * b ** 4 * s2 * s2 / (d * d);
    s.push([ME * G2 * (1 + b * c), (c + b) / (1 + b * c), w]); sum += w;
  }
  for (const [E, ct, w] of s) {  // the angle runs over both photons
    const [g1, f] = plevel(E), one = new Float64Array(PQ * PQ);
    for (let i = 0; i < PQ; i++) coneAdd(one, i * PQ, x[i], ct, 2 * w / sum);
    for (const [l, u] of [[g1, f], [g1 + 1, 1 - f]]) { const W = (to[l] ??= new Float64Array(PQ * PQ)); for (let i = 0; i < PQ * PQ; i++) W[i] += u * one[i]; }
  }
  return (AF[key] = Object.entries(to).map(([l, W]) => [+l, W]));
}
// bremsstrahlung of the electrons that non-primary photons set free, per cm of photon track: shares per photon level,
// direction to direction. These electrons are taken to radiate where they start, along their mean direction
// <cos theta> = e^(-int G_1 ds) while they slow down.
const LB = {};
function localBrem(m) {
  if (LB[m]) return LB[m];
  const T = ladder(GRID.coarse), NK = T.length, x = gaussLegendre(PQ).x, M = MAT[m];
  const from = Array.from({ length: NK }, () => null);  // per start level: photons per level, the same times cos, low energy
  const er = [], gs = [];
  for (let k = 0; k < NK - 1; k++) { const t = Math.sqrt(T[k] * T[k + 1]), d = T[k] - T[k + 1]; er.push(d * (1 - collisionFraction(m, t))); gs.push(glAt(m, 1, t)[1] * d / (sTot(m, t) * M.rho)); }
  const P = Array.from({ length: NK }, () => null), sPos = T.map(t => sColP(m, t) + sRadOf(m, t, 1));
  const startP = K => {  // positrons: radiation, and annihilation in flight along the way
    if (P[K]) return P[K];
    const n = new Float64Array(NP), c = new Float64Array(NP), fl = new Float64Array(NP), fc = new Float64Array(NP); let low = 0, path = 0, left = 1;
    for (let k = K; k < NK - 1; k++) {
      const t = Math.sqrt(T[k] * T[k + 1]), dx = (T[k] - T[k + 1]) / Math.sqrt(sPos[k] * sPos[k + 1]), B = bremTable(m, t), g1 = glAt(m, 1, t, 1)[1] * dx / M.rho, mc = Math.exp(-(path + g1 / 2)), e = left * dx * sRadOf(m, t, 1), a = left * (1 - Math.exp(-NA * M.ZA * sigAnn(t) * dx));
      path += g1; left -= a; low += e * B.low;
      for (let g = 0; g < NP; g++) if (B.num[g]) { n[g] += e * B.num[g]; c[g] += e * B.num[g] * mc; }
      for (const [l, v, ct] of flightMean(t)) { fl[l] += a * v; fc[l] += a * v * ct * mc; }
    }
    return (P[K] = { n, c, fl, fc, low, left });
  };
  const start = K => {
    if (from[K]) return from[K];
    const n = new Float64Array(NP), c = new Float64Array(NP); let low = 0, path = 0;
    for (let k = K; k < NK - 1; k++) {
      const B = bremTable(m, Math.sqrt(T[k] * T[k + 1])), mc = Math.exp(-(path + gs[k] / 2)); path += gs[k]; low += er[k] * B.low;
      for (let g = 0; g < NP; g++) if (B.num[g]) { n[g] += er[k] * B.num[g]; c[g] += er[k] * B.num[g] * mc; }
    }
    return (from[K] = { n, c, low });
  };
  const lev = t => { let k = 0; while (k < NK - 2 && T[k + 1] >= t) k++; return k; };
  return (LB[m] = PE.map((E, g) => {
    const l = levelXS(m)[g], n = new Float64Array(NP), c = new Float64Array(NP); let low = 0, rest = 0;
    for (const [kind, w0] of [["compton", l.c], ["pair", E > 2 * ME ? l.a / 2 : 0], ["positron", E > 2 * ME ? l.a / 2 : 0], ["photo", M.rho * xsAt(m, "photo", E)]]) if (w0 > 0)
      for (const [T0, w, c0] of kind === "photo" ? [[E > M.B ? E - M.B : E, 1]] : spectrum(kind === "compton" ? "water" : m, E, kind === "positron" ? "pair" : kind, 16)) {
        const pos = kind === "positron", ct = kind === "compton" ? c0 : meanCos(kind === "photo" ? kind : "pair", T0);
        if (T0 < 0.05) { if (pos) rest += w0 * w; continue; }
        const F = (pos ? startP : start)(lev(T0)); if (pos) { rest += w0 * w * F.left; for (let q = 0; q < NP; q++) { n[q] += w0 * w * F.fl[q]; c[q] += w0 * w * F.fc[q]; } } low += w0 * w * F.low;
        for (let q = 0; q < NP; q++) if (F.n[q]) { n[q] += w0 * w * F.n[q]; c[q] += w0 * w * F.c[q] * ct; }
      }
    const to = [];
    for (let q = 0; q < NP; q++) if (n[q] > 1e-7 * l.t) { const W = new Float64Array(PQ * PQ); for (let i = 0; i < PQ; i++) coneAdd(W, i * PQ, x[i], c[q] / n[q], n[q]); to.push({ l: q, W }); }
    return { to, low, rest: E > 2 * ME ? 2 * rest : 0 };  // rest: photons of 511 keV per cm
  }));
}

// everything one cm of photon track at level g and direction j sends into the next flight, per material: Compton scatter,
// bremsstrahlung of the released electrons, annihilation at rest, K X-rays. W: numbers, C: Compton part times cos theta
const NEXT = {};
function nextTable(m) {
  if (NEXT[m]) return NEXT[m];
  const L = levelXS(m), S = scatterTable(), Y = localBrem(m), w = gaussLegendre(PQ).w, QQ = PQ * PQ;
  return (NEXT[m] = PE.map((_, g) => {
    const to = {}, get = l => (to[l] ??= { W: new Float64Array(QQ), C: new Float64Array(QQ) });
    for (const t of S[g].to) { const M = get(t.l); for (let q = 0; q < QQ; q++) { M.W[q] += L[g].c * t.W[q]; M.C[q] += L[g].c * t.C[q]; } }
    for (const t of Y[g].to) { const M = get(t.l); for (let q = 0; q < QQ; q++) M.W[q] += t.W[q]; }
    for (const [E, v] of [[ME, Y[g].rest], [L[g].x ? MAT[m].fluo.E : 1, L[g].x]]) if (v > 0) { const [l, f] = plevel(E); for (const [q, u] of [[l, f], [l + 1, 1 - f]]) { const M = get(q); for (let i = 0; i < QQ; i++) M.W[i] += v * u * w[i % PQ] / 2; } }
    const list = Object.entries(to).map(([l, M]) => ({ l: +l, ...M })).filter(t => t.W.some(v => v > 2e-5 * L[g].t));
    return { list, low: L[g].c * S[g].low + Y[g].low };
  }));
}
// Non-primary photons of a square beam (width w at distance sad from the source) in a phantom of width 2 H; c: Compton
// scatter of the primary photons, s: photons made by the electrons (and the scatter of these):
// phi: fluence on the axis per slab, level and direction; kerma: on the axis (MeV cm2/g); prof: lateral profile at PF
const SF = {};
function* scatterSteps(E0, st, ssd, parallel, { w, sad, H, c: withC = true, s: withS = true }, fine = true) {
  const key = JSON.stringify([E0, st, ssd, parallel, w, sad, H, withC, withS, fine]);
  if (SF[key]) return SF[key];
  if (Object.keys(SF).length > 60) for (const k in SF) delete SF[k];
  const edges = slabs(st, fine ? PG.fine : PG.coarse), N = edges.length - 1, Q = PQ, X16 = gaussLegendre(Q).x;
  const mat = [], zc = [], d = [], h = [], inv = [], beam = photonsOf(E0);
  let top = 0, k = 0;
  for (let i = 0; i < N; i++) {
    const c = (edges[i] + edges[i + 1]) / 2; zc.push(c); d.push(edges[i + 1] - edges[i]);
    while (k < st.length - 1 && c > top + st[k][1]) top += st[k++][1];
    mat.push(st[k][0]);
    inv.push(parallel ? 1 : (100 / (ssd + c)) ** 2);
    h.push(Math.max(Math.min(parallel ? w / 2 : w / 2 * (ssd + c) / sad, H), 1e-6));
  }
  // like the electrons, everything is transported per solid angle; the inverse square factor inv comes at the end
  const fluence = beam.map(([E, share]) => {  // primary, averaged over each slab
    let path = 0;
    return zc.map((c, i) => { const t = mat[i] ? MAT[mat[i]].rho * muTot(mat[i], E) * d[i] : 0, v = share * Math.exp(-path) * (t > 1e-9 ? (1 - Math.exp(-t)) / t : 1); path += t; return v; });
  });
  const primarySum = (i, f) => beam.reduce((s, [E], b) => s + fluence[b][i] * f(E), 0);  // fluence times a coefficient, over the spectrum
  const mats = [...new Set(mat.filter(Boolean))], L = Object.fromEntries(mats.map(m => [m, levelXS(m)])), Y = Object.fromEntries(mats.map(m => [m, localBrem(m)])), X2 = Object.fromEntries(mats.map(m => [m, nextTable(m)]));
  const phi = new Float64Array(N * NP * Q), kf = new Float64Array(N * NF), bins = MIX.map(() => new Float64Array(N * NS)), low = new Float64Array(N), lowX = new Float64Array(N);
  // emission per slab, level and direction: number, times x^2, times x u_x
  const sz = N * NP * Q; let en = new Float64Array(sz), ex = new Float64Array(sz), ec = new Float64Array(sz);
  const at = (i, g, j) => (i * NP + g) * Q + j;
  // photons released in all directions: annihilation at rest (na photons) and lead K X-rays (nx)
  const QW = gaussLegendre(Q).w.map(v => v / 2);
  const iso = (i, na, nx, X, A, B) => {
    const put = (E, v) => { const [g, f] = plevel(E); for (const [l, u] of [[g, f], [g + 1, 1 - f]]) for (let j = 0; j < Q; j++) { const o = at(i, l, j), z = v * u * QW[j]; A[o] += z; B[o] += z * X; } };
    if (na > 0) put(ME, na);
    if (nx > 0) put(MAT[mat[i]].fluo.E, nx);
  };
  // march photons of direction mu through the slabs; emission (qn, qx, qc) per slab, sig(i) in cm-1;
  // out(i, track length, x^2, x u_x) for the part from other slabs and the part from the slab itself
  const march = (mu, sig, qn, qx, qc, out) => {
    const am = Math.abs(mu), U = (1 - mu * mu) / 2, up = mu > 0;
    let n = 0, nx = 0, nc = 0;
    for (let s = 0; s < N; s++) {
      const i = up ? s : N - 1 - s, p = d[i] / am, S0 = sig(i), t = S0 * p, a = Math.exp(-t);
      const len = t > 1e-6 ? (1 - a) / S0 : p, pm = t > 1e-3 ? 1 / S0 - p * a / (1 - a) : p / 2;
      let m = 0, mx = 0, mc = 0;
      if (n > 1e-30) {
        const X = nx / n, C = nc / n;
        out(i, n * len, X + 2 * C * pm + U * pm * pm, C + U * pm);
        m = n * a; mx = m * (X + 2 * C * p + U * p * p); mc = m * (C + U * p);
      }
      const q = qn[i];
      if (q > 0) {
        const X = qx[i] / q, C = qc[i] / q, esc = len / p, in1 = t > 1e-3 ? (1 - esc) / S0 : p / 2, pi = p / 3;
        out(i, q * in1, X + 2 * C * pi + U * pi * pi, C + U * pi);
        const o = q * esc; m += o; mx += o * (X + 2 * C * pm + U * pm * pm); mc += o * (C + U * pm);
      }
      n = m; nx = mx; nc = mc;
    }
  };
  // Geometry of the first scatter on the axis: the primary photon is itself tilted by the divergence. Scattered at depth zs by the
  // angle with the tangent T, the photon reaches the axis at depth zi under a smaller angle (scattered backwards: a larger one). Returns
  // the cosine of that angle, 0 if no such path exists; slope: its tangent; ratio: change of the solid angle, per solid angle of the source
  let slope, ratio, ct;
  const seen = (zi, zs, T) => {
    if (parallel) { slope = T; ratio = 1; return 1 / Math.sqrt(1 + T * T); }
    const q = (zi - zs) / (ssd + zs), D = (1 + q) ** 2 + 4 * q * T * T;
    if (D <= 0) return 0;
    const t = slope = 2 * T / (1 + q + Math.sqrt(D)), c = 1 / Math.sqrt(1 + t * t);
    ratio = (T > 1e-9 ? t * c * Math.sqrt(1 + T * T) / T : 1 / (1 + q)) / (1 + q * (1 + t * t) / (1 + (q * t) ** 2)) * (1 + q) ** 2;
    return ratio > 0 ? c : 0;
  };
  const mean = (tau, c) => { const t = tau / c; return t > 1e-6 ? (1 - Math.exp(-t)) / t : 1; };  // over a slab
  const zero = new Float64Array(N), loss = [];
  const sideLoss = (i, X) => {  // table in ln X per slab
    if (!(X > 0.01)) return inside(X, h[i], H);
    const t = (loss[i] ??= Float64Array.from({ length: 82 }, (_, k) => inside(0.01 * Math.exp(k / 5), h[i], H))), x = Math.min(Math.log(X / 0.01) * 5, 80), k = x | 0;
    return t[k] + (x - k) * (t[k + 1] - t[k]);
  };
  // emission of the first flight (photons made by electrons) and of the second (scatter of Phi_1)
  // ---- first scatter ----
  const NA2 = fine === true ? NA1 : NA1 / 2;
  for (let b = 0; b < beam.length; b++) {
  const E0 = beam[b][0], phi0 = fluence[b];
  const knScale = Object.fromEntries(mats.map(m => [m, MAT[m].compton[E0] / (NA * MAT[m].ZA * sigC(E0))]));  // table / Klein-Nishina
  const xi = new Float64Array(N), tp = new Float64Array(N + 1);
  for (const [E1, mu, ds] of withC ? comptonAngles(E0, Math.max(Math.round(beam.length > 1 ? NA2 / 2 : NA2), 1)) : []) {
    yield;
    const sg = {}, sc = {}, me = {};
    if (E1 <= PE[NP - 1]) continue;
    for (const m of mats) { sc[m] = MAT[m].rho * NA * MAT[m].ZA * sigC(E1) * xsAt(m, "bound", E1); sg[m] = sc[m] + MAT[m].rho * (xsAt(m, "photo", E1) + xsAt(m, "pair", E1) + nuclear(m, E1)); me[m] = xsAt(m, "men", E1); }
    for (let i = 0; i < N; i++) { xi[i] = mat[i] ? phi0[i] * MAT[mat[i]].rho * NA * MAT[mat[i]].ZA * ds * knScale[mat[i]] * d[i] : 0; tp[i + 1] = tp[i] + (mat[i] ? sg[mat[i]] * d[i] : 0); }
    const am = Math.abs(mu), tan = Math.sqrt(1 - mu * mu) / am, up = mu > 0;
    const esc = Float64Array.from(d, (_, i) => { const t = (tp[i + 1] - tp[i]) / am; return t > 1e-6 ? (1 - Math.exp(-t)) / t : 1; });
    const [g, f] = plevel(E1);
    let j = 0; while (j < Q - 1 && X16[j + 1] <= mu) j++;
    if (mu < X16[0]) j = 0;
    const fj = j < Q - 1 ? Math.min(Math.max((mu - X16[j]) / (X16[j + 1] - X16[j]), 0), 1) : 0;
    for (let i = 0; i < N; i++) {  // fluence averaged over slab i from the scatter in every slab s
      if (!mat[i]) continue;
      let ax = 0; const kk = E1 * me[mat[i]];
      for (let s = up ? 0 : i; s <= (up ? i : N - 1); s++) {
        if (!xi[s]) continue;
        let v, r;
        if (s !== i && !(ct = seen(zc[i], zc[s], tan))) continue;
        if (s === i) { const t = (tp[i + 1] - tp[i]) / am; v = xi[i] / am * (t > 1e-4 ? (1 - esc[i]) / t : 0.5); r = d[i] / 3 * tan; }
        else { v = xi[s] / ct * ratio * mean(tp[s + 1] - tp[s], ct) * mean(tp[i + 1] - tp[i], ct) * Math.exp(-(up ? tp[i] - tp[s + 1] : tp[s] - tp[i + 1]) / ct); r = Math.abs(zc[i] - zc[s]) * slope; }
        r /= h[s];
        const c0 = circ(0, r); ax += v * c0; kf[i * NF] += v * c0 * kk;
        for (let n = 1; n < NF; n++) kf[i * NF + n] += v * circ(n, r) * kk;
      }
      for (const [l, wl] of [[g, f], [g + 1, 1 - f]]) { phi[at(i, l, j)] += ax * wl * (1 - fj); if (fj) phi[at(i, l, j + 1)] += ax * wl * fj; }
    }
    // its collisions emit the second scatter
    const cn = new Float64Array(N), cx = new Float64Array(N), cc = new Float64Array(N);
    march(mu, i => (mat[i] ? sg[mat[i]] : 0), xi, zero, zero, (i, t, X, C) => {
      if (!mat[i]) return;
      const u = t * sideLoss(i, X), c = u * sc[mat[i]], M = MAT[mat[i]]; iso(i, u * (f * Y[mat[i]][g].rest + (1 - f) * Y[mat[i]][g + 1].rest), M.fluo && E1 > M.B ? u * M.rho * xsAt(mat[i], "photo", E1) * M.fluo.p : 0, X, en, ex); cn[i] += c; cx[i] += c * X; cc[i] += c * C;
      for (const [gg, fg] of [[g, f], [g + 1, 1 - f]]) { const y = Y[mat[i]][gg]; low[i] += u * fg * y.low; for (const to of y.to) for (const [jj, wj] of [[j, 1 - fj], [Math.min(j + 1, Q - 1), fj]]) if (wj) { const o = at(i, to.l, 0); for (let b = 0; b < Q; b++) { const v = u * fg * wj * to.W[jj * Q + b]; en[o + b] += v; ex[o + b] += v * X; } } }
    });
    const { rowW, rowC, lo } = secondScatter(E1, mu);
    for (let i = 0; i < N; i++) {
      if (!cn[i]) continue;
      low[i] += cn[i] * lo; lowX[i] += cx[i] * lo;
      for (const l in rowW) { const W = rowW[l], C = rowC[l], o = at(i, +l, 0); for (let b = 0; b < Q; b++) { en[o + b] += cn[i] * W[b]; ex[o + b] += cx[i] * W[b]; ec[o + b] += cc[i] * C[b]; } }
    }
  }
  }
  // ---- photons made by the electrons of the primary photons: their first flight ----
  let e1 = null, x1 = null;
  if (withS) {
    e1 = new Float64Array(sz); x1 = new Float64Array(sz);
    const R = (yield* depthSteps(E0, st, ssd, parallel, "sec")).sec, NK = R.T.length;
    for (let r = 0, i = 0; r < R.mat.length; r++) {
      const m = R.mat[r]; if (!m) continue;
      const z = (R.edges[r] + R.edges[r + 1]) / 2; while (i < N - 1 && edges[i + 1] <= z) i++;
      iso(i, 2 * R.rest[r], MAT[m].fluo ? primarySum(i, E => (E > MAT[m].B ? MAT[m].photo[E] : 0)) * MAT[m].rho * (R.edges[r + 1] - R.edges[r]) * MAT[m].fluo.p : 0, 0, e1, x1);
    }
    // radiated energy and flight annihilation: summed over the electron slabs of each photon slab first
    const rad = new Float64Array(N * NK * Q), fly = new Float64Array(N * NK * Q);
    for (let r = 0, i = 0; r < R.mat.length; r++) {
      const z = (R.edges[r] + R.edges[r + 1]) / 2; while (i < N - 1 && edges[i + 1] <= z) i++;
      const a = i * NK * Q, b = r * NK * Q; for (let o = 0; o < NK * Q; o++) { rad[a + o] += R.rad[b + o]; fly[a + o] += R.fly[b + o]; }
    }
    const turned = new Float64Array(Q);
    for (let i = 0; i < N; i++) for (let k = 0; mat[i] && k < NK - 1; k++) {
      const o = (i * NK + k) * Q, T = Math.sqrt(R.T[k] * R.T[k + 1]); let sr = 0, sf = 0;
      for (let j = 0; j < Q; j++) { sr += rad[o + j]; sf += fly[o + j]; }
      if (sr > 0) {
        const B = bremTable(mat[i], T); turned.fill(0);
        for (let a = 0; a < Q; a++) { const v = rad[o + a]; if (v) for (let b = 0; b < Q; b++) turned[b] += v * B.W[a * Q + b]; }
        low[i] += sr * B.low;
        for (let g = 0; g < NP; g++) if (B.num[g]) for (let b = 0; b < Q; b++) e1[at(i, g, b)] += turned[b] * B.num[g];
      }
      if (sf > 0) for (const [l, W] of flightTable(T)) for (let a = 0; a < Q; a++) { const v = fly[o + a]; if (v) for (let b = 0; b < Q; b++) e1[at(i, l, b)] += v * W[a * Q + b]; }
    }
  }
  // ---- the series: every flight n is transported, its collisions are the source of flight n + 1 ----
  const flight = function* (n, A, B, C, A2, B2, C2) {
    const qn = new Float64Array(N), qx = new Float64Array(N), qc = new Float64Array(N), shape = Math.min(n, NFL) - 1, bn = bins[shape]; let all = 0;
    for (let g = 0; g < NP; g++) {
      yield;
      const sig = i => (mat[i] ? L[mat[i]][g].t : 0);
      for (let j = 0; j < Q; j++) {
        let any = 0;
        for (let i = 0; i < N; i++) { const o = at(i, g, j); any += qn[i] = A[o]; qx[i] = B[o]; qc[i] = C ? C[o] : 0; }
        if (!(any > 1e-14)) continue;
        all += any * PE[g];
        march(X16[j], sig, qn, qx, qc, (i, t, X, Cx) => {
          if (!mat[i] || !(t > 0)) return;
          const l = L[mat[i]][g], fl = t / d[i], ax = fl * onAxis(shape, X, h[i]);
          phi[at(i, g, j)] += ax; const kk = PE[g] * l.men; if (d[i] > 0) orderK[(n - 1) * N + i] += ax * kk;
          bn[i * NS + Math.min(Math.max(Math.round(Math.log(Math.sqrt(X) / SMIN) / SSTEP) + 1, 0), NS - 1)] += fl * kk;
          const u = t * sideLoss(i, X), K = X2[mat[i]][g], r = j * Q, ux = u * X, uc = u * Cx, base = i * NP;
          low[i] += u * K.low; lowX[i] += ux * K.low;
          for (let e = 0; e < K.list.length; e++) {
            const to = K.list[e], W = to.W, V = to.C, o = (base + to.l) * Q;
            for (let b = 0; b < Q; b++) { const w0 = W[r + b]; if (w0) { A2[o + b] += u * w0; B2[o + b] += ux * w0; C2[o + b] += uc * V[r + b]; } }
          }
        });
      }
    }
    return all;
  };
  const NMAX = fine === true ? 40 : 14, orderK = new Float64Array(NMAX * N);
  if (withS) yield* flight(1, e1, x1, null, en, ex, ec);
  let first0 = 0;
  for (let n = 2; n < NMAX; n++) {
    const A2 = new Float64Array(sz), B2 = new Float64Array(sz), C2 = new Float64Array(sz), e = yield* flight(n, en, ex, ec, A2, B2, C2);
    if (n === 2) first0 = e;
    [en, ex, ec] = [A2, B2, C2];
    if (!(e > (fine === true ? PAR.seriesEnd : 0.01) * first0)) break;
  }
  // kerma on the axis and its lateral profile (energy below the lowest level stays where it is)
  const kerma = new Float64Array(N), prof = new Float64Array(N * NF), rest = new Float64Array(N), first = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    if (!mat[i]) continue;
    yield;
    const g0 = low[i] / (MAT[mat[i]].rho * d[i]), Xl = low[i] ? lowX[i] / low[i] : 0;
    first[i] = kf[i * NF]; rest[i] = g0 * smear(1, Xl, h[i], 0);
    for (let n = 0; n < NF; n++) {
      const y = PF[n] * h[i]; let v = kf[i * NF + n] + g0 * smear(1, Xl, h[i], y);
      for (let q = 0; q < NFL; q++) for (let b = 0; b < NS; b++) { const w0 = bins[q][i * NS + b]; if (w0) v += w0 * onProfile(q, SIG2[b], h[i], n); }
      prof[i * NF + n] = v;
    }
    kerma[i] = prof[i * NF];
    for (let n = 0; n < NF; n++) prof[i * NF + n] /= kerma[i] || 1;
  }
  for (let i = 0; i < N; i++) {
    kerma[i] *= inv[i]; rest[i] *= inv[i]; first[i] *= inv[i];
    for (let q = i * NP * Q; q < (i + 1) * NP * Q; q++) phi[q] *= inv[i];
    for (let n = 0; n < NMAX; n++) orderK[n * N + i] *= inv[i];
  }
  const F = { edges, zc, N, mat, phi, kerma, prof, rest, first, orderK, h, inv, nuc: withS ? mat.map((m, i) => (m ? primarySum(i, E => nuclear(m, E)) * MAT[m].rho * d[i] * inv[i] : 0)) : [] };
  if (F.nuc.some(v => v > 0)) for (let i = 0; i < N; i++) if (mat[i] === "water") { const n = neutronDose(F, zc[i]); rest[i] += n; for (let q = 0; q < NF; q++) prof[i * NF + q] = (prof[i * NF + q] * kerma[i] + n * smear(1, 4, h[i], PF[q] * h[i])) / (kerma[i] + n); kerma[i] += n; }
  return (SF[key] = F);
}

// Electrons and positrons released by the scattered photons, per electron slab, energy level (T) and direction, for the
// electron transport (per solid angle, so without the inverse square factor). Spectra and angles as for the primary photons, turned
// around the direction of each photon.
const SE = {};
function releaseTable(T, Q) {  // per photon level: Compton electrons as shares per electron level, direction to direction
  const key = T.length + "|" + Q;
  if (SE[key]) return SE[key];
  const NK = T.length, lev = t => { let lo = 0, hi = NK - 1; while (hi - lo > 1) { const md = (lo + hi) >> 1; if (T[md] >= t) lo = md; else hi = md; } return lo; };
  const split = t => { const a = Math.min(lev(t), NK - 2); return [a, Math.min((t - T[a + 1]) / (T[a] - T[a + 1]), 1)]; };
  const compton = PE.map(E => {
    const to = {}; let low = 0;
    for (const [T0, w, c] of spectrum("water", E, "compton", PAR.comptonIntervals)) {  // free electrons: the same in every material
      if (T0 <= T_MIN) { low += w * T0; continue; }
      const [a, f] = split(T0), M = Array.from({ length: Q }, (_, i) => cone(Q, i, c));
      for (const [l, v] of [[a, f], [a + 1, 1 - f]]) { const W = (to[l] ??= new Float64Array(Q * Q)); M.forEach((row, i) => row.forEach((q, j) => (W[i * Q + j] += w * v * q))); }
    }
    return { to: Object.entries(to).map(([l, W]) => [+l, W]), low };
  });
  // photoelectrons and pairs, per interaction and material: shares per electron level, direction to direction, with the start directions of startCos
  const turned = list => {
    const to = {}; let low = 0;
    for (const [kind, T0, w] of list) {
      if (T0 <= T_MIN) { low += w * T0; continue; }
      const [a, f] = split(T0), cs = startCos(kind, T0), W = new Float64Array(Q * Q);
      for (const c of cs) for (let i = 0; i < Q; i++) cone(Q, i, c).forEach((v, j) => (W[i * Q + j] += v * w / cs.length));
      for (const [l, s] of [[a, f], [a + 1, 1 - f]]) { const M = (to[l] ??= new Float64Array(Q * Q)); for (let i = 0; i < Q * Q; i++) M[i] += s * W[i]; }
    }
    return { to: Object.entries(to).map(([l, W]) => [+l, W]), low };
  };
  const made = {}, of = m => (made[m] ??= PE.map(E => ({ photo: turned([["photo", E > MAT[m].B ? E - MAT[m].B : E, 1]]), pair: E > 2 * ME ? turned(spectrum(m, E, "pair", PAR.pairIntervals).map(([T0, w]) => ["pair", T0, w])) : null })));
  return (SE[key] = { compton, of });
}
function scatterElectrons(F, zc, dz, mat, T, Q, put, two) {  // [electrons, positrons]
  const { compton, of } = releaseTable(T, Q), NK = T.length, N = zc.length, NQ = N * Q, out = [new Float32Array(NK * NQ), two ? new Float32Array(NK * NQ) : null];
  // per gram in each photon slab
  const per = [], loc = new Float64Array(F.N);
  for (let i = 0; i < F.N; i++) {
    const m = F.mat[i], S = new Float64Array(NK * Q), S2 = two ? new Float64Array(NK * Q) : S;
    per.push([S, S2]);
    if (!m) continue;
    loc[i] = F.rest[i];
    const M = MAT[m];
    for (let g = 0; g < NP; g++) {
      const o = (i * NP + g) * Q, E = PE[g];
      let any = 0; for (let j = 0; j < Q; j++) any += F.phi[o + j];
      if (!any) continue;
      const c = levelXS(m)[g].c / M.rho, ph = xsAt(m, "photo", E), pp = xsAt(m, "pair", E);
      loc[i] += any * c * compton[g].low;
      for (const [l, W] of compton[g].to) for (let a = 0; a < Q; a++) { const v = F.phi[o + a] * c; if (v) for (let b = 0; b < Q; b++) S[l * Q + b] += v * W[a * Q + b]; }
      const other = ({ to, low }, w, A) => {  // A: one array per particle
        loc[i] += any * w * low * A.length;
        for (const [l, W] of to) for (let a = 0; a < Q; a++) { const v = F.phi[o + a] * w; if (v) for (let b = 0; b < Q; b++) { const q = v * W[a * Q + b]; for (const s of A) s[l * Q + b] += q; } }
      };
      if (ph) other(of(m)[g].photo, ph, [S]);
      if (ph && E > M.B) loc[i] += any * ph * (M.B - (M.fluo ? M.fluo.p * M.fluo.E : 0));  // the rest of the binding energy: Auger electrons, on the spot
      if (pp && E > 2 * ME) other(of(m)[g].pair, pp, [S, S2]);
    }
  }
  // onto the electron slabs, linear in depth between photon slabs of the same layer
  for (let i = 0, k = 0; i < N; i++) {
    if (!mat[i]) continue;
    while (k < F.N - 1 && F.edges[k + 1] <= zc[i]) k++;
    let q = zc[i] > F.zc[k] ? k + 1 : k - 1;
    if (q < 0 || q >= F.N || F.mat[q] !== F.mat[k]) q = k;
    const f = q === k ? 0 : (zc[i] - F.zc[k]) / (F.zc[q] - F.zc[k]), w1 = MAT[mat[i]].rho * dz[i] * f / F.inv[q], w0 = MAT[mat[i]].rho * dz[i] * (1 - f) / F.inv[k], A = per[k], B = per[q];
    put(i, loc[k] * w0 + loc[q] * w1, 0);
    for (const c of two ? [0, 1] : [0]) for (let l = 0; l < NK; l++) for (let j = 0; j < Q; j++) out[c][l * NQ + i * Q + j] = A[c][l * Q + j] * w0 + B[c][l * Q + j] * w1;
  }
  return out;
}
// lateral profile of the scattered dose at depth z, place u = y / half-width (1 on the axis)
function scatterProfile(F, z, u) {
  let k = 0, hi = F.N; while (hi - k > 1) { const md = (k + hi) >> 1; if (F.edges[md] > z) hi = md; else k = md; }
  const q = Math.min(Math.max(z > F.zc[k] ? k + 1 : k - 1, 0), F.N - 1), f = q === k ? 0 : (z - F.zc[k]) / (F.zc[q] - F.zc[k]);
  if (u >= PF[NF - 1]) return 0;
  let n = 0; while (n < NF - 2 && PF[n + 1] < u) n++;
  const v = (u - PF[n]) / (PF[n + 1] - PF[n]), at = i => F.prof[i * NF + n] * (1 - v) + F.prof[i * NF + n + 1] * v;
  const a = at(k), b = at(q);
  return a === 0 || b === 0 ? a || b : a + f * (b - a);
}
// energy absorbed on the spot per gram, on the axis at depth z (without electron transport)
const kermaAt = (F, z) => {
  let k = 0, hi = F.N; while (hi - k > 1) { const md = (k + hi) >> 1; if (F.edges[md] > z) hi = md; else k = md; }
  const q = z > F.zc[k] ? k + 1 : k - 1;
  return q < 0 || q >= F.N || F.mat[q] !== F.mat[k] ? F.kerma[k] : F.kerma[k] + (F.kerma[q] - F.kerma[k]) * (z - F.zc[k]) / (F.zc[q] - F.zc[k]);
};
// coefficients at the photon energies of the spectra, where the material has none of its own
const coefficients = E => {
  for (const m in MAT) {
    const M = MAT[m];
    M.compton[E] ??= NA * M.ZA * sigC(E) * xsAt(m, "bound", E); M.pair[E] ??= E > 2 * ME ? xsAt(m, "pair", E) : 0; M.photo[E] ??= xsAt(m, "photo", E);
    M.mu[E] ??= M.compton[E] + M.pair[E] + M.photo[E]; M.men[E] ??= xsAt(m, "men", E);
  }
};
if (typeof BEAMS === "object") for (const b of Object.values(BEAMS)) for (const E of b.head?.E ?? b.w.map(p => p[0])) coefficients(E);
