// Electron transport: released electrons and positrons slow down continuously (CSDA) while multiple scattering turns
// them, and deposit their collision energy along the way. Stopping power from the Bethe formula with the density effect.
//
// Numerical parameters of the whole algorithm, standard values. Meaning, reason and effect of each: pop-up "Solving algorithm" and docs/algorithm.md. The page can
// calculate with other values (tune.js); its workers then get them as TUNED (dd-worker.js). Slabs in cm of water: first one at a face, growth per distance, thickest
const STANDARD = {
  primMin: 0.004, primGrow: 0.1, primMax: 0.05, primDirs: 32, primRatio: 0.97,  // electrons of the primary photons, finest grid: slabs, directions, T_k+1 / T_k
  otherMin: 0.008, otherGrow: 0.15, otherMax: 0.08, otherRatio: 0.94,  // electrons of all other photons; their directions are those of the photons (photonDirs)
  // contaminant electrons: energy steps of 3 %, because with 6 % one step (1.8 mm in water at 5 MeV) is longer than the first millimetre, where their dose is highest;
  // the whole dose there was 2, 5 and 8 % too high (6, 10, 15 MV)
  contamMin: 0.008, contamGrow: 0.15, contamMax: 0.08, contamDirs: 16, contamRatio: 0.97,
  lowest: 0.01,  // lowest electron energy (MeV)
  energies: 15,  // photon energies of a spectrum up to 12.5 MeV
  intervals: 24, startAngles: 8,  // released electrons: energy intervals (a single photon energy: twice as many), angles of photoelectrons and pairs
  limit: 0.05, collisions: 6, bremsstrahlung: 6,  // losses above this share of T are single events, in so many classes (collisions of positrons: 1.5 times as many)
  cut: 1,  // 1 - cos of the angle between diffusion and jumps, in units of half the most forward direction bin
  terms: 10, points: 2, smooth: 2, widths: 28,  // series of the matrix exponential, starting points per cell, passes of the smoothing, classes of lateral width
  photonMin: 0.03, photonGrow: 0.25, photonMax: 0.5, photonRatio: 0.88, photonLowest: 0.03, photonDirs: 16,  // photons: slabs, energy levels (lowest in MeV), directions
  firstAngles: 24, nextAngles: 40, bremAngles: 3, annihilationAngles: 24,  // angles of the first scattering per photon energy (a single one: twice as many), of the next ones, of new photons
  seriesEnd: 0.001, gaussians: 3, comptonIntervals: 32, pairIntervals: 24,  // last order relative to the second, lateral shape, electron energies per photon level
};
const PAR = { ...STANDARD, ...(typeof TUNED === "object" ? TUNED : null) };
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
// radiative stopping power (table, log-log)
function sRad(m, T) {
  const { T: a, S } = MAT[m].srad; let i = 0; while (i < a.length - 2 && T > a[i + 1]) i++;
  return S[i] * (T / a[i]) ** (Math.log(S[i + 1] / S[i]) / Math.log(a[i + 1] / a[i]));
}
// nuclear photoeffect, cm2/g: giant dipole resonance; not contained in the NIST coefficients
function nuclear(m, E) {
  const g = MAT[m].gdr;
  if (!g || E < g.min) return 0;
  const s0 = 2 / Math.PI * g.s * 60 * g.Z * (g.A - g.Z) / g.A / g.G * 1e-27;  // peak, cm2
  return NA / g.A * s0 / (1 + ((E * E - g.E * g.E) / (E * g.G)) ** 2);
}
const muTot = (m, E) => MAT[m].mu[E] + nuclear(m, E);  // all photon interactions of the primary energies, cm2/g
// a beam: a photon energy (MeV) or a spectrum of beams.js; as [energy, photons], relative to all photons of the 10 x 10 cm2 field.
// "15X": 10 x 10 cm2; "15X@w": square field of width w (cm at 100 cm), direct and head-scattered photons; "15X@0": direct photons
// only; "15X@w-": head-scattered photons only
const BEAMW = {};
function photonsOf(E) {
  if (typeof E === "number") return [[E, 1]];
  const [k, f] = E.split("@"), B = BEAMS[k];
  if (PAR.energies !== STANDARD.energies) return (BEAMW[PAR.energies + "|" + E] ??= otherEnergies(B, f, PAR.energies));
  if (f === undefined) return B.w;
  return (BEAMW[E] ??= headAt(B, f));
}
const headAt = (B, f) => {
  const at = w => { const a = B.head.at; let i = 0; while (i < a.length - 2 && w > a[i + 1]) i++; const t = Math.min((w - a[i]) / (a[i + 1] - a[i]), 1); return B.head.s[i].map((v, q) => v + t * (B.head.s[i + 1][q] - v)); };
  const h = at(parseFloat(f)), h0 = at(10), only = f.endsWith("-");
  return B.head.E.map((e, q) => [e, h[q] + (only ? 0 : (B.w.find(p => p[0] === e)?.[1] ?? 0) - h0[q])]).filter(p => p[1] > 1e-5);
};
// n photon energies instead of the standard ones: places evenly by index in the standard list from 0.2 to 12.5 MeV. The spectrum (curve) is divided between them, every
// photon between its two neighbours, number and energy kept; what another field width changes is taken over from the standard energies in the same way
const placesOf = (B, n) => Array.from({ length: n }, (_, i) => { const x = i * (STANDARD.energies - 1) / (n - 1), q = Math.min(x | 0, STANDARD.energies - 2); return +(B.head.E[q] + (x - q) * (B.head.E[q + 1] - B.head.E[q])).toFixed(5); });
function otherEnergies(B, f, n) {
  const E = placesOf(B, n), w = E.map(() => 0), c = B.curve, only = f?.endsWith("-");
  const add = (e, v) => { let i = 0; while (i < n - 2 && e > E[i + 1]) i++; const u = Math.min(Math.max((e - E[i]) / (E[i + 1] - E[i]), 0), 1); w[i] += v * (1 - u); w[i + 1] += v * u; };
  if (!only) { const part = c.map(([e, v], i) => v * ((c[i + 1] ?? c[i])[0] - (c[i - 1] ?? c[i])[0])), all = part.reduce((a, v) => a + v, 0); c.forEach(([e], i) => add(e, part[i] / all)); }
  if (f !== undefined) for (const [e, v] of headAt(B, f)) add(e, v - (only ? 0 : B.w.find(p => p[0] === e)?.[1] ?? 0));
  E.forEach(coefficients);
  return E.map((e, i) => [e, w[i]]).filter(p => p[1] > 1e-5);
}
const sTot = (m, T) => sCol(m, T) + sRad(m, T);

// multiple scattering: angular moments of the elastic cross section (screened Rutherford in Wentzel's form with
// Moliere's screening parameter eta, Z(Z+1) for the atomic electrons, ratio of the exact Mott cross section to Rutherford):
// G_l = n int (1 - P_l(cos theta)) dsigma/dOmega dOmega. After a path s the Legendre moments of the angular
// distribution are <P_l> = exp(-G_l s) (Goudsmit-Saunderson); checked against single-collision paths (calc/).
const ZOF = { H: 1, C: 6, N: 7, O: 8, Al: 13, Ar: 18, Pb: 82 }, AOF = { H: 1.008, C: 12.011, N: 14.007, O: 15.999, Al: 26.982, Ar: 39.948, Pb: 207.2 };
const T_MIN = PAR.lowest, T_MAX = 20;
const LT = 80, LSTEPT = Math.log(T_MAX / T_MIN) / LT;  // log grid in T for the G_l tables
// Mott scattering on a point nucleus: ratio to Rutherford, from the partial wave series of the Dirac equation (Mott 1929;
// form of Sherman 1956). sign -1: electron, +1: positron. The series is summed after multiplying it three times by
// (1 - cos theta), which makes it converge quickly.
function lnGammaC(x, y) {  // ln Gamma(x + i y) (Stirling after shifting x above 9)
  let re = 0, im = 0;
  while (x < 9) { re -= Math.log(x * x + y * y) / 2; im -= Math.atan2(y, x); x += 1; }
  const l = Math.log(x * x + y * y) / 2, a = Math.atan2(y, x), d = x * x + y * y, r1 = x / d, i1 = -y / d, r2 = r1 * r1 - i1 * i1, i2 = 2 * r1 * i1;
  const c = [1 / 12, -1 / 360, 1 / 1260, -1 / 1680]; let pr = r1, pi = i1;
  re += (x - 0.5) * l - y * a - x + Math.log(2 * Math.PI) / 2; im += (x - 0.5) * a + y * l - y;
  for (const k of c) { re += k * pr; im += k * pi; [pr, pi] = [pr * r2 - pi * i2, pr * i2 + pi * r2]; }
  return [re, im];
}
const MOTT = {}, MR = {};
function mottSeries(Z, T, sign) {  // reduced coefficients for F1 and G1
  const g = T / ME + 1, b = Math.sqrt(1 - 1 / (g * g)), q = -sign * ALPHA * Z / b, az = ALPHA * Z, K = 90, R = 3;
  const D = Array.from({ length: K + 2 }, (_, k) => {
    if (!k) return [0, 0];
    const f = (r, ph) => { const [a, c] = lnGammaC(r, -q), [d, e] = lnGammaC(r + 1, q), m = Math.exp(a - d), p = c - e + ph; return [m * Math.cos(p), m * Math.sin(p)]; };
    const rho = Math.sqrt(k * k - az * az), u = f(k, 0), v = f(rho, Math.PI * (k - rho));  // both times (-1)^k
    return [u[0] - v[0], u[1] - v[1]];
  });
  // (-1)^k [k D_k + (k+1) D_k+1] with D_k = (-1)^k d_k
  let F = [0, 1].map(c => Float64Array.from({ length: K + 1 }, (_, k) => k * D[k][c] - (k + 1) * D[k + 1][c]));
  let G = [0, 1].map(c => Float64Array.from({ length: K + 1 }, (_, k) => k * k * D[k][c] + (k + 1) ** 2 * D[k + 1][c]));
  const red = a => Float64Array.from({ length: a.length - 1 }, (_, k) => a[k] - (k + 1) / (2 * k + 3) * a[k + 1] - (k ? k / (2 * k - 1) * a[k - 1] : 0));
  for (let r = 0; r < R; r++) { F = F.map(red); G = G.map(red); }
  const [, g1] = lnGammaC(1, -q);
  return { q, b, F, G, R, ph: 2 * g1 };
}
function mottRatio(Z, T, u, sign) {  // u = 1 - cos theta
  const key = Z + "|" + T + "|" + sign, S = (MOTT[key] ??= mottSeries(Z, T, sign)), { q, b } = S, x = 1 - u, s2 = u / 2, c2 = 1 - s2;
  const sum = A => { let p0 = 1, p1 = x, v = A[0] + A[1] * x; for (let k = 2; k < A.length; k++) { const p = ((2 * k - 1) * x * p1 - (k - 1) * p0) / k; p0 = p1; p1 = p; v += A[k] * p; } return v / u ** S.R; };
  const a = q * Math.log(s2) + S.ph, F0 = [-Math.sin(a) / 2, Math.cos(a) / 2], G0 = [q * c2 / s2 * F0[1], -q * c2 / s2 * F0[0]];
  const f = S.F.map(sum), h = S.G.map(sum), Fr = F0[0] - f[1] / 2, Fi = F0[1] + f[0] / 2, Gr = G0[0] - h[1] / 2, Gi = G0[1] + h[0] / 2;
  const mott = q * q * (1 - b * b) * (Fr * Fr + Fi * Fi) / s2 + (Gr * Gr + Gi * Gi) / c2;  // times the reduced wave length squared
  return mott / (q * q / (4 * s2 * s2));
}
// from a table in ln T and sqrt(u); s: -1 electrons, +1 positrons
function mott(Z, T, u, s) {
  const NT = 24, NU = 48, L0 = Math.log(T_MIN), LH = (Math.log(T_MAX) - L0) / NT, t = (MR[Z + "|" + s] ??= Array.from({ length: NT + 1 }, (_, i) =>
    Float64Array.from({ length: NU + 1 }, (_, j) => { const r = 0.06 + (Math.SQRT2 - 0.062) * j / NU; return mottRatio(Z, Math.exp(L0 + i * LH), r * r, s); })));
  const x = Math.min(Math.max((Math.log(T) - L0) / LH, 0), NT - 1e-9), i = x | 0, f = x - i, r = Math.sqrt(u), at = q => (1 - f) * t[i][q] + f * t[i + 1][q];
  if (r < 0.06) return 1 + (at(0) - 1) * r / 0.06;  // small angles: linear towards Rutherford
  const y = Math.min((r - 0.06) / (Math.SQRT2 - 0.062) * NU, NU - 1e-9), j = y | 0;
  return at(j) + (y - j) * (at(j + 1) - at(j));
}

function glMoments(m, T, L, s = -1) {  // G_0 .. G_L per cm at energy T (Simpson in ln(1 - cos theta))
  const tau = T / ME, pbc = T * (T + 2 * ME) / (T + ME), b2 = 1 - 1 / (tau + 1) ** 2, G = new Float64Array(L + 1);
  for (const [el, w] of Object.entries(MAT[m].comp)) {
    const Z = ZOF[el], az = ALPHA * Z;
    const eta = 0.25 * (ALPHA * Z ** (1 / 3) / 0.885) ** 2 / (tau * (tau + 2)) * (1.13 + 3.76 * az * az / b2);
    const pre = MAT[m].rho * w * NA / AOF[el] * 2 * Math.PI * Z * (Z + 1) * RE * RE * (ME / pbc) ** 2;
    const n = 600, t0 = Math.log(1e-14), h = (Math.log(2) - t0) / n;
    for (let i = 0; i <= n; i++) {
      const u = Math.exp(t0 + i * h), mu = 1 - u;
      const f = pre * mott(Z, T, u, s) / (u + 2 * eta) ** 2 * u * (i === 0 || i === n ? 1 : i % 2 ? 4 : 2) * h / 3;
      let p0 = 1, p1 = mu;
      if (L >= 1) G[1] += f * (1 - p1);
      for (let l = 2; l <= L; l++) { const p2 = ((2 * l - 1) * mu * p1 - (l - 1) * p0) / l; p0 = p1; p1 = p2; G[l] += f * (1 - p2); }
    }
  }
  return G;
}
const GLT = {};
function glTable(m, L, s) {  // G_l on the log-T grid: row i = T_MIN e^(i LSTEPT)
  const key = m + "|" + L + "|" + s;
  if (GLT[key]) return GLT[key];
  const t = new Float64Array((LT + 1) * (L + 1));
  for (let i = 0; i <= LT; i++) t.set(glMoments(m, T_MIN * Math.exp(i * LSTEPT), L, s), i * (L + 1));
  return (GLT[key] = t);
}
function glAt(m, L, T, s = -1) {  // all G_l at T, interpolated linearly in ln G and ln T
  const t = glTable(m, L, s), x = Math.min(Math.max(Math.log(T / T_MIN) / LSTEPT, 0), LT), i = Math.min(Math.floor(x), LT - 1), f = x - i;
  const G = new Float64Array(L + 1);
  for (let l = 1; l <= L; l++) G[l] = Math.exp((1 - f) * Math.log(t[i * (L + 1) + l]) + f * Math.log(t[(i + 1) * (L + 1) + l]));
  return G;
}
// Gauss-Legendre directions mu_j and weights on [-1, 1], with P_l(mu_j)
const GLQ = {};
function gaussLegendre(n) {
  if (GLQ[n]) return GLQ[n];
  const x = new Float64Array(n), w = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let z = Math.cos(Math.PI * (i + 0.75) / (n + 0.5)), dp = 1;
    for (let it = 0; it < 100; it++) {
      let p0 = 1, p1 = z;
      for (let l = 2; l <= n; l++) { const p2 = ((2 * l - 1) * z * p1 - (l - 1) * p0) / l; p0 = p1; p1 = p2; }
      dp = n * (z * p1 - p0) / (z * z - 1);
      const dz = p1 / dp; z -= dz;
      if (Math.abs(dz) < 1e-15) break;
    }
    x[n - 1 - i] = z; w[n - 1 - i] = 2 / ((1 - z * z) * dp * dp);
  }
  const P = Array.from({ length: n }, () => new Float64Array(n));  // P[l][j]
  for (let j = 0; j < n; j++) { P[0][j] = 1; if (n > 1) P[1][j] = x[j]; for (let l = 2; l < n; l++) P[l][j] = ((2 * l - 1) * x[j] * P[l - 1][j] - (l - 1) * P[l - 2][j]) / l; }
  return (GLQ[n] = { x, w, P });
}
// scattering rate between the directions at energy T, split at the angle theta_c (u = 1 - cos theta):
// soft collisions (u < u_c) as angular diffusion with their own G_1 (Fokker-Planck, Morel's positive scheme on the
// Gauss-Legendre directions, exact for the mean cosine); hard collisions (u > u_c) as jumps between the direction
// bins, from the cross section itself with the azimuth integrated. Rows sum to zero, off-diagonals are >= 0.
const UC = PAR.cut;  // u_c in units of half the width of the most forward bin
function rateMatrix(m, T, n, s, cut = UC) {
  const { x, w } = gaussLegendre(n), A = new Float64Array(n * n), uc = cut * w[n - 1] / 2;
  const edge = new Float64Array(n + 1); edge[0] = -1;
  for (let j = 0; j < n; j++) edge[j + 1] = edge[j] + w[j];
  edge[n] = 1;
  const tau = T / ME, pbc = T * (T + 2 * ME) / (T + ME), b2 = 1 - 1 / (tau + 1) ** 2;
  let g1s = 0;
  const NU = 96, hard = [];  // [u, weight] of the hard part (rate per cm per du)
  for (const [el, wt] of Object.entries(MAT[m].comp)) {
    const Z = ZOF[el], az = ALPHA * Z;
    const eta = 0.25 * (ALPHA * Z ** (1 / 3) / 0.885) ** 2 / (tau * (tau + 2)) * (1.13 + 3.76 * az * az / b2);
    const pre = MAT[m].rho * wt * NA / AOF[el] * 2 * Math.PI * Z * (Z + 1) * RE * RE * (ME / pbc) ** 2;
    const ds = u => pre * mott(Z, T, u, s) / (u + 2 * eta) ** 2;  // rate per du
    let t0 = Math.log(1e-14), h = (Math.log(uc) - t0) / 400;
    for (let i = 0; i <= 400; i++) { const u = Math.exp(t0 + i * h); g1s += ds(u) * u * u * (i === 0 || i === 400 ? 1 : i % 2 ? 4 : 2) * h / 3; }
    t0 = Math.log(uc); h = (Math.log(2) - t0) / NU;
    for (let i = 0; i <= NU; i++) { const u = Math.exp(t0 + i * h); hard.push([u, ds(u) * u * (i === 0 || i === NU ? 1 : i % 2 ? 4 : 2) * h / 3]); }
  }
  // hard: from direction i, scattering by u with uniform azimuth lands in bin j
  for (let i = 0; i < n; i++) {
    const mi = x[i], si = Math.sqrt(1 - mi * mi);
    for (const [u, r] of hard) {
      const c = 1 - u, st = Math.sqrt(Math.max(u * (2 - u), 0)), a = mi * c, bb = si * st;
      // only the bins between a - bb and a + bb are reached
      let j = 0; while (j < n - 1 && edge[j + 1] <= a - bb) j++;
      let prev = 0;
      for (; j < n; j++) {
        const y = edge[j + 1], cdf = j === n - 1 || y >= a + bb ? 1 : bb > 1e-12 ? 1 - Math.acos(Math.min(Math.max((y - a) / bb, -1), 1)) / Math.PI : (a <= y ? 1 : 0);
        if (j !== i) A[i * n + j] += r * (cdf - prev);
        prev = cdf;
        if (cdf >= 1) break;
      }
    }
  }
  // soft: flux between neighbouring directions, a_(j+1/2) = a_(j-1/2) - 2 mu_j w_j (Morel 1985)
  let aj = 0;
  for (let j = 0; j < n - 1; j++) {
    aj -= 2 * x[j] * w[j];
    const c = g1s / 2 * aj / (x[j + 1] - x[j]);
    A[j * n + j + 1] += c / w[j]; A[(j + 1) * n + j] += c / w[j + 1];
  }
  for (let i = 0; i < n; i++) { let off = 0; for (let j = 0; j < n; j++) if (j !== i) off += A[i * n + j]; A[i * n + i] = -off; }
  // the bins blur the hard jumps slightly (1 to 3 % in G_1): scale so that the mean cosine of a broad distribution
  // (weights w (1 + mu)) decays exactly with G_1
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) { const ni = w[i] * (1 + x[i]); den += ni * x[i]; for (let j = 0; j < n; j++) num += ni * A[i * n + j] * x[j]; }
  const k = -glAt(m, 1, T, s)[1] * den / num;
  for (let q = 0; q < n * n; q++) A[q] *= k;
  return A;
}
// the rates on the log-T grid of the G_l tables, interpolated in ln A and ln T (off-diagonals), rows re-closed and
// G_1 matched again at the energy asked for
const RATES = {};
function rateAt(m, T, n, s = -1) {
  const key = m + "|" + n + "|" + s;
  const LR = LT / 2, step = 2 * LSTEPT;  // every second energy of the G_l grid
  const tab = RATES[key] ??= Array.from({ length: LR + 1 }, (_, i) => rateMatrix(m, T_MIN * Math.exp(i * step), n, s));
  const xg = Math.min(Math.max(Math.log(T / T_MIN) / step, 0), LR), i = Math.min(Math.floor(xg), LR - 1), f = xg - i;
  const A0 = tab[i], A1 = tab[i + 1], A = new Float64Array(n * n), { x, w } = gaussLegendre(n);
  for (let r = 0; r < n; r++) {
    let off = 0;
    for (let c = 0; c < n; c++) {
      if (c === r) continue;
      const a0 = A0[r * n + c], a1 = A1[r * n + c], v = a0 > 0 && a1 > 0 ? Math.exp((1 - f) * Math.log(a0) + f * Math.log(a1)) : (1 - f) * a0 + f * a1;
      A[r * n + c] = v; off += v;
    }
    A[r * n + r] = -off;
  }
  let num = 0, den = 0;
  for (let r = 0; r < n; r++) { const nr = w[r] * (1 + x[r]); den += nr * x[r]; for (let c = 0; c < n; c++) num += nr * A[r * n + c] * x[c]; }
  const k = -glAt(m, 1, T, s)[1] * den / num;
  for (let q = 0; q < n * n; q++) A[q] *= k;
  return A;
}
// transfer over the path s: K = exp(s A) by scaling and squaring (Taylor series of the scaled matrix)
function expm(A, s, n) {
  let norm = 0;
  for (let i = 0; i < n; i++) norm = Math.max(norm, -A[i * n + i] * 2);
  const q = Math.max(0, Math.ceil(Math.log2(norm * s / 0.5))), h = s / 2 ** q;
  let K = new Float64Array(n * n), term = new Float64Array(n * n), tmp = new Float64Array(n * n);
  for (let i = 0; i < n; i++) { K[i * n + i] = 1; term[i * n + i] = 1; }
  for (let p = 1; p <= PAR.terms; p++) {  // term = term A h / p
    tmp.fill(0);
    for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) { const t = term[i * n + k]; if (t) for (let j = 0; j < n; j++) tmp[i * n + j] += t * A[k * n + j]; }
    for (let x = 0; x < n * n; x++) { term[x] = tmp[x] * h / p; K[x] += term[x]; }
  }
  for (let r = 0; r < q; r++) {
    tmp.fill(0);
    for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) { const t = K[i * n + k]; if (t) for (let j = 0; j < n; j++) tmp[i * n + j] += t * K[k * n + j]; }
    [K, tmp] = [tmp, K];
  }
  for (let x = 0; x < n * n; x++) if (K[x] < 0) K[x] = 0;  // round-off only
  return K;
}

// CSDA range R(T) = int dT / S_tot on a log grid (trapezoid in ln T), g/cm2, and the collision fraction S_col / S_tot
const NG = 400, LOGSTEP = Math.log(T_MAX / T_MIN) / NG;
const TG = Array.from({ length: NG + 1 }, (_, i) => T_MIN * (T_MAX / T_MIN) ** (i / NG));
const TAB = {};
function tables(m) {
  if (TAB[m]) return TAB[m];
  const f = TG.map(T => T / sTot(m, T));
  const R = [T_MIN / sTot(m, T_MIN) / 1.7];  // below 10 keV: R ~ T^1.7
  for (let i = 1; i <= NG; i++) R.push(R[i - 1] + LOGSTEP / 2 * (f[i - 1] + f[i]));
  return (TAB[m] = { R, frac: TG.map(T => sCol(m, T) / sTot(m, T)) });
}
function range(m, T) {
  const t = tables(m);
  if (T <= T_MIN) return t.R[0] * T / T_MIN;
  const x = Math.log(Math.min(T, T_MAX) / T_MIN) / LOGSTEP, i = Math.min(Math.floor(x), NG - 1), f = x - i;
  return t.R[i] + f * (t.R[i + 1] - t.R[i]);
}
function collisionFraction(m, T) {
  const t = tables(m);
  if (T <= T_MIN) return t.frac[0];
  const x = Math.log(Math.min(T, T_MAX) / T_MIN) / LOGSTEP, i = Math.min(Math.floor(x), NG - 1), f = x - i;
  return t.frac[i] + f * (t.frac[i + 1] - t.frac[i]);
}
// hard collisions with atomic electrons (Moller): energy transfers W above eps_c T are single events that start a
// delta electron; the softer ones form the restricted stopping power (ICRU 37 form), as in the Monte Carlo (calc/)
function sRes(m, T, W) {
  if (W >= T / 2) return sCol(m, T);
  const M = MAT[m], t = T / ME, g = t + 1, b2 = 1 - 1 / (g * g), d = W / ME;
  const x = Math.log10(Math.sqrt(g * g - 1)), p = M.stern;
  const delta = x < p.x0 ? 0 : x < p.x1 ? 4.6052 * x - p.C + p.a * (p.x1 - x) ** p.m : 4.6052 * x - p.C;
  const F = -1 - b2 + Math.log((t - d) * d) + t / (t - d) + (d * d / 2 + (2 * t + 1) * Math.log(1 - d / t)) / (g * g);
  const L = Math.log(2 * (t + 2) / (M.I * 1e-6 / ME) ** 2) + F - delta;
  return 2 * Math.PI * RE * RE * ME * NA * M.ZA / b2 * L;
}
function mollerDiff(T, e) {  // d sigma / d eps per atomic electron, cm2 (eps = W / T)
  const t = T / ME, g = t + 1, b2 = 1 - 1 / (g * g), x = t / g, c = (2 * t + 1) / (g * g);
  return 2 * Math.PI * RE * RE * ME / (b2 * T) * (1 / (e * e) + 1 / (1 - e) ** 2 + x * x - c / (e * (1 - e)));
}
// bremsstrahlung spectrum: k d sigma / d k in units Z^2 alpha re^2, total energies in units of m c^2
function betheHeitlerBr(E0, k, Z) {  // Bethe-Heitler with the Elwert factor: electrons below 2 MeV
  const E = E0 - k, p0 = Math.sqrt(E0 * E0 - 1), p = Math.sqrt(E * E - 1);
  if (!(p > 1e-4)) return 0;
  const e0 = 2 * Math.log(E0 + p0), e = 2 * Math.log(E + p), L = 2 * Math.log((E0 * E + p0 * p - 1) / k), b0 = p0 / E0, b = p / E, x = 2 * Math.PI * ALPHA * Z;
  const f = p / p0 * (4 / 3 - 2 * E0 * E * (p * p + p0 * p0) / (p0 * p0 * p * p) + e0 * E / p0 ** 3 + e * E0 / p ** 3 - e * e0 / (p * p0)
    + L * (8 * E0 * E / (3 * p0 * p) + k * k * (E0 * E0 * E * E + p0 * p0 * p * p) / (p0 * p) ** 3 + k / (2 * p0 * p) * ((E0 * E + p0 * p0) / p0 ** 3 * e0 - (E0 * E + p * p) / p ** 3 * e + 2 * k * E0 * E / (p * p * p0 * p0))));
  return Math.max(f, 0) * b0 / b * (1 - Math.exp(-x / b0)) / (1 - Math.exp(-x / b));
}
function schiff(E0, k, Z) {  // with screening: electrons above 2 MeV
  const E = E0 - k; if (E < 1) return 0;
  const c = Math.cbrt(Z) / 111, b = 2 * E0 * E * c / k, M = (k / (2 * E0 * E)) ** 2 + c * c, r = E / E0, a = Math.atan(b);
  return Math.max(2 * ((1 + r * r - 2 / 3 * r) * (1 - Math.log(M) - 2 / b * a) + r * (2 / (b * b) * Math.log(1 + b * b) + 4 * (2 - b * b) / (3 * b ** 3) * a - 8 / (3 * b * b) + 2 / 9)), 0);
}
// k d sigma / d k of material m for an electron of energy T, up to a constant
function bremShape(m, T, k) {
  let f = 0;
  for (const [el, w] of Object.entries(MAT[m].comp)) { const Z = ZOF[el]; f += w / AOF[el] * Z * (Z + 1) * (T < 2 ? betheHeitlerBr : schiff)(T / ME + 1, k / ME, Z); }
  return f;
}
// photons above EC T are single events (hard bremsstrahlung): NB bins of k / T, each with its share of S_rad and
// its mean k / T; soft: the share below
const NB = PAR.bremsstrahlung, HB = {};
function bremBins(m, T) {
  const n = 60, bins = Array.from({ length: NB }, () => [0, 0]); let soft = 0, all = 0;
  for (let i = 0; i < n; i++) {
    const e = (i + 0.5) / n, f = bremShape(m, T, e * T); all += f;
    if (e < EC) { soft += f; continue; }
    const b = Math.min(Math.floor(NB * Math.log(e / EC) / Math.log(1 / EC)), NB - 1); bins[b][0] += f; bins[b][1] += f / e;
  }
  return { soft: soft / all, bins: bins.filter(b => b[0] > 0).map(([w, c]) => ({ w: w / all, eps: w / c })) };
}
const softRad = (m, T) => {  // soft share of S_rad, on a coarse grid in ln T
  const t = (HB[m] ??= Array.from({ length: 41 }, (_, i) => bremBins(m, T_MIN * (T_MAX / T_MIN) ** (i / 40)).soft)), x = Math.min(Math.max(Math.log(T / T_MIN) / Math.log(T_MAX / T_MIN) * 40, 0), 39.999), i = x | 0;
  return t[i] + (x - i) * (t[i + 1] - t[i]);
};
// ---- positrons (s = +1) against electrons (s = -1) ----
// collision stopping power: the term F of ICRU 37 for positrons instead of electrons
function sColP(m, T) {
  const t = T / ME, b2 = 1 - 1 / (t + 1) ** 2, y = 1 / (t + 2);
  const Fe = 1 - b2 + (t * t / 8 - (2 * t + 1) * Math.LN2) / ((t + 1) ** 2), Fp = 2 * Math.LN2 - b2 / 12 * (23 + 14 * y + 10 * y * y + 4 * y ** 3);
  return sCol(m, T) + 2 * Math.PI * RE * RE * ME * NA * MAT[m].ZA / b2 * (Fp - Fe);
}
// Bhabha cross section: a positron can give an electron up to its whole energy
function bhabhaDiff(T, e) {
  const t = T / ME, b2 = 1 - 1 / (t + 1) ** 2, y = 1 / (t + 2), q = 1 - 2 * y, B1 = 2 - y * y, B2 = q * (3 + y * y), B4 = q ** 3, B3 = q * q + B4;
  return 2 * Math.PI * RE * RE * ME / (b2 * T) * (1 / (e * e) - b2 * (B1 / e - B2 + B3 * e - B4 * e * e));
}
// loss in collisions above EC T, MeV cm2/g (Simpson in ln eps)
function bhabhaHard(m, T) {
  const n = 60, h = Math.log(1 / EC) / n; let s = 0;
  for (let i = 0; i <= n; i++) { const e = EC * Math.exp(i * h); s += (i === 0 || i === n ? 1 : i % 2 ? 4 : 2) * h / 3 * e * e * T * bhabhaDiff(T, e); }
  return NA * MAT[m].ZA * s;
}
// radiative stopping power relative to electrons: a function of T / Z^2 (Kim et al. 1986; fit of the PENELOPE code to it,
// within 8 % of the partial wave values quoted in NBSIR 82-2550A)
function radP(m, T) {
  let a = 0, b = 0;
  for (const [el, w] of Object.entries(MAT[m].comp)) {
    const Z = ZOF[el], t = Math.log(1 + 1e6 / (Z * Z) * T / ME), c = w / AOF[el] * Z * (Z + 1);
    a += c * (1 - Math.exp(-1.2359e-1 * t + 6.1274e-2 * t ** 2 - 3.1516e-2 * t ** 3 + 7.7446e-3 * t ** 4 - 1.0595e-3 * t ** 5 + 7.0568e-5 * t ** 6 - 1.8080e-6 * t ** 7)); b += c;
  }
  return a / b;
}
const sRadOf = (m, T, s) => (s > 0 ? sRad(m, T) * radP(m, T) : sRad(m, T));
const softCol = (m, T, s) => (s > 0 ? sColP(m, T) - bhabhaHard(m, T) : sRes(m, T, EC * T));  // collisions below EC T

// range and collision fraction with the restricted (soft) loss only
const TABR = {};
function tablesRes(m, s = -1) {
  const key = m + "|" + s;
  if (TABR[key]) return TABR[key];
  const c = TG.map(T => softCol(m, T, s)), l = TG.map((T, i) => c[i] + sRadOf(m, T, s) * softRad(m, T)), f = TG.map((T, i) => T / l[i]);
  const R = [T_MIN / l[0] / 1.7];
  for (let i = 1; i <= NG; i++) R.push(R[i - 1] + LOGSTEP / 2 * (f[i - 1] + f[i]));
  return (TABR[key] = { R, frac: c.map((v, i) => v / l[i]) });
}
function onGrid(a, T) {  // linear in ln T on the grid TG; below T_MIN a range falls like T
  if (T <= T_MIN) return a[0] * T / T_MIN;
  const x = Math.log(Math.min(T, T_MAX) / T_MIN) / LOGSTEP, i = Math.min(Math.floor(x), NG - 1), f = x - i;
  return a[i] + f * (a[i + 1] - a[i]);
}

// ---- spectra of the released particles (probability densities in T) ----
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
  if (!bins.some(b => b[1] > 0)) bins.forEach(b => (b[1] = 1));  // just above the pair threshold: energy shared evenly
  const sum = bins.reduce((s, b) => s + b[1], 0);
  return (SPEC[key] = bins.map(([T, w, c]) => [T, w / sum, c]));
}

// start direction of a released electron or positron: cosines to the direction of the photon, each with the same probability. Compton: fixed by
// the kinematics (c of spectrum). Photoelectric effect: Sauter 1931 (K shell). Pairs: leading term 1 / (1 - beta cos)^2 (Motz, Olsen, Koch 1969).
// Every value is the mean of its part of the distribution, so the mean cosine is exact
const STARTCOS = {}, NCOS = PAR.startAngles;
function startCos(kind, T, parts = NCOS) {
  const q = Math.round(Math.log(Math.max(T, 1e-3)) * 50), key = kind + q + "|" + parts;  // steps of 2 % in the energy
  if (STARTCOS[key]) return STARTCOS[key];
  const g = Math.exp(q / 50) / ME + 1, b = Math.sqrt(1 - 1 / (g * g)), n = 2000, s = g * (g - 1) * (g - 2) / 2;
  const p = kind === "photo" ? x => (1 - x * x) / (1 - b * x) ** 4 * (1 + s * (1 - b * x)) : x => 1 / (1 - b * x) ** 2;
  const x = Array.from({ length: n }, (_, i) => 1 - 2 * ((i + 0.5) / n) ** 2), w = x.map((v, i) => p(v) * (i + 0.5)), all = w.reduce((a, v) => a + v, 0) / parts, out = new Float64Array(parts);
  for (let i = 0, k = 0, room = all; i < n; i++) for (let v = w[i]; v > 0;) { const a = k < parts - 1 ? Math.min(v, room) : v; out[k] += a * x[i] / all; v -= a; room -= a; if (room <= 0 && k < parts - 1) { k++; room = all; } }
  return (STARTCOS[key] = out);
}
const meanCos = (kind, T) => startCos(kind, T).reduce((a, v) => a + v, 0) / NCOS;

// ---- depth dose with electron transport, per incident fluence (MeV cm2/g), cached ----
// Deterministic transport in depth z, direction mu = cos(angle to the beam) and kinetic energy T.
// Energy falls in steps T_k -> T_k+1 by the soft (restricted) losses; in each step every electron population first
// spreads over the directions as multiple scattering over the step's path demands (moments e^(-G_l s)), then moves
// along its direction by the path that this energy loss costs in the materials it crosses, depositing the collision
// part on the way; then a share has a hard collision and continues as primary and delta electron at lower levels.
// Each population keeps the mean and spread of its depth inside the slab, so the slab grid smears little.
const DD = {};
let ALGO = "";  // results of a changed algorithm are kept apart from the standard ones: its parameters (tune.js)
const ddKey = (...job) => ALGO + JSON.stringify(job);  // E, st, ssd, parallel, fine, scat
// slabs thin at every face (surface, material boundaries) where electrons build up or leave a layer, growing linearly
// with the distance to the nearest face; dirs: number of directions, ratio: T_k+1 / T_k
const GRID = {  // min, grow, max: slab sizes in cm of water; the three agree to 0.5 % rms (10 / 3 / 5 cm water / lead / water)
  ultra: { min: PAR.primMin, grow: PAR.primGrow, max: PAR.primMax, dirs: PAR.primDirs, ratio: PAR.primRatio },
  fine: { min: PAR.otherMin, grow: PAR.otherGrow, max: PAR.otherMax, dirs: PAR.photonDirs, ratio: PAR.otherRatio },
  coarse: { min: 0.02, grow: 0.25, max: 0.15, dirs: PAR.photonDirs, ratio: 0.92 },  // first result on the page, and the run that records the bremsstrahlung
  contam: { min: PAR.contamMin, grow: PAR.contamGrow, max: PAR.contamMax, dirs: PAR.contamDirs, ratio: PAR.contamRatio },
};
function slabs(st, g) {
  const edges = [0];
  let top = 0;
  for (const [m, t] of st) {
    if (t <= 0) continue;
    // in a denser layer the slabs near the faces are as thin in g/cm2 as in water; deeper in, at most max / sqrt(rho)
    const half = [], sc = m ? MAT[m].rho / MAT.water.rho : 1, mx = g.max / Math.sqrt(sc);
    for (let x = 0; x < t / 2;) { const d = Math.min((g.min + g.grow * x * sc) / sc, mx); half.push(d); x += d; }
    const sum = half.reduce((a, b) => a + b, 0), k = t / 2 / sum;  // stretch so both halves meet exactly
    let z = top;
    for (const d of half) edges.push((z += d * k));
    for (let i = half.length - 1; i >= 0; i--) edges.push((z += half[i] * k));
    top += t;
    edges[edges.length - 1] = top;
  }
  return edges;
}
// energy levels: a fixed geometric ladder T_MAX ratio^k down to T_MIN (shared by all photon energies)
const LADDER = {}, STEPS = {};
function ladder(g) {
  if (LADDER[g.ratio]) return LADDER[g.ratio];
  const T = [];
  for (let t = T_MAX; t > T_MIN * 1.0001; t *= g.ratio) T.push(t);
  T.push(T_MIN);
  return (LADDER[g.ratio] = T);
}
// annihilation of a positron of energy T in flight, cm2 per electron (Dirac)
function sigAnn(T) {
  const g = T / ME + 1, q = Math.sqrt(g * g - 1);
  return Math.PI * RE * RE / (g + 1) * ((g * g + 4 * g + 1) / (g * g - 1) * Math.log(g + q) - (g + 3) / q);
}
// per material: path (cm), soft collision fraction, hard-collision share and scattering transfer of each step
function steps(m, g, sp = -1) {
  const key = [m, g.ratio, g.dirs, sp].join("|");
  if (STEPS[key]) return STEPS[key];
  const T = ladder(g);
  const out = { T, s: [], fc: [], sp, K: [], c1: [], h: [], p: [], a: [], b: [] };
  if (m) {
    const rho = MAT[m].rho, tr = tablesRes(m, sp), H = hard(g, sp).k;
    for (let k = 0; k < T.length - 1; k++) {
      out.s.push((onGrid(tr.R, T[k]) - onGrid(tr.R, T[k + 1])) / rho);
      out.fc.push(onGrid(tr.frac, Math.sqrt(T[k] * T[k + 1])));
      // hard events at level T_k, per cm: collisions, (positrons) annihilation in flight, bremsstrahlung with the level reached
      const t = T[k], ev = [];
      for (const { w, eps } of bremBins(m, t).bins) {
        const r = sRadOf(m, t, sp) * w / (eps * t) * rho, Ep = t * (1 - eps);
        if (Ep <= T_MIN) { ev.push({ r, k: eps * t, E: Ep, a: -1 }); continue; }
        let a = 0; while (a < T.length - 2 && T[a + 1] >= Ep) a++;
        ev.push({ r, k: eps * t, E: Ep, a, f: (Ep - T[a + 1]) / (T[a] - T[a + 1]) });
      }
      out.p.push(rho * NA * MAT[m].ZA * H[k].sig); out.a.push(sp > 0 ? rho * NA * MAT[m].ZA * sigAnn(t) : 0); out.b.push(ev);
    }
    for (let k = 0; k < T.length - 1; k++) {  // scattering before step k: second half of step k-1, first half of step k
      const h = ((k ? out.s[k - 1] : 0) + out.s[k]) / 2;
      out.h.push(h); out.K.push(null); out.c1.push(Math.exp(-glAt(m, 1, T[k], sp)[1] * h));  // c1: decay of the x u_x correlation
    }
  }
  return (STEPS[key] = out);
}
// cone of directions: from direction node i, a turn by the polar angle with cosine ct (azimuth uniform) lands in the
// direction bins (bounded by the cumulative Gauss weights) with these shares
function cone(n, i, ct) {
  const { x, w } = gaussLegendre(n), out = new Float64Array(n), mi = x[i], si = Math.sqrt(1 - mi * mi);
  const st = Math.sqrt(Math.max(1 - ct * ct, 0)), a = mi * ct, bb = si * st;
  let y = -1, prev = 0;
  for (let j = 0; j < n; j++) {
    y += w[j];
    const cdf = j === n - 1 ? 1 : bb > 1e-12 ? 1 - Math.acos(Math.min(Math.max((y - a) / bb, -1), 1)) / Math.PI : (a <= y ? 1 : 0);
    out[j] = cdf - prev; prev = cdf;
  }
  return out;
}
// per level k: hard collisions at T_k in NE bins of eps (eps_c = EC .. 1/2, positrons .. 1);
// each bin with its share of the cross section
// and its mean eps; both products (primary T (1 - eps), delta T eps) split between the two nearest levels (mean
// energy kept) and turned by the angles of the kinematics
const EC = PAR.limit, HARD = {};
function hard(g, sp = -1) {  // Moller up to 1/2 for electrons, Bhabha up to 1 for positrons
  const key = g.ratio + "|" + g.dirs + "|" + sp, EX = sp > 0 ? 1 : 0.5, diff = sp > 0 ? bhabhaDiff : mollerDiff, NE = sp > 0 ? Math.round(1.5 * PAR.collisions) : PAR.collisions;
  if (HARD[key]) return HARD[key];
  const T = ladder(g), NK = T.length, Q = g.dirs, out = [];
  const lev = t => { let lo = 0, hi = NK - 1; while (hi - lo > 1) { const md = (lo + hi) >> 1; if (T[md] >= t) lo = md; else hi = md; } return lo; };
  let reach = 0;
  for (let k = 0; k < NK - 1; k++) {
    const Tm = T[k], Tp = Tm, bins = [];
    let sig = 0;
    for (let e = 0; e < NE; e++) {
      const e0 = EC * (EX / EC) ** (e / NE), e1 = EC * (EX / EC) ** ((e + 1) / NE), nq = 40, h = Math.log(e1 / e0) / nq;
      let s0 = 0, s1 = 0;
      for (let q = 0; q <= nq; q++) { const ep = e0 * Math.exp(q * h), wq = (q === 0 || q === nq ? 1 : q % 2 ? 4 : 2) * h / 3 * ep * diff(Tm, ep); s0 += wq; s1 += wq * ep; }
      sig += s0;
      const ep = s1 / s0, prod = [];
      for (const [Ep, ct] of [[Tp * (1 - ep), Math.sqrt((1 - ep) * (Tp + 2 * ME) / ((1 - ep) * Tp + 2 * ME))],
        [Tp * ep, Math.sqrt(ep * (Tp + 2 * ME) / (ep * Tp + 2 * ME))]]) {
        if (Ep <= T_MIN) { prod.push({ E: Ep, a: -1 }); continue; }
        const a = Math.min(lev(Ep), NK - 2), f = (Ep - T[a + 1]) / (T[a] - T[a + 1]);
        reach = Math.max(reach, a + 1 - k);
        const M = Array.from({ length: Q }, (_, i) => cone(Q, i, ct)), I = [], W = [];  // nonzero shares per row
        for (const row of M) { const ix = []; row.forEach((v, j) => { if (v > 1e-12) ix.push(j); }); I.push(Int32Array.from(ix)); W.push(Float64Array.from(ix, j => row[j])); }
        prod.push({ E: Ep, a, f, I, W });
      }
      bins.push({ s: s0, prod });
    }
    for (const b of bins) b.s /= sig;
    out.push({ sig, bins });  // sig: cm2 per atomic electron
  }
  return (HARD[key] = { k: out, reach });
}
// The two points per population leave a pattern of the depth grid in the dose: neighbouring slabs deviate in opposite directions (6 MV:
// 0.4 % rms, up to 1.7 %; the pattern follows the slab thickness, not the energy step). Neighbours of the same material exchange a
// quarter of their deviation from the local slope: the energy is conserved, linear profiles and the slabs at a boundary stay as they are
function evenOut(D, edges, mat) {
  const h = j => edges[j + 1] - edges[j], z = j => (edges[j] + edges[j + 1]) / 2, F = new Float64Array(D.length + 1);  // F[j]: from slab j to slab j - 1
  for (let j = 1; j < D.length - 2; j++) if (mat[j] && mat[j - 1] === mat[j] && mat[j + 1] === mat[j] && mat[j + 2] === mat[j])
    F[j + 1] = Math.min(h(j), h(j + 1)) / 4 * (D[j + 1] - D[j] - (D[j + 2] - D[j - 1]) / (z(j + 2) - z(j - 1)) * (z(j + 1) - z(j)));
  return D.map((d, j) => d + (F[j + 1] - F[j]) / h(j));
}
function transfer(sm, m, g, k) {
  if (!sm.K[k]) sm.K[k] = expm(rateAt(m, sm.T[k], g.dirs, sm.sp), sm.h[k], g.dirs);
  return sm.K[k];
}
// scat = { w, sad, H }: instead of the electrons of the primary photons, those of the scattered photons on the axis of
// such a square beam (photons.js); prof then gives their lateral profile
// depthSteps does it in short pieces (generator), so that a background worker can pause in between; depthDose runs them all
const runAll = it => { let r; while (!(r = it.next()).done); return r.value; };
const depthDose = (E, st, ssd, parallel, fine = true, scat) => runAll(depthSteps(E, st, ssd, parallel, fine, scat));
function* depthSteps(E, st, ssd, parallel, fine = true, scat) {
  const key = ddKey(E, st, ssd, parallel, fine, scat);
  if (DD[key]) return DD[key];
  if (Object.keys(DD).length > 300) for (const k in DD) delete DD[k];
  // scat.contam: electrons released in front of the phantom, in the IQM (plates 55.5 to 59 cm from the source) and in the air behind it;
  // the field as projected onto the phantom surface, the photons taken as already attenuated by the IQM
  const contam = !!scat?.contam, front = contam ? Math.max(ssd - 55.5, 3.6) : 0;
  if (contam) { st = [["aluminium", 0.15], ["air", 1.6], ["aluminium", 0.15], ["air", 1.45], ["aluminium", 0.15], ["air", front - 3.5], ...st]; scat = undefined; }
  const g = fine === "ultra" ? GRID.ultra : fine === true ? (contam ? GRID.contam : GRID.fine) : GRID.coarse, edges = slabs(st, g), N = edges.length - 1;
  const mat = [], zc = [], dzA = [];
  let top = 0, k = 0;
  for (let i = 0; i < N; i++) {
    const c = (edges[i] + edges[i + 1]) / 2;
    while (k < st.length - 1 && c > top + st[k][1]) top += st[k++][1];
    mat.push(st[k][0]); zc.push(c); dzA.push(edges[i + 1] - edges[i]);
  }
  // Divergence: all particles, the electrons and scattered photons too, spread with the beam. Their number per solid angle seen from
  // the source stays the same, so everything is transported per solid angle (as in a parallel beam); the inverse square factor,
  // normalised at 100 cm, comes last, at the depth where the energy is absorbed.
  const inv = zc.map(z => (parallel ? 1 : (100 / (ssd + Math.max(z - front, 0))) ** 2));
  // primary fluence at slab centres, without the inverse square
  const fluence = (E, share) => {
    if (contam) return zc.map(z => (z < front ? share : 0));
    const phi = []; let path = 0;
    for (let i = 0; i < N; i++) {
      const mu = mat[i] ? MAT[mat[i]].rho * muTot(mat[i], E) : 0;
      phi.push(share * Math.exp(-(path + mu * dzA[i] / 2)));
      path += mu * dzA[i];
    }
    return phi;
  };
  const Q = g.dirs, { x: MU } = gaussLegendre(Q), UU = Array.from(MU, u => (1 - u * u) / 2);
  const mats = [...new Set(mat.filter(Boolean))], two = true;  // electrons and positrons each with their own transport
  let ST = Object.fromEntries(mats.map(m => [m, steps(m, g)]));
  const T = ladder(g), NK = T.length;
  // deposits per slab and lateral width bin
  const lt = new Float64Array(N * NS), dep = new Float64Array(N);
  // lateral width bin of a variance X: index of the lower bin plus the share that goes to the next one
  const width = X => {  // bin by bisection on the widths squared, linear in between
    if (!(X > SIG2[1])) return 0;
    if (X >= SIG2[NS - 1]) return NS - 1.000001;
    let lo = 1, hi = NS - 1;
    while (hi - lo > 1) { const md = (lo + hi) >> 1; if (SIG2[md] > X) hi = md; else lo = md; }
    return lo + (X - SIG2[lo]) / (SIG2[hi] - SIG2[lo]);
  };
  const put = (j, e, X) => {
    const x = width(X), b = x | 0, f = x - b;
    dep[j] += e; lt[j * NS + b] += e * (1 - f); lt[j * NS + b + 1] += e * f;
  };
  // populations per slab and direction: number n and n times depth, depth^2, lateral x^2 and x u_x
  let n = new Float64Array(N * Q), zs = new Float64Array(N * Q), zz = new Float64Array(N * Q), xs = new Float64Array(N * Q), cs = new Float64Array(N * Q);
  // what becomes photons again (fine = "sec": a coarse run of the primary photons that keeps it, for photons.js): radiated energy and
  // positrons annihilating in flight by slab, level and direction; positrons annihilating at rest by slab
  const sec = fine === "sec" ? { rad: new Float32Array(N * NK * Q), fly: new Float32Array(N * NK * Q), rest: new Float64Array(N), T, edges, mat } : null;
  let n2 = new Float64Array(N * Q), zs2 = new Float64Array(N * Q), zz2 = new Float64Array(N * Q), xs2 = new Float64Array(N * Q), cs2 = new Float64Array(N * Q);
  // move nn electrons from depth z in slab i along direction j by the fraction left of energy step k, depositing
  // eT per unit fraction (times the collision fraction) on the way; they join the populations n2.. where they stop
  // the lateral width bin of a move is taken at the middle of its path in the start slab
  // electrons released within a step pass a part f of it, not half: the share "late" = 1 - 2 f of them skips the events after the move (may be negative)
  let late = 0;
  const [late0, late1, late2, late3, late4] = Array.from({ length: 5 }, () => new Float64Array(N * Q));
  const moveWidth = (i, j, X, C, left, k) => { const m0 = mat[i], ph = (m0 ? ST[m0].s[k] : 0) * left / 2; return width(X + 2 * C * ph + UU[j] * ph * ph); };
  const move = (i, z, j, nn, X, C, left, k, eT, x) => {
    const mu = MU[j], am = Math.abs(mu), up = mu > 0 ? 1 : -1, U = UU[j], wb = x | 0, w1 = x - wb, w0 = 1 - w1;
    let c = i, p = 0;
    while (left > 0) {
      const zb = up > 0 ? edges[c + 1] : edges[c], pb = Math.abs(zb - z) / am, mc = mat[c];
      if (!mc) { p += pb; z = zb; c += up; if (c < 0 || c >= N) return; continue; }
      const sm = ST[mc], sf = sm.s[k], avail = left * sf;
      let e;
      if (pb >= avail) { e = nn * left * eT * sm.fc[k]; z += mu * avail; p += avail; left = 0; }
      else { e = nn * pb / sf * eT * sm.fc[k]; left -= pb / sf; p += pb; z = zb; }
      if (sec) sec.rad[(c * NK + k) * Q + j] += e * (1 / sm.fc[k] - 1);
      dep[c] += e; lt[c * NS + wb] += e * w0; lt[c * NS + wb + 1] += e * w1;
      if (left > 0) { c += up; if (c < 0 || c >= N) return; }
    }
    const b = c * Q + j;
    const V = X + 2 * C * p + U * p * p, W = C + U * p;
    if (late) { const u = nn * late; late0[b] += u; late1[b] += u * z; late2[b] += u * z * z; late3[b] += u * V; late4[b] += u * W; nn -= u; }
    n2[b] += nn; zs2[b] += nn * z; zz2[b] += nn * z * z; xs2[b] += nn * V; cs2[b] += nn * W;
  };
  // sources: electrons and positrons released by the primary photons with energy T0 in step k (T_k >= T0 > T_k+1) first move along their start
  // direction to T_k+1 (between the two nearest directions, mean kept), then join. LIST: for every photon energy the interactions per slab and, by
  // material, particle and level, what one of them releases: direction, number, fraction of the step left, energy lost per fraction
  const level = t => { let lo = 0, hi = NK - 1; while (hi - lo > 1) { const md = (lo + hi) >> 1; if (T[md] >= t) lo = md; else hi = md; } return lo; };
  const field = scat && (yield* scatterSteps(E, st, ssd, parallel, scat, !!fine));
  const inj = scat && scatterElectrons(field, zc, dzA, mat, T, Q, put, two);
  const LIST = [], ofMat = Object.fromEntries(mats.map(m => [m, zc.flatMap((z, i) => (mat[i] === m && !(contam && z > front) ? [i] : []))])), bins = PAR.intervals * (typeof E === "number" ? 2 : 1);
  for (const [E1, share] of scat ? [] : photonsOf(E)) {
    const phi = fluence(E1, share), by = {};
    for (const m of mats) {
      const M = MAT[m], out = by[m] = [-1, 1].map(() => Array.from({ length: NK }, () => [])); let spot = 0, rest = 0;
      for (const [kind, sp] of [["compton", 0], ["pair", 0], ["pair", 1], ["photo", 0]]) {
        const tr = tablesRes(m, sp ? 1 : -1), path = steps(m, g, sp ? 1 : -1).s, muK = M[kind][E1];
        if (!muK || (kind === "pair" && E1 <= 2 * ME)) continue;
        for (const [T0, w, c] of spectrum(m, E1, kind, bins)) {
          const k = Math.min(level(T0), NK - 2), T1 = T[k + 1];
          if (T0 <= T1) { spot += muK * w * T0 * collisionFraction(m, T0); if (sp) rest += muK * w; continue; }
          const f0 = (onGrid(tr.R, T0) - onGrid(tr.R, T1)) / M.rho / path[k], eT = (T0 - T1) / f0, cs = kind === "compton" ? [c] : startCos(kind, T0);
          for (const c of cs) {
            let j = 0; while (j < Q - 1 && MU[j + 1] <= c) j++;
            const f = j < Q - 1 ? Math.min(Math.max((c - MU[j]) / (MU[j + 1] - MU[j]), 0), 1) : 0, n = muK * w / cs.length;
            out[sp][k].push([j, n * (1 - f), f0, eT]); if (f > 0) out[sp][k].push([j + 1, n * f, f0, eT]);
          }
        }
      }
      for (const i of ofMat[m]) { phi[i] *= M.rho * dzA[i]; if (spot) put(i, phi[i] * spot, 0); if (sec) sec.rest[i] += phi[i] * rest; }
    }
    LIST.push([phi, by]);
    yield;
  }
  const SR = [0, 1, 2].map(() => new Float64Array(N * Q));  // one level on the slabs: number, times fraction, times energy
  const release = (sp, k) => {  // true if there is anything
    let any = false;
    for (const [phi, by] of LIST) for (const m of mats) for (const [j, n, f0, eT] of by[m][sp][k]) {
      if (!any) { any = true; for (const a of SR) a.fill(0); }
      for (const i of ofMat[m]) { const v = phi[i] * n, o = i * Q + j; SR[0][o] += v; SR[1][o] += v * f0; SR[2][o] += v * f0 * eT; }
    }
    return any;
  };
  // the electrons that positrons knock out, by level: number, times depth, times x^2
  const NQ = N * Q, kn = two ? [0, 1, 2].map(() => new Float32Array(NK * NQ)) : null;
  // positrons first (they knock out electrons, not the other way round), then electrons
  for (const sp of two ? [1, -1] : [-1]) {
  ST = Object.fromEntries(mats.map(m => [m, steps(m, g, sp)]));
  for (const a of [n, zs, zz, xs, cs]) a.fill(0);
  // electrons made by hard collisions wait here (ring over the next levels) until their level comes
  const HD = hard(g, sp), RB = Math.max(HD.reach + 2, ...mats.map(m => ST[m].b.reduce((r, ev, k) => Math.max(r, ...ev.map(e => (e.a < 0 ? 0 : e.a + 1 - k))), 0) + 2));
  // (number, n times depth and n times lateral x^2; each starts at the mean depth of its parent population)
  const pn = new Float32Array(RB * NQ), pz = new Float32Array(RB * NQ), px = new Float32Array(RB * NQ);
  const arrive = (k, first) => {
    const s0 = (k % RB) * NQ;
    for (let a = 0; a < NQ; a++) {
      const u = pn[s0 + a];
      if (!u) continue;
      const z = pz[s0 + a] / u;
      n[a] += u; zs[a] += pz[s0 + a]; zz[a] += u * z * z; xs[a] += px[s0 + a];
      pn[s0 + a] = pz[s0 + a] = px[s0 + a] = 0;
    }
    if (first && kn && sp < 0) for (let a = 0, o = k * NQ; a < NQ; a++) {
      const u = kn[0][o + a];
      if (u) { const z = kn[1][o + a] / u; n[a] += u; zs[a] += u * z; zz[a] += u * z * z; xs[a] += kn[2][o + a]; }
    }
    if (first && inj) for (let a = 0, o = k * NQ, I = inj[sp > 0 ? 1 : 0]; a < NQ; a++) {  // released by the photons that are not primary
      const u = I[o + a];
      if (u) { const z = zc[(a / Q) | 0], h = dzA[(a / Q) | 0]; n[a] += u; zs[a] += u * z; zz[a] += u * (z * z + h * h / 12); }
    }
  };
  const v = new Float64Array(5 * Q), hj = new Float64Array(Q), tg = new Float64Array(Q);
  // hard events of the populations at level k over the path h(m) = part of the step length: the share 1 - e^-x of the
  // electrons has one (x: mean number of all kinds); it leaves its population and starts again at a lower level
  const events = (k, part) => {
    const Hk = HD.k[k];
    for (let i = 0; i < N; i++) {
      const m = mat[i], o = i * Q;
      if (!m) continue;
      let any = false; for (let j = 0; j < Q; j++) if (n[o + j] > 0) { any = true; break; }
      if (!any) continue;
      const S = ST[m], h = S.s[part] / 2, ev = S.b[k]; let r = S.a[k] + S.p[k]; for (const e of ev) r += e.r;
      const keep = Math.exp(-r * h), c = (1 - keep) / r;  // c: events of a kind per electron and rate
      let H = 0, Hz = 0, Hx = 0;
      for (let j = 0; j < Q; j++) {
        const b = o + j, nn = n[b];
        if (!(nn > 0)) { hj[j] = 0; continue; }
        const z = zs[b], X = xs[b];
        if (sec && S.a[k]) for (const q of k ? [k - 1, k] : [k]) sec.fly[(i * NK + q) * Q + j] += nn * S.a[k] * c / (k ? 2 : 1);
        for (const e of ev) {  // bremsstrahlung: the electron goes on in its direction with T - k
          const w = c * e.r, u = nn * w;
          if (sec) for (const q of k ? [k - 1, k] : [k]) sec.rad[(i * NK + q) * Q + j] += u * e.k / (k ? 2 : 1);
          if (e.a < 0) { put(i, u * e.E, X / nn); if (sec && sp > 0) sec.rest[i] += u; continue; }
          const s0 = (e.a % RB) * NQ + b, s1 = ((e.a + 1) % RB) * NQ + b, f0 = w * e.f, f1 = w - f0;
          pn[s0] += nn * f0; pz[s0] += z * f0; px[s0] += X * f0; pn[s1] += nn * f1; pz[s1] += z * f1; px[s1] += X * f1;
        }
        const w = c * S.p[k]; hj[j] = nn * w; H += nn * w; Hz += z * w; Hx += X * w;
        n[b] *= keep; zs[b] *= keep; zz[b] *= keep; xs[b] *= keep; cs[b] *= keep;
      }
      if (!(H > 0)) continue;
      const z = Hz / H, X = Hx / H;  // collisions: primary and knocked-out electron start at the mean place, turned by the kinematics
      for (const bin of Hk.bins) for (let r = 0; r < 2; r++) {
        const pr = bin.prod[r];
        if (pr.a < 0) { put(i, H * bin.s * pr.E, X); if (sec && !r && sp > 0) sec.rest[i] += H * bin.s; continue; }  // below T_MIN: stays where it is
        tg.fill(0);
        for (let j = 0; j < Q; j++) {
          const u = hj[j];
          if (!u) continue;
          const idx = pr.I[j], wt = pr.W[j];
          for (let q = 0; q < idx.length; q++) tg[idx[q]] += u * wt[q];
        }
        const out = r && sp > 0 ? kn : [pn, pz, px], ring = r && sp > 0 ? NK : RB;  // a knocked-out electron of a positron waits for the electrons
        const s0 = (pr.a % ring) * NQ + o, s1 = ((pr.a + 1) % ring) * NQ + o, f0 = bin.s * pr.f, f1 = bin.s - f0;
        for (let b = 0; b < Q; b++) {
          const u = tg[b];
          if (!u) continue;
          out[0][s0 + b] += u * f0; out[1][s0 + b] += u * f0 * z; out[2][s0 + b] += u * f0 * X;
          out[0][s1 + b] += u * f1; out[1][s1 + b] += u * f1 * z; out[2][s1 + b] += u * f1 * X;
        }
      }
    }
  };
  n2.fill(0);
  const halves = PAR.points > 1;
  let fresh = false;  // electrons were released in the step before
  for (let k = 0; k < NK - 1; k++) {
    yield;
    const dT = T[k] - T[k + 1];
    // symmetric step (second order): half of the hard events before the move, half after it
    if (k) {
      events(k, k - 1);
      if (fresh) for (let a = 0; a < NQ; a++) if (late0[a]) {
        n[a] += late0[a]; zs[a] += late1[a]; zz[a] += late2[a]; xs[a] += late3[a]; cs[a] += late4[a];
        late0[a] = late1[a] = late2[a] = late3[a] = late4[a] = 0;
      }
    }
    arrive(k, true); events(k, k); arrive(k, false);
    // scattering at level k (Strang: half of the step before and half of the step after)
    for (let i = 0; i < N; i++) {
      const m = mat[i], o = i * Q;
      if (!m) continue;
      let any = false;
      for (let j = 0; j < Q; j++) if (n[o + j] > 0) { any = true; break; }
      if (!any) continue;
      const K = transfer(ST[m], m, g, k), c1 = ST[m].c1[k];
      v.fill(0);
      for (let a = 0; a < Q; a++) {
        const na = n[o + a];
        if (!(na > 0)) continue;
        const za = zs[o + a], qa = zz[o + a], xa = xs[o + a], ca = cs[o + a] * c1, r = a * Q;
        for (let b = 0; b < Q; b++) { const kab = K[r + b]; if (kab) { v[b] += na * kab; v[Q + b] += za * kab; v[2 * Q + b] += qa * kab; v[3 * Q + b] += xa * kab; v[4 * Q + b] += ca * kab; } }
      }
      for (let b = 0; b < Q; b++) { n[o + b] = v[b]; zs[o + b] = v[Q + b]; zz[o + b] = v[2 * Q + b]; xs[o + b] = v[3 * Q + b]; cs[o + b] = v[4 * Q + b]; }
    }
    // move: each population as two halves at its mean depth -+ its spread (mean and variance kept), so that
    // electrons spread through a slab and cross its faces gradually
    zs2.fill(0); zz2.fill(0); xs2.fill(0); cs2.fill(0);
    for (let i = 0; i < N; i++) {
      const o = i * Q, e0 = edges[i], e1 = edges[i + 1];
      for (let j = 0; j < Q; j++) {
        const nn = n[o + j];
        if (!(nn > 0)) continue;
        const z = zs[o + j] / nn, sg = Math.min(Math.sqrt(Math.max(zz[o + j] / nn - z * z, 0)), z - e0, e1 - z), X = xs[o + j] / nn, C = cs[o + j] / nn;
        const x = moveWidth(i, j, X, C, 1, k);
        if (halves && sg > 1e-9) { move(i, z - sg, j, nn / 2, X, C, 1, k, dT, x); move(i, z + sg, j, nn / 2, X, C, 1, k, dT, x); }
        else move(i, z, j, nn, X, C, 1, k, dT, x);
      }
    }
    // electrons released in this step: from their energy to T_k+1
    fresh = release(sp > 0 ? 1 : 0, k);
    if (fresh) for (let a = 0; a < NQ; a++) { const nn = SR[0][a]; if (nn) { const i = (a / Q) | 0, j = a % Q, f0 = SR[1][a] / nn; late = 1 - 2 * f0; move(i, zc[i], j, nn, 0, 0, f0, k, SR[2][a] / SR[1][a], moveWidth(i, j, 0, 0, f0, k)); } }
    late = 0;
    [n, n2] = [n2, n]; [zs, zs2] = [zs2, zs]; [zz, zz2] = [zz2, zz]; [xs, xs2] = [xs2, xs]; [cs, cs2] = [cs2, cs];
    n2.fill(0);
  }
  for (let a = 0; a < NQ; a++) if (late0[a]) { n[a] += late0[a]; zs[a] += late1[a]; zz[a] += late2[a]; xs[a] += late3[a]; cs[a] += late4[a]; late0[a] = late1[a] = late2[a] = late3[a] = late4[a] = 0; }
  arrive(NK - 1, true);
  // below T_MIN the rest is deposited where the electrons are
  if (sec && sp > 0) for (let a = 0; a < N * Q; a++) sec.rest[(a / Q) | 0] += n[a];
  for (let a = 0; a < N * Q; a++) if (n[a] > 0 && mat[(a / Q) | 0]) put((a / Q) | 0, n[a] * T[NK - 1] * collisionFraction(mat[(a / Q) | 0], T_MIN), xs[a] / n[a]);
  }
  let D = Array.from(dep, (e, i) => (mat[i] ? e * inv[i] / (MAT[mat[i]].rho * dzA[i]) : NaN));
  for (let q = 0; q < PAR.smooth; q++) D = evenOut(D, edges, mat);
  // per slab: share of the deposit in each lateral-width bin, and the widest bin used
  const share = new Float64Array(N * NS), wide = new Float64Array(N);
  for (let j = 0; j < N; j++) for (let b = 0; b < NS; b++) {
    const val = lt[j * NS + b];
    if (val > 0) { share[j * NS + b] = val / dep[j]; wide[j] = SIG[b]; }
  }
  if (sec) return { edges, D, N, sec };
  const sig = NS === STANDARD.widths ? null : { sig: SIG };  // other classes of width than those of the page
  if (contam) {  // depths from the phantom surface
    const a = edges.findIndex(e => e > front - 1e-6), n = N - a;
    return (DD[key] = { edges: edges.slice(a).map((e, i) => (i ? e - front : 0)), D: D.slice(a), N: n, share: share.slice(a * NS), wide: wide.slice(a), mat: mat.slice(a), ...sig });
  }
  return (DD[key] = { edges, D, N, share, wide, mat, ...sig, ...(scat && { field: { edges: field.edges, zc: field.zc, N: field.N, mat: field.mat, prof: field.prof, kerma: field.kerma } }) });
}

function ddIndex(dd, z) {  // slab containing z (binary search on the edges)
  const e = dd.edges;
  if (z <= e[0]) return 0;
  let lo = 0, hi = dd.N;
  if (z >= e[hi]) return hi - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (e[mid] > z) hi = mid; else lo = mid; }
  return lo;
}
const ddReady = (E, st, ssd, parallel, fine, scat) => !!DD[ddKey(E, st, ssd, parallel, fine, scat)];
// a result computed elsewhere (background worker) joins the cache
const ddStore = (E, st, ssd, parallel, fine, scat, r) => (DD[ddKey(E, st, ssd, parallel, fine, scat)] = r);
// D at depth z, linear between slab centres of the same layer
function ddLin(dd, z) {
  const i = ddIndex(dd, z), c = j => (dd.edges[j] + dd.edges[j + 1]) / 2, q = z > c(i) ? i + 1 : i - 1;
  if (q < 0 || q >= dd.N || dd.mat[q] !== dd.mat[i]) return dd.D[i];
  return dd.D[i] + (dd.D[q] - dd.D[i]) * (z - c(i)) / (c(q) - c(i));
}

// lateral spread: each deposit is smeared over a Gaussian of width sigma = sqrt(<x^2>) (Fermi-Eyges form).
// widths are kept in log bins; bin 0 means sigma < 0.002 cm (no visible spread)
const NS = PAR.widths, SMIN = 0.002, SSTEP = Math.log(30 / SMIN) / (NS - 2);
const SIG = Array.from({ length: NS }, (_, b) => (b ? SMIN * Math.exp((b - 1) * SSTEP) : 0));
const SIG2 = SIG.map(s => s * s);
function erf(x) {  // Abramowitz-Stegun 7.1.26, |error| < 1.5e-7
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-x * x);
  return x < 0 ? -y : y;
}
// dose at depth z, lateral y, for a beam of half-width h: sum over widths of the Gaussian-smeared beam profile
function ddAtY(dd, z, y, h) {
  const j = ddIndex(dd, z), D = dd.D[j], a = Math.abs(y), w = 5 * dd.wide[j], S = dd.sig ?? SIG, n = S.length;
  if (h - a > w) return D;
  if (a - h > w) return 0;
  let f = 0;
  for (let b = 0; b < n; b++) {
    const p = dd.share[j * n + b];
    if (!p) continue;
    f += p * (b ? (erf((h + y) / (Math.SQRT2 * S[b])) + erf((h - y) / (Math.SQRT2 * S[b]))) / 2 : a <= h ? 1 : 0);
  }
  return D * f;
}
