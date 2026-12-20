// 1D slab: water a, middle b (lead, gap or water), water c. P at the end.
// NIST X-Ray Mass Attenuation Coefficients (SRD 126): mu/rho, mu_en/rho in cm2/g.
const MAT = {
  water: { rho: 1.0, mu: { 6: 0.02770, 10: 0.02219, 15: 0.01941 }, men: { 6: 0.01806, 10: 0.01566, 15: 0.01441 } },
  lead: { rho: 11.35, mu: { 6: 0.04391, 10: 0.04972, 15: 0.05658 }, men: { 6: 0.02744, 10: 0.03181, 15: 0.03478 } },
};
const PGY = 1.602176634e-10 * 1e12; // MeV/g -> pGy
const LMAX = 40;
const S = { E: 15, d: [10, 1, 1], mid: "lead", primary: true };

const $ = id => document.getElementById(id);
const bar = $("bar"), heat = $("heat"), tip = $("tip");

function stack(mid = S.mid) {
  return [["water", S.d[0]], [mid === "gap" ? null : mid, S.d[1]], ["water", S.d[2]]];
}

// Dose to the local medium per incident fluence at depth z (pGy cm2).
function dose(z, st = stack()) {
  if (!S.primary) return 0;
  let path = 0, top = 0, here = null;
  for (const [m, t] of st) {
    const x = Math.min(Math.max(z - top, 0), t);
    if (m) path += MAT[m].rho * MAT[m].mu[S.E] * x;
    if (z >= top && z <= top + t && t > 0) here = m;
    top += t;
  }
  return here ? Math.exp(-path) * S.E * MAT[here].men[S.E] * PGY : NaN;
}

const STOPS = [[68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37]];
function colour(f) {
  f = Math.min(Math.max(f, 0), 1) * (STOPS.length - 1);
  const i = Math.min(Math.floor(f), STOPS.length - 2), t = f - i;
  return STOPS[i].map((v, k) => Math.round(v + t * (STOPS[i + 1][k] - v)));
}

const total = () => S.d[0] + S.d[1] + S.d[2];
const xOf = z => z / LMAX * bar.clientWidth;
const zOf = x => x / bar.clientWidth * LMAX;

function draw() {
  const w = bar.clientWidth, h = bar.clientHeight, dpr = devicePixelRatio || 1;
  heat.width = w * dpr; heat.height = h * dpr;
  const g = heat.getContext("2d"), n = heat.width;
  const zs = Array.from({ length: n }, (_, i) => (i + 0.5) / n * LMAX);
  const ds = zs.map(z => (z <= total() ? dose(z) : NaN));
  const max = Math.max(...ds.filter(Number.isFinite), 1e-30);
  ds.forEach((d, i) => {
    if (!Number.isFinite(d)) return;
    const [r, gg, b] = colour(d / max);
    g.fillStyle = `rgb(${r},${gg},${b})`;
    g.fillRect(i, 0, 1, heat.height);
  });
  // colour bar
  const cb = $("cbar"); cb.width = 200; cb.height = 10;
  const cg = cb.getContext("2d");
  for (let i = 0; i < 200; i++) { const [r, gg, b] = colour(i / 199); cg.fillStyle = `rgb(${r},${gg},${b})`; cg.fillRect(i, 0, 1, 10); }
  $("smax").textContent = S.primary ? max.toFixed(1) : "0";

  // segments, handles, P
  const names = ["water", S.mid, "water"];
  let top = 0, html = "";
  S.d.forEach((t, i) => {
    html += `<div class="segl ${names[i] === "lead" ? "lead" : ""}" style="left:${xOf(top)}px;width:${xOf(t)}px">${xOf(t) > 40 ? `${names[i]} ${t.toFixed(1)}` : ""}</div>`;
    top += t;
    bar.querySelector(`.handle[data-i="${i}"]`).style.left = `${xOf(top)}px`;
  });
  html += `<div class="p" style="left:${xOf(top)}px">P</div>`;
  $("segs").innerHTML = html;

  $("axis").innerHTML = [0, 10, 20, 30, 40].map(z => `<span style="left:${xOf(z)}px">${z} cm</span>`).join("");
  ["a", "b", "c"].forEach((k, i) => { if (document.activeElement !== $(k)) $(k).value = S.d[i].toFixed(1); });
  $("mname").textContent = S.mid;

  const dp = dose(total());
  $("dp").textContent = S.primary ? dp.toFixed(2) : "0";
  if (S.mid === "lead" && S.primary) {
    const gap = dose(total(), stack("gap")), wat = dose(total(), stack("water"));
    $("cmp").textContent = `gap ${gap.toFixed(2)} (×${(dp / gap).toFixed(3)}) · water ${wat.toFixed(2)} (×${(dp / wat).toFixed(3)})`;
  } else $("cmp").textContent = "";
  document.querySelectorAll("#energy button").forEach(b => b.classList.toggle("on", +b.dataset.e === S.E));
  document.querySelectorAll("#middle button").forEach(b => b.classList.toggle("on", b.dataset.m === S.mid));
}

// dragging a boundary changes the layer to its left; layers behind it move along
bar.querySelectorAll(".handle").forEach(hd => {
  hd.addEventListener("pointerdown", ev => {
    const i = +hd.dataset.i;
    hd.setPointerCapture(ev.pointerId);
    hd.classList.add("drag");
    const move = e => {
      const left = S.d.slice(0, i).reduce((s, t) => s + t, 0);
      const rest = S.d.slice(i + 1).reduce((s, t) => s + t, 0);
      const z = zOf(e.clientX - bar.getBoundingClientRect().left);
      S.d[i] = Math.round(Math.min(Math.max(z - left, 0), LMAX - left - rest) * 10) / 10;
      draw();
    };
    hd.addEventListener("pointermove", move);
    hd.addEventListener("pointerup", () => { hd.removeEventListener("pointermove", move); hd.classList.remove("drag"); }, { once: true });
  });
});

bar.addEventListener("pointermove", e => {
  const x = e.clientX - bar.getBoundingClientRect().left, z = zOf(x);
  const d = z <= total() ? dose(z) : NaN;
  tip.hidden = false;
  tip.style.left = `${x}px`;
  tip.textContent = Number.isFinite(d) ? `${z.toFixed(1)} cm · ${d.toFixed(2)}` : `${z.toFixed(1)} cm`;
});
bar.addEventListener("pointerleave", () => (tip.hidden = true));

["a", "b", "c"].forEach((k, i) => $(k).addEventListener("input", () => {
  const v = parseFloat($(k).value);
  if (Number.isFinite(v) && v >= 0) { S.d[i] = v; draw(); }
}));
$("energy").addEventListener("click", e => { if (e.target.dataset.e) { S.E = +e.target.dataset.e; draw(); } });
$("middle").addEventListener("click", e => { if (e.target.dataset.m) { S.mid = e.target.dataset.m; draw(); } });
$("primary").addEventListener("change", e => { S.primary = e.target.checked; draw(); });
addEventListener("resize", draw);
draw();
