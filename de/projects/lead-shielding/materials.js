// Materials of the simulation. Add a new material as one more entry with the same attributes.
//   name       label shown on the page
//   colour     display colour [r, g, b]; drawn pale under the dose colours
//   rho        density, g/cm3
//   ZA         <Z/A>, mol/g (electrons per gram / N_A)
//   I          mean excitation energy, eV (stopping power)
//   comp       composition, mass fractions by element symbol
//   mu, men    mass attenuation and mass energy-absorption coefficient, cm2/g, by photon energy in MeV
//   compton, pair, photo   mass coefficients per interaction, cm2/g (pair: nuclear + electron field), NIST XCOM
//   xs         photoelectric, pair and energy-absorption coefficients on an energy grid (NIST, as above), for scattered photons
//   B          binding energy of the K shell, MeV (photoelectron energy E - B)
//   stern      density-effect parameters of Sternheimer (C, x0, x1, a, m) for the electron stopping power
//   srad       radiative stopping power, MeV cm2/g, by electron energy in MeV (NIST ESTAR: Seltzer and Berger)
//   sources    where the numbers come from
const MATERIALS = {
  water: {
    name: "water",
    colour: [110, 170, 225],
    rho: 1.0,
    ZA: 0.55508,
    I: 75.0,
    comp: { H: 0.111894, O: 0.888106 },
    mu: { 6: 0.02770, 10: 0.02219, 15: 0.01941 },
    men: { 6: 0.01806, 10: 0.01566, 15: 0.01441 },
    compton: { 6: 0.02454, 10: 0.0171, 15: 0.01266 },
    pair: { 6: 0.003155, 10: 0.00509, 15: 0.006755 },
    photo: { 6: 2.484e-7, 10: 1.386e-7, 15: 8.906e-8 },
    xs: {  // the same coefficients for scattered photons of energy E (MeV); Compton from Klein-Nishina
      E: [0.03, 0.04, 0.05, 0.06, 0.08, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1, 1.25, 1.5, 2, 3, 4, 5, 6, 8, 10, 15, 20],
      bound: [0.916, 0.944, 0.961, 0.970, 0.981, 0.987, 0.994, 0.996, 0.998, 0.999, 1.000, 1.000, 1.000, 1.000, 1.000, 1.000, 1.000, 1.000, 1.000, 1.000, 1.000, 1.000, 1.000, 1.000, 1.000],  // Compton: bound / free electrons (XCOM / Klein-Nishina)
      photo: [0.1458, 0.0568, 0.02725, 0.01493, 0.00577, 0.002763, 0.0007308, 0.0002887, 8.16e-5, 3.493e-5, 1.883e-5, 1.173e-5, 5.92e-6, 3.681e-6, 2.329e-6, 1.69e-6, 1.063e-6, 5.937e-7, 4.075e-7, 3.09e-7, 2.484e-7, 1.78e-7, 1.386e-7, 8.906e-8, 6.555e-8],
      pair: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1.777e-5, 9.82e-5, 0.0003908, 0.00113, 0.001867, 0.002541, 0.003156, 0.004211, 0.00509, 0.006754, 0.007974],
      men: [0.1557, 0.06947, 0.04223, 0.0319, 0.02597, 0.02546, 0.02764, 0.02967, 0.03192, 0.03279, 0.03299, 0.03284, 0.03206, 0.03103, 0.02965, 0.02833, 0.02608, 0.02281, 0.02066, 0.01915, 0.01806, 0.01658, 0.01566, 0.01441, 0.01382],
    },
    B: 0.000532,
    stern: { C: 3.5017, x0: 0.2400, x1: 2.8004, a: 0.09116, m: 3.4773 },
  srad: { T: [0.01, 0.02, 0.05, 0.1, 0.2, 0.3, 0.5, 0.7, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12.5, 15, 20],
            S: [0.003898, 0.003963, 0.004031, 0.004228, 0.004801, 0.005514, 0.007257, 0.009313, 0.0128, 0.01942, 0.02678, 0.04299, 0.06058, 0.07917, 0.09854, 0.1391, 0.1814, 0.2362, 0.2926, 0.4086] },
    sources: ["https://physics.nist.gov/PhysRefData/XrayMassCoef/ComTab/water.html",
              "https://physics.nist.gov/PhysRefData/Star/Text/ESTAR.html"],
  },
  lead: {
    name: "lead",
    colour: [95, 100, 110],
    rho: 11.35,
    ZA: 0.39575,
    I: 823.0,
    comp: { Pb: 1.0 },
    mu: { 6: 0.04391, 10: 0.04972, 15: 0.05658 },
    men: { 6: 0.02744, 10: 0.03181, 15: 0.03478 },
    compton: { 6: 0.01749, 10: 0.01219, 15: 0.009022 },
    pair: { 6: 0.02535, 10: 0.03698, 15: 0.04722 },
    photo: { 6: 0.0009894, 10: 0.0005203, 15: 0.0003229 },
    xs: {  // the same coefficients for scattered photons of energy E (MeV); Compton from Klein-Nishina
      E: [0.03, 0.04, 0.05, 0.06, 0.08, 0.088, 0.0881, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1, 1.25, 1.5, 2, 3, 4, 5, 6, 8, 10, 15, 20],
      bound: [0.578, 0.654, 0.708, 0.749, 0.805, 0.822, 0.822, 0.843, 0.897, 0.926, 0.954, 0.969, 0.977, 0.982, 0.989, 0.992, 0.995, 0.997, 0.998, 1.000, 1.000, 1.000, 1.000, 1.000, 1.000, 1.000, 1.000],  // Compton: bound / free electrons (XCOM / Klein-Nishina)
      photo: [28.86, 13.35, 7.292, 4.432, 2.012, 1.547, 7.299, 5.237, 1.815, 0.8464, 0.293, 0.1417, 0.08257, 0.05406, 0.02871, 0.0181, 0.01168, 0.008321, 0.005034, 0.002631, 0.001723, 0.001263, 0.0009894, 0.0006845, 0.0005203, 0.0003229, 0.0002334],
      pair: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.0003781, 0.001806, 0.00545, 0.01193, 0.01716, 0.02156, 0.02535, 0.03171, 0.03698, 0.04722, 0.05457],
      men: [25.36, 12.11, 6.74, 4.149, 1.916, 1.482, 2.158, 1.976, 1.056, 0.587, 0.2455, 0.137, 0.09128, 0.06819, 0.04644, 0.03654, 0.02988, 0.0264, 0.0236, 0.02322, 0.02449, 0.026, 0.02744, 0.02989, 0.03181, 0.03478, 0.03595],
    },
    B: 0.088005,
    stern: { C: 6.2018, x0: 0.3776, x1: 3.8073, a: 0.09359, m: 3.1608 },
  srad: { T: [0.01, 0.02, 0.05, 0.1, 0.2, 0.3, 0.5, 0.7, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12.5, 15, 20],
            S: [0.02045, 0.02693, 0.03613, 0.04454, 0.05555, 0.0646, 0.08228, 0.1005, 0.129, 0.1792, 0.2319, 0.3427, 0.4582, 0.5773, 0.6991, 0.9495, 1.206, 1.535, 1.87, 2.554] },
    fluo: { p: 0.76, E: 0.077 },  // K X-rays: photons per photoelectric event (share of the K shell 0.79 x yield 0.96), mean energy in MeV
    // nuclear photoeffect (gamma, n): giant resonance of natural lead as a Lorentzian, energy E and width G in MeV, strength in
    // units of the sum rule 60 N Z / A mb MeV (Ahrens 1985 in Plujko et al., arXiv:1804.04445), threshold in MeV
    gdr: { E: 13.48, G: 3.99, s: 1.341, min: 7.4, Z: 82, A: 207.2 },
    sources: ["https://physics.nist.gov/PhysRefData/XrayMassCoef/ElemTab/z82.html",
              "https://physics.nist.gov/PhysRefData/Star/Text/ESTAR.html"],
  },
};
