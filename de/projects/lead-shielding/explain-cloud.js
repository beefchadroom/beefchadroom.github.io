// Electrons of energy T0 from one point, all starting forward. They lose energy by the mean stopping power and are turned by
// the elastic scattering on the nuclei: 32 directions, each with its mean depth, the spread of it and the mean square of the
// sideways distance. One frame per energy step, after the path s (cm):
// { s, T, e: collision energy left behind in this step (MeV per electron), g: per direction [share, depth, spread of the depth, sideways spread] }
const CLOUD = { dirs: 32, steps: 72, W: 180, H: 122, Z0: 0.4, span: 1.5 };  // picture: W x H points, 1.5 ranges wide, the start 0.4 ranges from the left
function cloud(m, T0) {
  const Q = CLOUD.dirs, { x: mu } = gaussLegendre(Q), R0 = range(m, T0), rho = MAT[m].rho, ds = R0 / rho / CLOUD.steps;
  // energy after equal steps of the path, from the range
  const energy = r => { let a = 0, b = T0; for (let i = 0; i < 50; i++) { const c = (a + b) / 2; if (range(m, c) < r) a = c; else b = c; } return (a + b) / 2; };
  let n = new Float64Array(Q), z = new Float64Array(Q), zz = new Float64Array(Q), xx = new Float64Array(Q), xu = new Float64Array(Q);
  n[Q - 1] = 1;
  const frames = [];
  let T = T0;
  for (let k = 0; k < CLOUD.steps; k++) {
    const T1 = energy(R0 * (1 - (k + 1) / CLOUD.steps)), Tm = Math.max((T + T1) / 2, T_MIN), sub = 2, h = ds / sub;
    const K = expm(rateAt(m, Tm, Q), h, Q), c1 = Math.exp(-glAt(m, 1, Tm)[1] * h);
    for (let q = 0; q < sub; q++) {
      for (let j = 0; j < Q; j++) {  // straight on by h
        const d = h * mu[j], U = (1 - mu[j] * mu[j]) / 2;
        zz[j] += 2 * d * z[j] + d * d * n[j]; z[j] += d * n[j];
        xx[j] += 2 * h * xu[j] + h * h * U * n[j]; xu[j] += h * U * n[j];
      }
      const turn = (a, f = 1) => { const b = new Float64Array(Q); for (let i = 0; i < Q; i++) if (a[i]) for (let j = 0; j < Q; j++) b[j] += f * a[i] * K[i * Q + j]; return b; };
      n = turn(n); z = turn(z); zz = turn(zz); xx = turn(xx); xu = turn(xu, c1);
    }
    const g = [];
    for (let j = 0; j < Q; j++) if (n[j] > 1e-5) { const zm = z[j] / n[j]; g.push([n[j], zm, Math.sqrt(Math.max(zz[j] / n[j] - zm * zm, 0)), Math.sqrt(xx[j] / n[j])]); }
    frames.push({ s: (k + 1) * ds, T: T1, e: (T - T1) * collisionFraction(m, Tm), g });
    T = T1;
  }
  return frames;
}
// the pictures: per step the electrons (now) and the energy left behind so far (dep), each direction as a Gaussian
function cloudPictures(m, T0) {
  const { W, H, Z0, span, steps } = CLOUD, F = cloud(m, T0), R = F.at(-1).s, k = span / W, soft = 0.012, A = new Float64Array(W), B = new Float64Array(H);
  const now = new Float32Array(W * H * (steps + 1)), dep = new Float32Array(W * H * (steps + 1));
  [{ e: 0, g: [[1, 0, 0, 0]] }, ...F].forEach((f, q) => {
    const o = q * W * H;
    for (const [n, z, sz, sx] of f.g) {
      const a = Math.hypot(sz / R, soft), b = Math.hypot(sx / R, soft);
      for (let i = 0; i < W; i++) A[i] = Math.exp(-0.5 * (((i + 0.5) * k - Z0 - z / R) / a) ** 2) / a;
      for (let j = 0; j < H; j++) B[j] = Math.exp(-0.5 * ((j + 0.5 - H / 2) * k / b) ** 2) / b;
      for (let j = 0; j < H; j++) { const v = n * B[j]; if (v > 1e-9) for (let i = 0; i < W; i++) now[o + j * W + i] += v * A[i]; }
    }
    for (let i = 0; i < W * H; i++) dep[o + i] = (q ? dep[o - W * H + i] : 0) + f.e * now[o + i];
  });
  const last = dep.slice(-W * H).sort();
  return { R, T: [T0, ...F.map(f => f.T)], now, dep, top: last[Math.floor(W * H * 0.995)] };
}
// N single electrons with the cross sections of the simulation: continuous losses below 5 % of T, single Moller collisions and
// bremsstrahlung above; elastic scattering as the angular distribution after a step of the path (Goudsmit-Saunderson 1940).
// Every call draws new, independent electrons. An illustration only, no dose is calculated from it. Returns per electron the
// points [path, depth, sideways] in cm.
const PATHS = {};
function electronPaths(m, T0, N = 20) {
  const L = 150, A = 400, NT = 40, rho = MAT[m].rho, ds = range(m, T0) / rho / CLOUD.steps, tr = tablesRes(m);
  const rnd = Math.random;
  const pick = (c, x, v) => { let a = 0, b = c.length - 1; while (b - a > 1) { const q = (a + b) >> 1; if (c[q] < v) a = q; else b = q; } return x[a] + (x[b] - x[a]) * Math.min(Math.max((v - c[a]) / (c[b] - c[a] || 1), 0), 1); };
  const sums = (x, f) => { const c = [0]; for (let i = 1; i < x.length; i++) c.push(c[i - 1] + (f[i] + f[i - 1]) / 2 * (x[i] - x[i - 1])); return c; };
  const eps = (b, n = 80) => Array.from({ length: n + 1 }, (_, i) => EC * (b / EC) ** (i / n)), eM = eps(0.5), eB = eps(1);
  // per energy: single losses per cm with their distributions, and the scattering moments
  const lT = i => T_MIN * (T0 / T_MIN) ** (i / NT), tab = (PATHS[m + "|" + T0] ??= Array.from({ length: NT + 1 }, (_, i) => {
    const T = lT(i), M = sums(eM, eM.map(e => mollerDiff(T, e))), k = eB.map(e => (e < 1 ? bremShape(m, T, e * T) : 0)), B = sums(eB, k.map((v, q) => v / eB[q])), energy = sums(eB, k).at(-1);
    return { M, B, col: rho * NA * MAT[m].ZA * M.at(-1), rad: rho * sRad(m, T) * (1 - softRad(m, T)) * B.at(-1) / (energy * T), G: glMoments(m, T, L) };
  }));
  const near = T => { const x = Math.min(Math.max(Math.log(T / T_MIN) / Math.log(T0 / T_MIN) * NT, 0), NT); return x; };
  const soft = (T, h) => { const r = onGrid(tr.R, T) - h * rho; if (r <= tr.R[0]) return 0; let a = T_MIN, b = T; for (let i = 0; i < 40; i++) { const c = (a + b) / 2; if (onGrid(tr.R, c) < r) a = c; else b = c; } return (a + b) / 2; };
  const angle = Array.from({ length: A + 1 }, (_, i) => Math.PI * (i / A) ** 2), cos = angle.map(Math.cos);
  const turn = (e, g) => {  // by an angle with the cosine g, any azimuth
    const f = 2 * Math.PI * rnd(), [a, b, c] = e.u, w = Math.hypot(b, c), q = Math.sqrt(Math.max(1 - g * g, 0)), y = q * Math.cos(f), z = q * Math.sin(f);
    const u = w < 1e-9 ? [Math.sign(a) * g, y, z] : [a * g - w * y, b * g + (a * b * y - c * z) / w, c * g + (a * c * y + b * z) / w], r = Math.hypot(...u);
    e.u = u.map(x => x / r);
  };
  const go = (e, h) => {  // along the path h, with the single losses on the way
    while (h > 1e-12 && e.T > 0) {
      const q = tab[Math.round(near(e.T))], d = -Math.log(1 - rnd()) / (q.col + q.rad), hit = d < h, end = (onGrid(tr.R, e.T) - tr.R[0]) / rho, l = Math.min(d, h, end);
      e.x = e.x.map((x, j) => x + l * e.u[j]); e.s += l; h -= l; e.T = l === end ? 0 : soft(e.T, l);
      if (hit && e.T > 0) {
        if (rnd() * (q.col + q.rad) < q.col) { const v = 1 - pick(q.M, eM, rnd() * q.M.at(-1)), T = e.T; e.T = v * T; turn(e, Math.sqrt(v * (T + 2 * ME) / (v * T + 2 * ME))); }
        else e.T *= 1 - pick(q.B, eB, rnd() * q.B.at(-1));
        if (e.T < T_MIN) e.T = 0;
      }
      if (hit || !e.T) e.way.push([e.s, e.x[0], e.x[1]]);
    }
  };
  const all = Array.from({ length: N }, () => ({ T: T0, s: 0, x: [0, 0, 0], u: [1, 0, 0], way: [[0, 0, 0]] }));  // first component: depth
  for (let k = 0; k < 4 * CLOUD.steps && all.some(e => e.T); k++) {
    all.forEach(e => {
      if (!e.T) return;
      const h = Math.min(ds, (onGrid(tr.R, e.T) - tr.R[0]) / rho), x = near(Math.max(soft(e.T, h / 2), T_MIN)), i = Math.min(Math.floor(x), NT - 1), w = x - i, a = tab[i].G, b = tab[i + 1].G;
      const f = new Float64Array(A + 1).fill(0.5);
      for (let l = 1, p0 = null, p1 = null; l <= L; l++) {
        const c = (l + 0.5) * Math.exp(-(a[l] ** (1 - w)) * b[l] ** w * h);
        if (c < 1e-7) break;
        if (l === 1) { p0 = new Float64Array(A + 1).fill(1); p1 = Float64Array.from(cos); } else for (let q = 0; q <= A; q++) { const p = ((2 * l - 1) * cos[q] * p1[q] - (l - 1) * p0[q]) / l; p0[q] = p1[q]; p1[q] = p; }
        for (let q = 0; q <= A; q++) f[q] += c * p1[q];
      }
      const cum = sums(angle, Array.from(f, (v, q) => Math.max(v, 0) * Math.sin(angle[q]))), part = h * rnd();
      go(e, part);  // turned somewhere within the step
      if (e.T) turn(e, Math.cos(pick(cum, angle, rnd() * cum[A])));
      go(e, h - part);
      if (e.T) e.way.push([e.s, e.x[0], e.x[1]]);
    });
  }
  return all.map(e => e.way);
}
