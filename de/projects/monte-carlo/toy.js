// Electrons with elastic scattering and mean energy loss only, for the chapter on condensed histories: the same physics
// followed collision by collision or in steps. Uses the tables of mc-data.js. One electron: list of points [path, depth, x] and
// number of events.
function electronToy(m, T0, rnd, { mode = "single", f = 0.1, tmin = 0.05, points = true, sparse = 1 } = {}) {
  const M = TAB.mat[m], Q = M.e, Z = { water: 8, lead: 82 }[m], { L0, h } = TAB;  // screening of oxygen (water) or lead
  const val = (t, T) => { const q = Math.min(Math.max((Math.log(T) - L0) / h, 0), MCD.N - 1e-6), i = q | 0; return t[2 * i] + (q - i) * t[2 * i + 1]; };
  const loss = T => val(Q.L, T) + val(Q.R, T) + val(Q.M, T) * 0.147 * T + val(Q.B, T) * 0.22 * T;  // mean losses: the single events of the tables included with their average
  const G1 = T => val(Q.G1, T), eta = T => { const t = T / MEC, b2 = 1 - 1 / (t + 1) ** 2, az = Z / 137.036; return 0.25 * (Math.cbrt(Z) / 137.036 / 0.885) ** 2 / (t * (t + 2)) * (1.13 + 3.76 * az * az / b2); };
  let T = T0, x = 0, y = 0, z = 0, u = 0, v = 0, w = 1, s = 0, n = 0; const way = [[0, 0, 0]];
  const turn = mu => {
    let p, q, r; do { p = 2 * rnd() - 1; q = rnd(); r = p * p + q * q; } while (r > 1);
    const cp = (p * p - q * q) / r, sp = 2 * p * q / r, ct = 1 - 2 * mu, st = 2 * Math.sqrt(Math.max(mu * (1 - mu), 0)), k2 = u * u + v * v, a = u, b = v, c = w;
    if (k2 < 1e-18) { u = st * cp; v = st * sp; w = c > 0 ? ct : -ct; return; }
    const k = Math.sqrt(k2), g = st / k; u = a * ct + g * (a * c * cp - b * sp); v = b * ct + g * (b * c * cp + a * sp); w = c * ct - k * st * cp; const e = (3 - (u * u + v * v + w * w)) / 2; u *= e; v *= e; w *= e;
  };
  const go = d => { x += d * u; y += d * v; z += d * w; s += d; };
  let A = 0, K = 0, S = 0, tot = 0, g2 = 3, next = T;  // slowly varying quantities, renewed every 0.5 % of the energy
  const renew = () => { A = eta(T); const l = Math.log((1 + A) / A), e1 = 2 * (l - 1 / (1 + A)), e2 = 6 * ((1 + 2 * A) * l - 2); K = G1(T) / e1; g2 = e2 / e1; tot = K / (A * (1 + A)); S = loss(T); next = T * 0.995; };
  renew();
  if (mode === "single") while (T > tmin) {
    const d = -Math.log(rnd()) / tot; go(d); T -= d * S; n++; if (T < next) renew();
    const r = rnd(); turn(A * r / (1 + A - r)); if (points && n % sparse === 0) way.push([s, z, x]);
  } else while (T > tmin) {
    renew(); let dT = f * T; if (T - dT < tmin) dT = T - tmin + 1e-9; T -= dT / 2; renew(); T -= dT / 2;  // cross sections at the mean energy of the step
    const d = dT / S, m1 = (1 - Math.exp(-d * G1(T + dT / 2))) / 2, m2 = m1 - (1 - Math.exp(-d * g2 * G1(T + dT / 2))) / 6, q = (2 * m1 - 3 * m2) / (1 - 2 * m1), k = 1 + q - 2 * m1, mu = rnd() < k ? q * rnd() : q + (1 - q) * rnd(), part = mode === "hinge" ? d * rnd() : d;
    go(part); if (points) way.push([s, z, x]); turn(mu); if (part < d) { go(d - part); if (points) way.push([s, z, x]); } n++;
  }
  way.push([s, z, x]);
  return { way, n, z, r2: x * x + y * y, s };
}
