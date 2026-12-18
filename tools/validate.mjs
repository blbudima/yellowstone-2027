// Checks the trip data before it's sealed or built, so a refresh can't ship a broken page.
const fail = (m) => { throw new Error("trip data: " + m); };
const TIME = /^\d\d:\d\d$/;
export function validate(d) {
  for (const k of ["asOf", "asOfLabel", "title", "dates", "travelers", "groups", "airports", "flights", "cars", "combos", "lodgingTotal", "stays", "places", "routes", "days", "rules", "bagFees", "gas", "base", "outDate", "homeDate", "outLabel", "homeLabel", "firstStop"]) if (d[k] == null) fail("missing " + k);
  const groups = Object.keys(d.groups);
  d.travelers.forEach((t) => { if (!groups.includes(t.group)) fail(t.id + " has unknown group " + t.group); });
  d.flights.forEach((f, i) => {
    const w = `flight #${i} ${f.from}-${f.to}`;
    if (!d.airports[f.from] || !d.airports[f.to]) fail(w + ": unknown airport");
    if (![d.outDate, d.homeDate].includes(f.date)) fail(w + ": date must be outDate or homeDate");
    if (typeof f.fare !== "number") fail(w + ": fare must be a number");
    if (![true, false, null].includes(f.fits)) fail(w + ": fits must be true, false or null");
    for (const k of ["dep", "arr", "leaveBy"]) if (f[k] != null && !TIME.test(f[k])) fail(w + ": " + k + " must look like 13:05");
    if (f.fits === false && !f.why) fail(w + ": a flight that doesn't fit needs a why");
    if (f.stops == null) fail(w + ": stops missing");
  });
  for (const [k, c] of Object.entries(d.cars)) {
    if (!/^[A-Z]{3}-[A-Z]{3}$/.test(k)) fail("car key " + k);
    if (typeof c.pick?.price !== "number") fail("car " + k + " needs pick.price");
  }
  d.combos.forEach((c) => { const [a, b] = c.key.split("-"); if (!d.airports[a] || !d.airports[b]) fail("combo " + c.key + " has unknown airport"); });
  if (d.recommendation && !d.combos.some((c) => c.key === d.recommendation.key)) fail("recommendation key not in combos");
  const sum = d.stays.reduce((s, x) => s + x.price, 0);
  if (Math.abs(sum - d.lodgingTotal) > 0.01) fail(`lodgingTotal ${d.lodgingTotal} doesn't match the stays (${sum.toFixed(2)})`);
  // things that must never be on the site, even behind the password
  const text = JSON.stringify(d);
  const banned = [/\b\d{8}\b/, /H-[A-Z0-9]{8,}/, /\bR\d{6,}\b/, /[\w.+-]+@[\w-]+\.[\w.]+/, /\(\d{3}\)\s?\d{3}-\d{4}|\b\d{3}-\d{3}-\d{4}\b/, /venture x|amex|visa|mastercard|miles used|\bpoints\b/i, /confirmation (number|#)|itinerary \d/i];
  for (const re of banned) { const m = text.match(re); if (m) fail("looks private, keep it off the site: " + m[0]); }
  return true;
}
