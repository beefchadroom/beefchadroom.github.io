// Materials of the simulation. Add a new material as one more entry with the same attributes.
//   name       label shown on the page
//   colour     display colour [r, g, b]; drawn pale under the dose colours
//   rho        density, g/cm3
//   ZA         <Z/A>, mol/g (electrons per gram / N_A)
//   I          mean excitation energy, eV (stopping power)
//   comp       composition, mass fractions by element symbol
//   mu, men    mass attenuation and mass energy-absorption coefficient, cm2/g, by photon energy in MeV
//   compton, pair, photo   mass coefficients per interaction, cm2/g (pair: nuclear + electron field), NIST XCOM
//   B          binding energy of the K shell, MeV (photoelectron energy E - B)
//   stern      density-effect parameters of Sternheimer (C, x0, x1, a, m) for the electron stopping power
//   Zrad       effective Z for the radiative stopping power, S_rad/S_col = Zrad T / 800 MeV (Attix)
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
    B: 0.000532,
    stern: { C: 3.5017, x0: 0.2400, x1: 2.8004, a: 0.09116, m: 3.4773 },
    Zrad: 7.4,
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
    B: 0.088005,
    stern: { C: 6.2018, x0: 0.3776, x1: 3.8073, a: 0.09359, m: 3.1608 },
    Zrad: 82,
    sources: ["https://physics.nist.gov/PhysRefData/XrayMassCoef/ElemTab/z82.html",
              "https://physics.nist.gov/PhysRefData/Star/Text/ESTAR.html"],
  },
};
