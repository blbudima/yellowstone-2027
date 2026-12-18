/* Trip site app. All trip content comes from window.TRIP (the decrypted data file).
   No names, prices or places are written in this file. */
(function () {
  "use strict";
  const D = window.TRIP;
  const $ = (s, el) => (el || document).querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n, cents) => "$" + Number(n).toLocaleString("en-US", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
  const hm = (min) => (min == null ? "?" : Math.floor(min / 60) + "h" + String(Math.round(min % 60)).padStart(2, "0"));
  const toMin = (t) => { if (!t) return null; const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  const clock = (min) => { if (min == null) return "?"; min = ((Math.round(min) % 1440) + 1440) % 1440; let h = Math.floor(min / 60), m = min % 60; const ap = h >= 12 ? "PM" : "AM"; h = h % 12 || 12; return h + ":" + String(m).padStart(2, "0") + " " + ap; };
  const round15 = (min) => Math.round(min / 15) * 15;
  const photoUrl = (file, w) => "https://commons.wikimedia.org/wiki/Special:FilePath/" + encodeURIComponent(file) + "?width=" + (w || 640);
  const photoPage = (file) => "https://commons.wikimedia.org/wiki/File:" + encodeURIComponent(file);
  const A = D.airports;
  const store = { get(k, d) { try { const v = localStorage.getItem("ys27_ui_" + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem("ys27_ui_" + k, JSON.stringify(v)); } catch (e) {} } };

  /* ---------------- state ---------------- */
  const groupIds = Object.keys(D.groups);
  const S = {
    tab: store.get("tab", "plans"),
    person: store.get("person", "all"),
    sort: store.get("sort", "group"),
    homes: {},
    open: null,
    hover: null,
  };
  groupIds.forEach((g) => { const saved = store.get("homes_" + g, null); S.homes[g] = new Set(saved && saved.length ? saved : D.groups[g].airports); });
  const travelers = D.travelers;
  const n = travelers.length;
  const byId = Object.fromEntries(travelers.map((t) => [t.id, t]));

  /* ---------------- pricing ---------------- */
  const bag = (airline) => D.bagFees[airline] || 45;
  const eff = (f) => f.fare + (f.carryOn ? 0 : bag(f.airline));
  function homeOk(g, code) {
    const ap = A[code]; if (!ap || ap.home !== g) return false;
    if (ap.anyOf) return ap.anyOf.some((c) => S.homes[g].has(c));
    return S.homes[g].has(code);
  }
  function options(date, g, airport, dir, allowConn) {
    return D.flights.filter((f) => f.date === date && (dir === "out" ? f.to === airport && homeOk(g, f.from) : f.from === airport && homeOk(g, f.to)) && (allowConn ? true : f.stops === 0));
  }
  function pick(list) {
    const ok = list.filter((f) => f.fits === true).sort((a, b) => eff(a) - eff(b));
    if (ok.length) return { f: ok[0], sure: true };
    const maybe = list.filter((f) => f.fits === null).sort((a, b) => eff(a) - eff(b));
    if (maybe.length) return { f: maybe[0], sure: false };
    return null;
  }
  const OUT = D.outDate, HOME = D.homeDate;

  function compute(combo) {
    const [a, b] = combo.key.split("-");
    const conn = !!combo.connections;
    const r = { combo, a, b, conn, legs: {}, missing: [], flags: [], unsure: [] };
    for (const g of groupIds) {
      const o = pick(options(OUT, g, a, "out", conn));
      const h = pick(options(HOME, g, b, "home", conn));
      if (!o) r.missing.push("No " + (conn ? "" : "nonstop ") + "flight for " + D.groups[g].label + " into " + A[a].name + " from the airports picked above.");
      if (!h) r.missing.push("No " + (conn ? "" : "nonstop ") + "flight for " + D.groups[g].label + " home from " + A[b].name + " to the airports picked above.");
      r.legs[g] = { out: o, home: h };
      [o, h].forEach((p) => { if (p && !p.sure) r.unsure.push(D.groups[g].label + ": " + (p.f.why || "time not confirmed")); });
    }
    const car = D.cars[combo.key];
    if (!car) r.missing.push("No rental car priced for " + A[a].name + " to " + A[b].name + " yet.");
    r.car = car;
    if (r.missing.length) return r;
    r.priced = true;
    const shared = D.lodgingTotal + car.pick.price;
    r.shared = shared;
    r.per = {};
    let group = 0;
    for (const t of travelers) {
      const L = r.legs[t.group];
      const fl = eff(L.out.f) + eff(L.home.f);
      const bagFee = t.checksBag ? bag(L.home.f.airline) : 0;
      const tot = fl + bagFee + shared / n;
      r.per[t.id] = { flights: fl, bag: bagFee, share: shared / n, total: tot };
      group += tot;
    }
    r.group = group;
    // driving
    const inD = A[a].toFirst, outD = A[b].fromBase;
    r.drive1 = inD ? inD.min : null; r.drive2 = outD ? outD.min : null;
    r.miles = inD && outD ? inD.miles + outD.miles : null;
    r.driveTotal = r.drive1 != null && r.drive2 != null ? r.drive1 + r.drive2 : null;
    r.gas = combo.gas != null ? combo.gas : r.miles ? (r.miles / (car.pick.mpg || 27)) * D.gas.price : null;
    // last day: when we leave the last stay
    const shuttle = car.pick.shuttleMin || 0;
    let leave = Infinity;
    for (const g of groupIds) {
      const f = r.legs[g].home.f;
      let lb = toMin(f.leaveBy);
      if (lb == null && f.dep && outD) lb = toMin(f.dep) - 120 - outD.min - (outD.min > 180 ? 45 : 0);
      if (lb != null) leave = Math.min(leave, lb);
    }
    r.leave = leave === Infinity ? null : Math.floor((leave - shuttle) / 5) * 5;
    if (r.leave != null && r.leave < 7 * 60) r.flags.push("We'd have to leave " + D.base.name + " before 7 AM.");
    // day one: when we reach the first stay
    let last = -Infinity, arrKnown = true;
    for (const g of groupIds) { const t = toMin(r.legs[g].out.f.arr); if (t == null) arrKnown = false; else last = Math.max(last, t); }
    r.firstAt = arrKnown && inD ? round15(last + 30 + shuttle + inD.min + (A[a].dayOneStopMin || 0)) : null;
    r.lastLand = arrKnown ? last : null;
    // flags from the picked flights and car
    for (const g of groupIds) for (const k of ["out", "home"]) (r.legs[g][k].f.flags || []).forEach((x) => r.flags.push(x));
    (car.pick.flags || []).forEach((x) => r.flags.push(x));
    if (car.partial) r.partial = true;
    return r;
  }

  function allPlans() {
    const rows = D.combos.map(compute);
    const priced = rows.filter((r) => r.priced && !r.conn && !r.partial);
    const rough = rows.filter((r) => r.priced && !r.conn && r.partial);
    const conn = rows.filter((r) => r.priced && r.conn);
    const notPriced = rows.filter((r) => !r.priced);
    const keyFn = {
      group: (r) => r.group,
      person: (r) => (S.person !== "all" ? r.per[S.person].total : r.group),
      drive: (r) => (r.driveTotal == null ? 1e9 : r.driveTotal),
      leave: (r) => -(r.leave == null ? -1e9 : r.leave),
    }[S.sort] || ((r) => r.group);
    priced.sort((x, y) => keyFn(x) - keyFn(y) || x.group - y.group);
    const cheapest = priced.length ? Math.min(...priced.map((r) => r.group)) : 0;
    return { priced, conn, rough, notPriced, cheapest };
  }

  /* ---------------- scale bar (driving) ---------------- */
  function scaleBar(min, label) {
    if (min == null) return '<span class="scale"><span class="num">?</span> ' + esc(label) + "</span>";
    const pxPerHour = 13, hours = min / 60, w = Math.max(4, Math.round(hours * pxPerHour));
    let segs = "";
    for (let i = 0; i < Math.ceil(hours); i++) {
      const x = i * pxPerHour, sw = Math.min(pxPerHour, w - x);
      if (sw <= 0) break;
      segs += '<rect x="' + x + '" y="1" width="' + sw + '" height="6" fill="' + (i % 2 ? "#fff" : "#9c5a2c") + '"/>';
    }
    const svg = '<svg width="' + (w + 2) + '" height="8" viewBox="-1 0 ' + (w + 2) + ' 8" aria-hidden="true">' + segs + '<rect x="0" y="1" width="' + w + '" height="6" fill="none" stroke="#9c5a2c" stroke-width="1"/></svg>';
    return '<span class="scale" title="' + esc(label + ": " + hm(min)) + '">' + svg + '<span class="num">' + hm(min) + "</span> " + esc(label) + "</span>";
  }

  /* ---------------- views ---------------- */
  function personLine(r) {
    const groupsOut = [];
    const seen = new Set();
    // one line per group, with anyone who checks a bag shown on their own
    for (const g of groupIds) {
      const members = travelers.filter((t) => t.group === g);
      const plain = members.filter((t) => !t.checksBag);
      const bagger = members.filter((t) => t.checksBag);
      if (plain.length) groupsOut.push({ ids: plain.map((t) => t.id), label: plain.map((t) => t.name).join(", ").replace(/, ([^,]*)$/, " or $1"), val: r.per[plain[0].id].total });
      bagger.forEach((t) => groupsOut.push({ ids: [t.id], label: t.name + " (with bag)", val: r.per[t.id].total }));
    }
    return groupsOut.map((x) => '<span class="' + (x.ids.includes(S.person) ? "me" : "") + '">' + esc(x.label) + " <b>" + money(x.val) + "</b></span>").join("");
  }

  function planCard(r, i, mode, unranked) {
    const isPick = D.recommendation && r.combo.key === D.recommendation.key && !r.conn;
    const open = S.open === r.combo.key;
    const diff = r.group - mode.cheapest;
    const head =
      '<button class="plan-h" aria-expanded="' + open + '" data-key="' + r.combo.key + '">' +
      '<span class="rank">' + (r.conn || unranked ? "" : i + 1) + "</span>" +
      "<span><span class=\"pname\">" + esc(r.combo.name) + "</span>" +
      (isPick ? '<span class="badge">Our pick</span>' : "") +
      (r.conn ? '<span class="badge conn">Connections, not nonstop</span>' : "") +
      (r.partial ? '<span class="badge part">Not fully priced</span>' : "") +
      '<span class="route">Fly into ' + esc(A[r.a].name) + ", home from " + esc(A[r.b].name) + "</span></span>" +
      '<span class="total"><b>' + money(r.group) + "</b><span>group total</span>" +
      (!r.conn && !unranked && diff > 0.5 ? '<span class="diff">+' + money(diff) + " vs cheapest</span>" : !r.conn && !unranked ? '<span class="diff">Cheapest</span>' : "") + "</span>" +
      '<span class="people">' + personLine(r) + "</span>" +
      '<span class="drive">' + scaleBar(r.drive1, "day one") + scaleBar(r.drive2, "last day") +
      '<span class="leave">Leave ' + esc(D.base.name) + " <b>" + clock(r.leave) + "</b></span></span>" +
      (r.unsure.length ? '<span class="warnline unsure">' + r.unsure.length + " flight time" + (r.unsure.length > 1 ? "s" : "") + " not confirmed yet</span>" : "") +
      "</button>";
    return '<li class="plan' + (isPick ? " is-pick" : "") + (S.hover === r.combo.key ? " is-hover" : "") + '" data-key="' + r.combo.key + '">' + head + '<div class="plan-b"' + (open ? "" : " hidden") + ">" + (open ? planBody(r) : "") + "</div></li>";
  }

  function flightText(f) {
    const t = (f.dep ? clock(toMin(f.dep)) : "time not noted") + (f.arr ? " to " + clock(toMin(f.arr)) : "");
    return "<b>" + esc(f.airline) + " " + esc(f.from) + " to " + esc(f.to) + "</b>, " + t + (f.stops ? ", 1 stop in " + esc(f.via) : ", nonstop") + ". " + money(f.fare) + " " + esc(f.fareName) + (f.carryOn ? ", carry-on included." : ", <span class=\"flag\">no carry-on, so +" + money(bag(f.airline)) + " for a bag</span>.") + (f.link ? ' <a href="' + esc(f.link) + '" target="_blank" rel="noopener">Search</a>' : "");
  }

  function altAirports(r, g, dir) {
    // the other home airports for this leg, so every permutation is visible
    const date = dir === "out" ? OUT : HOME, ap = dir === "out" ? r.a : r.b;
    const chosen = r.legs[g][dir] && r.legs[g][dir].f;
    const bits = [];
    D.groups[g].airports.forEach((code) => {
      const list = D.flights.filter((f) => f.date === date && (r.conn || f.stops === 0) && (dir === "out" ? f.to === ap && (f.from === code || (A[f.from] && A[f.from].anyOf && A[f.from].anyOf.includes(code))) : f.from === ap && f.to === code));
      const p = pick(list);
      if (p && chosen && p.f === chosen) return;
      if (!p) { bits.push(esc(A[code].name) + " has no " + (r.conn ? "flight" : "nonstop") + " that works"); return; }
      const d = chosen ? eff(p.f) - eff(chosen) : 0;
      bits.push(esc(A[code].name) + " is " + money(eff(p.f)) + (d > 0 ? ", " + money(d) + " more" : d < 0 ? ", " + money(-d) + " less" : ", the same") + (p.sure ? "" : ", time not confirmed") + (S.homes[g].has(code) ? "" : " (turned off above)"));
    });
    return bits.length ? '<div class="alt">' + bits.join(". ") + ".</div>" : "";
  }

  function planBody(r) {
    let h = "";
    (r.combo.notes || []).forEach((x) => (h += '<p class="small" style="margin-top:12px">' + esc(x) + "</p>"));
    if (r.flags.length) h += '<div class="callout alert small">' + r.flags.map(esc).join("<br>") + "</div>";
    h += "<h4>Flights</h4>";
    for (const g of groupIds) {
      const L = r.legs[g];
      h += '<div class="leg"><span class="who">' + esc(D.groups[g].who) + ", out</span><span class=\"what\">" + flightText(L.out.f) + (L.out.sure ? "" : ' <span class="unsure">' + esc(L.out.f.why || "") + "</span>") + altAirports(r, g, "out") + "</span></div>";
      h += '<div class="leg"><span class="who">' + esc(D.groups[g].who) + ", home</span><span class=\"what\">" + flightText(L.home.f) + (L.home.sure ? "" : ' <span class="unsure">' + esc(L.home.f.why || "") + "</span>") + altAirports(r, g, "home") + "</span></div>";
    }
    const c = r.car.pick;
    h += "<h4>Car</h4><p class=\"small\">" + esc(c.company) + ", " + esc(c.model) + (c.bags ? " (" + c.bags + " bags)" : "") + ", <b>" + money(c.price) + "</b>. " + esc(c.pay) + ". " + esc(c.driver) + " " + esc(c.where || "") + (c.link ? ' <a href="' + esc(c.link) + '" target="_blank" rel="noopener">Book</a>' : "") + "</p>";
    h += "<h4>What each of us pays</h4><table class=\"mini\"><thead><tr><th>Who</th><th class=\"n\">Flights</th><th class=\"n\">Bag</th><th class=\"n\">Stays and car</th><th class=\"n\">Total</th></tr></thead><tbody>";
    for (const t of travelers) { const p = r.per[t.id]; h += "<tr><td>" + esc(t.name) + '</td><td class="n">' + money(p.flights) + '</td><td class="n">' + (p.bag ? money(p.bag) : "") + '</td><td class="n">' + money(p.share) + '</td><td class="n"><b>' + money(p.total) + "</b></td></tr>"; }
    h += '<tr class="sum"><td>Group</td><td></td><td></td><td class="n">' + money(r.shared) + '</td><td class="n">' + money(r.group) + "</td></tr></tbody></table>";
    h += '<p class="small muted" style="margin-top:6px">Stays and car is the three booked stays (' + money(D.lodgingTotal, true) + ") plus the car, split " + n + " ways.</p>";
    h += "<h4>Timing</h4><p class=\"small\">";
    h += r.firstAt != null ? "Day one: the last of us lands at " + clock(r.lastLand) + ", and we'd reach " + esc(D.firstStop) + " about " + clock(r.firstAt) + ". " : "Day one: arrival time not known yet. ";
    h += "Last day: leave " + esc(D.base.name) + " by " + clock(r.leave) + ". Airport driving is " + hm(r.driveTotal) + (r.miles ? " (" + r.miles + " miles), and gas for those two days is about " + money(r.gas) + "." : ".") + "</p>";
    const lk = (D.routes && D.routes.links) || {};
    const gm = (u) => (u ? ' <a href="' + esc(u) + '" target="_blank" rel="noopener">See it on Google Maps</a>' : "");
    h += "<h4>Roads</h4>";
    if (A[r.a].toFirst) h += '<p class="small">Day one goes ' + esc(A[r.a].toFirst.via) + "." + gm(lk.in && lk.in[r.a]) + "</p>";
    if (lk.middleVia) h += '<p class="small">In between, ' + esc(lk.middleVia) + "." + gm(lk.middle) + "</p>";
    if (A[r.b].fromBase) h += '<p class="small">The last day goes ' + esc(A[r.b].fromBase.via) + "." + gm(lk.out && lk.out[r.b]) + "</p>";
    if (lk.note) h += '<p class="small muted">' + esc(lk.note) + "</p>";
    return h;
  }

  function renderPlans() {
    const P = allPlans();
    const rec = D.recommendation;
    let h = D.intro.map((p) => '<p class="lede">' + esc(p) + "</p>").join("");
    if (rec) h += '<h2 style="margin-top:22px">What I\'d book</h2><div class="rec"><p>' + esc(rec.text[0]) + "</p>" + (rec.text.length > 1 ? '<details><summary>The catch, and what to check first</summary>' + rec.text.slice(1).map((p) => "<p>" + esc(p) + "</p>").join("") + "</details>" : "") + "</div>";
    h += '<p class="src">Prices checked ' + esc(D.asOfLabel) + ". " + esc(D.sources) + "</p>";
    // controls
    h += '<div class="controls" role="group" aria-label="Filters">';
    h += '<div class="ctl"><span class="lab">Show costs for</span><span class="seg">' + ['<button class="chip" data-person="all" aria-pressed="' + (S.person === "all") + '">Everyone</button>'].concat(travelers.map((t) => '<button class="chip" data-person="' + t.id + '" aria-pressed="' + (S.person === t.id) + '">' + esc(t.name) + "</button>")).join("") + "</span></div>";
    for (const g of groupIds) {
      h += '<div class="ctl"><span class="lab">' + esc(D.groups[g].label) + " flies from</span><span class=\"seg\">" + D.groups[g].airports.map((c) => '<button class="chip" data-home="' + g + ":" + c + '" aria-pressed="' + S.homes[g].has(c) + '" title="' + esc(A[c].name) + '">' + esc(c) + "</button>").join("") + "</span></div>";
    }
    h += '<div class="ctl"><label class="lab" for="sort">Rank by</label><select id="sort">' +
      [["group", "Group total"], ["person", "One person's cost"], ["drive", "Least airport driving"], ["leave", "Latest start on the last day"]].map(([v, l]) => '<option value="' + v + '"' + (S.sort === v ? " selected" : "") + ">" + l + "</option>").join("") + "</select></div>";
    h += "</div>";
    if (S.sort === "person" && S.person === "all") h += '<p class="small muted">Pick a person above to rank by their cost.</p>';
    h += '<ol class="plans">' + P.priced.map((r, i) => planCard(r, i, P)).join("") + "</ol>";
    if (!P.priced.length) h += '<div class="callout">No nonstop plan works with the airports picked above. Turn an airport back on.</div>';
    if (P.rough.length) {
      h += '<h3 class="group-h">Rough numbers only</h3><p class="small muted">These weren\'t fully priced, so they aren\'t ranked. The reason is in each one.</p>';
      h += '<ol class="plans">' + P.rough.map((r, i) => planCard(r, i, P, true)).join("") + "</ol>";
    }
    if (P.conn.length) {
      h += '<h3 class="group-h">For comparison only</h3><p class="small flag">Every flight on these connects, so under our nonstop rule they can\'t be the pick.</p>';
      h += '<ol class="plans">' + P.conn.map((r, i) => planCard(r, i, P)).join("") + "</ol>";
    }
    if (P.notPriced.length) {
      h += '<div class="notpriced"><h3 class="group-h">Not priced yet</h3><ul class="list">' + P.notPriced.map((r) => "<li><b>" + esc(r.combo.name) + ".</b> " + esc(r.missing[0]) + (r.combo.notes && r.combo.notes[0] ? " " + esc(r.combo.notes[0]) : "") + "</li>").join("") + "</ul></div>";
    }
    h += '<h3 class="group-h">Good to know</h3><ul class="list small">' + (D.noFlightNotes || []).concat(D.costNotes || []).map((x) => "<li>" + esc(x) + "</li>").join("") + "</ul>";
    $("#v-plans").innerHTML = h;
    lastPlans = P;
    drawPlanRoute();
  }
  let lastPlans = null;

  function renderFlights() {
    let h = '<p class="lede">' + esc(D.flightsIntro) + "</p>";
    h += '<p class="src">Checked ' + esc(D.asOfLabel) + ". Fares change daily.</p>";
    const routes = {};
    D.flights.forEach((f) => { const k = f.date + "|" + f.from + "|" + f.to; (routes[k] = routes[k] || []).push(f); });
    const order = Object.keys(routes).sort((x, y) => {
      const [dx, fx, tx] = x.split("|"), [dy, fy, ty] = y.split("|");
      const hx = dx === OUT ? fx : tx, hy = dy === OUT ? fy : ty; // the home end
      const gx = groupIds.indexOf(A[hx].home), gy = groupIds.indexOf(A[hy].home);
      const kx = dx === OUT ? tx : fx, ky = dy === OUT ? ty : fy;
      return dx.localeCompare(dy) || gx - gy || kx.localeCompare(ky) || x.localeCompare(y);
    });
    let lastDate = "";
    for (const k of order) {
      const [d, from, to] = k.split("|");
      if (d !== lastDate) { h += "<h2>" + esc(d === OUT ? D.outLabel : D.homeLabel) + "</h2>"; lastDate = d; }
      const list = routes[k].slice().sort((a, b) => (a.fits === false) - (b.fits === false) || eff(a) - eff(b));
      const conn = list.some((f) => f.stops);
      h += '<div class="route-h"><h3>' + esc(A[from].name) + " to " + esc(A[to].name) + "</h3>" + (conn ? '<span class="pill bad">connects</span>' : "") + "</div>";
      h += '<table class="ftable"><thead><tr><th>Flight</th><th>Fare</th><th class="n">Price</th><th>Notes</th></tr></thead><tbody>';
      for (const f of list) {
        const st = f.fits === true ? '<span class="pill good">fits</span>' : f.fits === null ? '<span class="pill q">not confirmed</span>' : '<span class="pill">doesn\'t fit</span>';
        h += '<tr class="' + (f.fits === false ? "no" : "ok") + '"><td>' + esc(f.airline) + "<br><span class=\"muted\">" + (f.dep ? clock(toMin(f.dep)) : "time not noted") + (f.arr ? " to " + clock(toMin(f.arr)) : "") + (f.stops ? ", via " + esc(f.via) : "") + "</span></td><td>" + esc(f.fareName) + (f.carryOn ? "" : '<br><span class="flag">no carry-on</span>') + '</td><td class="n">' + money(f.fare) + "</td><td>" + st + " " + esc(f.why || f.note || "") + ((f.flags || []).length ? ' <span class="flag">' + f.flags.map(esc).join(" ") + "</span>" : "") + (f.link ? ' <a href="' + esc(f.link) + '" target="_blank" rel="noopener">Search</a>' : "") + "</td></tr>";
      }
      h += "</tbody></table>";
    }
    h += "<h2>Bags and fare rules</h2><ul class=\"list\">" + D.fareRules.map((x) => "<li>" + esc(x) + "</li>").join("") + "</ul>";
    h += '<p class="small">' + (D.fareLinks || []).map(([l, u]) => '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(l) + "</a>").join(" &nbsp; ") + "</p>";
    $("#v-flights").innerHTML = h;
  }

  function renderCars() {
    let h = '<p class="lede">' + esc(D.carsIntro) + "</p>";
    h += '<p class="src">Checked ' + esc(D.asOfLabel) + ".</p>";
    for (const k of Object.keys(D.cars)) {
      const c = D.cars[k], p = c.pick, [a, b] = k.split("-");
      const combo = D.combos.find((x) => x.key === k);
      h += '<div class="route-h"><h3>' + (a === b ? esc(A[a].name) + " round trip" : esc(A[a].name) + " to " + esc(A[b].name)) + "</h3>" + (combo && combo.connections ? '<span class="pill bad">connecting flights</span>' : "") + (c.partial ? '<span class="pill q">not fully priced</span>' : "") + "</div>";
      h += '<p class="small muted" style="margin:0">' + esc(c.times) + "</p>";
      h += '<div class="car"><div style="display:flex;justify-content:space-between;gap:12px;align-items:baseline"><div><b>' + esc(p.company) + "</b>, " + esc(p.model) + "<br><span class=\"small muted\">" + esc(p.size) + (p.bags ? ", " + p.bags + " bags" : "") + ". " + esc(p.pay) + ". " + esc(p.driver) + "</span></div><div class=\"price\">" + money(p.price) + "</div></div>";
      h += '<p class="small" style="margin:8px 0 0">' + esc(p.where || "") + (p.link ? ' <a href="' + esc(p.link) + '" target="_blank" rel="noopener">Book</a>' : "") + "</p>";
      if ((p.flags || []).length) h += '<p class="small flag" style="margin:6px 0 0">' + p.flags.map(esc).join(" ") + "</p>";
      h += "<ul>" + c.others.map((x) => "<li>" + esc(x) + "</li>").join("") + (c.sevenSeat ? "<li>For 7 seats: " + esc(c.sevenSeat) + "</li>" : "") + (c.fullSize ? "<li>" + esc(c.fullSize) + "</li>" : "") + "</ul>";
      if ((c.prepaid || []).length) h += '<p class="small" style="margin:10px 0 0"><b>Cheaper, but prepaid or with no free cancellation</b> (not used in the totals):</p><ul class="redlist">' + c.prepaid.map((x) => "<li>" + esc(x) + "</li>").join("") + "</ul>";
      if ((c.links || []).length) h += '<p class="small" style="margin:8px 0 0">' + c.links.map(([l, u]) => '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(l) + "</a>").join(" &nbsp; ") + "</p>";
      h += "</div>";
    }
    $("#v-cars").innerHTML = h;
  }

  function fig(file, caption, cls) {
    if (!file) return "";
    return '<figure class="' + (cls || "") + '"><img loading="lazy" alt="' + esc(caption || "") + '" src="' + photoUrl(file, 640) + '" onerror="var f=this.closest(\'figure\');f.parentNode.classList.add(\'nophoto\');f.remove()"><figcaption>' + esc(caption || "") + ' <a href="' + photoPage(file) + '" target="_blank" rel="noopener">Wikimedia Commons</a></figcaption></figure>';
  }

  function renderStays() {
    let h = '<p class="lede">All three are booked. Together they come to <b>' + money(D.lodgingTotal, true) + "</b> with tax, or " + money(D.lodgingTotal / n, true) + " each.</p>";
    for (const s of D.stays) {
      h += '<article class="stay" data-stay="' + s.id + '">' + fig(s.photo, s.photoCaption) + '<div class="body"><div class="nights">' + esc(s.nights) + ", " + s.nightsCount + " nights<span class=\"booked\">Booked</span></div><h3>" + esc(s.name) + "</h3>" +
        '<p class="muted">' + esc(s.area) + "</p><p>" + esc(s.room) + "</p><p><span class=\"money\">" + money(s.price, true) + '</span> <span class="small muted">' + esc(s.priceNote) + "</span></p><p class=\"flag\">" + esc(s.cancel) + "</p><p>" + esc(s.near) + "</p>" + (s.extra ? "<p>" + esc(s.extra) + "</p>" : "") +
        '<p><a href="' + esc(s.link) + '" target="_blank" rel="noopener">Their site</a> &nbsp; <button class="chip" data-fly="' + s.lat + "," + s.lng + '">Show on map</button></p></div></article>';
    }
    $("#v-stays").innerHTML = h;
  }

  function renderDays() {
    const P = Object.fromEntries(D.places.map((p) => [p.id, p]));
    let h = '<p class="lede">A rough shape for the week. The flights and the car only change the first and last days.</p><ol class="days">';
    for (const d of D.days) {
      const ps = (d.places || []).map((id) => P[id]).filter(Boolean);
      const photo = ps.find((p) => p.photo);
      h += '<li class="day"><div class="d">' + esc(d.date) + "</div><div><h3>" + esc(d.title) + "</h3>" + (photo ? fig(photo.photo, photo.name, "ph") : "") + "<p>" + esc(d.text) + "</p>" +
        (ps.length ? '<div class="pl">' + ps.map((p) => '<button data-place="' + p.id + '">' + esc(p.name) + "</button>").join("") + "</div>" : "") + "</div></li>";
    }
    h += "</ol>";
    $("#v-days").innerHTML = h;
  }

  function renderRules() {
    let h = "<h2>Our rules</h2><ul class=\"list\">" + D.rules.map((x) => "<li>" + esc(x) + "</li>").join("") + "</ul>";
    h += "<h2>Roads to watch</h2><ul class=\"list\">" + D.roads.map((x) => "<li>" + esc(x.text) + (x.link ? ' <a href="' + esc(x.link) + '" target="_blank" rel="noopener">Source</a>' : "") + "</li>").join("") + "</ul>";
    h += '<p class="small muted">Drive times are from Google Maps in light off-season traffic. Summer traffic and wildlife stops add time.</p>';
    h += "<h2>Not re-checked yet</h2><ul class=\"list unsure\">" + D.notChecked.map((x) => "<li>" + esc(x) + "</li>").join("") + "</ul>";
    h += '<p class="src">Prices checked ' + esc(D.asOfLabel) + ". This page was rebuilt " + esc(D.builtLabel) + ".</p>";
    $("#v-rules").innerHTML = h;
  }

  /* ---------------- map ---------------- */
  let map, planLayer, airportMarkers = {};
  function initMap() {
    map = L.map("map", { zoomControl: true, attributionControl: true, scrollWheelZoom: true }).setView([44.4, -111.2], 7);
    const topo = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}", { maxZoom: 18, attribution: "Tiles &copy; Esri, USGS, NPS and others" });
    const sat = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 18, attribution: "Imagery &copy; Esri, Maxar and others" });
    topo.addTo(map);
    const bm = $("#basemap");
    bm.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      const want = b.dataset.base;
      if (want === "sat") { map.removeLayer(topo); sat.addTo(map); } else { map.removeLayer(sat); topo.addTo(map); }
      bm.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    });
    // fixed middle of the trip
    L.polyline(D.routes.middle, { color: "#47534b", weight: 3, dashArray: "6 6", opacity: 0.9 }).addTo(map);
    planLayer = L.layerGroup().addTo(map);
    // airports
    for (const code of Object.keys(A)) {
      const ap = A[code]; if (ap.lat == null) continue;
      const m = L.marker([ap.lat, ap.lng], { icon: L.divIcon({ className: "", html: '<span class="mk mk-air" data-air="' + code + '">' + code + "</span>", iconSize: null }), keyboard: true, title: ap.name + " airport" }).addTo(map);
      m.bindPopup('<div class="pop"><h3>' + esc(ap.name) + " airport (" + code + ")</h3>" + (ap.toFirst ? "<p>To " + esc(D.firstStop) + ": " + hm(ap.toFirst.min) + ", " + ap.toFirst.miles + " miles.</p>" : "") + (ap.fromBase ? "<p>From " + esc(D.base.name) + ": " + hm(ap.fromBase.min) + ", " + ap.fromBase.miles + " miles.</p>" : "") + (ap.stopNote ? "<p class=\"muted\">" + esc(ap.stopNote) + "</p>" : "") + "</div>");
      airportMarkers[code] = m;
    }
    // stays
    for (const s of D.stays) {
      const m = L.marker([s.lat, s.lng], { icon: L.divIcon({ className: "", html: '<span class="mk mk-stay">' + esc(s.nights) + "</span>", iconSize: null }), title: s.name, zIndexOffset: 1000 }).addTo(map);
      m.bindPopup('<div class="pop">' + (s.photo ? '<img alt="" src="' + photoUrl(s.photo, 480) + '" onerror="this.remove()">' : "") + "<h3>" + esc(s.name) + "</h3><p>" + esc(s.nights) + ". " + esc(s.room) + '</p><p><a href="' + esc(s.link) + '" target="_blank" rel="noopener">Their site</a></p></div>');
    }
    // places
    placeMarkers = {};
    for (const p of D.places) {
      const m = L.marker([p.lat, p.lng], { icon: L.divIcon({ className: "", html: '<span class="mk mk-dot ' + p.kind + '"></span>', iconSize: null }), title: p.name }).addTo(map);
      m.bindPopup('<div class="pop">' + (p.photo ? '<img alt="" src="' + photoUrl(p.photo, 480) + '" onerror="this.remove()">' : "") + "<h3>" + esc(p.name) + "</h3>" + (p.day ? '<p class="muted">' + esc(p.day) + "</p>" : "") + "<p>" + esc(p.blurb) + "</p>" + (p.link ? '<p><a href="' + esc(p.link) + '" target="_blank" rel="noopener">More</a></p>' : "") + "</div>");
      placeMarkers[p.id] = m;
    }
    const all = D.stays.map((s) => [s.lat, s.lng]).concat(Object.values(A).filter((a) => a.lat != null).map((a) => [a.lat, a.lng]));
    const narrow = window.matchMedia("(max-width:900px)").matches;
    map.fitBounds(narrow ? D.stays.map((s) => [s.lat, s.lng]) : all, { padding: narrow ? [24, 24] : [30, 30] });
  }
  let placeMarkers = {};

  function drawPlanRoute() {
    if (!map || !lastPlans) return;
    const key = S.hover || S.open || (lastPlans.priced[0] && lastPlans.priced[0].combo.key);
    planLayer.clearLayers();
    Object.keys(airportMarkers).forEach((c) => { const el = document.querySelector('[data-air="' + c + '"]'); if (el) el.classList.remove("on"); });
    if (!key) return;
    const [a, b] = key.split("-");
    const ri = D.routes.in[a], ro = D.routes.out[b];
    if (ri) L.polyline(ri, { color: "#17639f", weight: 4, opacity: 0.9 }).addTo(planLayer);
    if (ro) L.polyline(ro, { color: "#9c5a2c", weight: 4, opacity: 0.9 }).addTo(planLayer);
    [a, b].forEach((c) => { const el = document.querySelector('[data-air="' + c + '"]'); if (el) el.classList.add("on"); });
    const lg = $("#legend-plan");
    const combo = D.combos.find((x) => x.key === key);
    if (lg && combo) lg.textContent = "Showing " + combo.name;
  }

  /* ---------------- events ---------------- */
  function setTab(t) {
    S.tab = t; store.set("tab", t);
    document.querySelectorAll(".tab").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === t));
    document.querySelectorAll(".view").forEach((v) => (v.hidden = v.id !== "v-" + t));
    $(".scroll").scrollTop = 0;
  }
  function flyTo(lat, lng, z) {
    if (window.matchMedia("(max-width:900px)").matches) { document.querySelector(".app").classList.remove("map-small"); window.scrollTo({ top: 0, behavior: "smooth" }); setTimeout(() => map.invalidateSize(), 300); }
    map.flyTo([lat, lng], z || 11, { duration: 0.8 });
  }

  function wire() {
    $(".tabs").addEventListener("click", (e) => { const b = e.target.closest(".tab"); if (b) setTab(b.dataset.tab); });
    $("#lock").addEventListener("click", () => { try { localStorage.removeItem("ys27_key"); } catch (e) {} location.reload(); });
    $("#maptoggle").addEventListener("click", (e) => {
      const app = $(".app"); app.classList.toggle("map-small");
      e.currentTarget.textContent = app.classList.contains("map-small") ? "Show map" : "Hide map";
      setTimeout(() => map.invalidateSize(), 300);
    });
    const plans = $("#v-plans");
    plans.addEventListener("click", (e) => {
      const p = e.target.closest("[data-person]");
      if (p) { S.person = p.dataset.person; store.set("person", S.person); if (S.person !== "all" && S.sort === "group") { S.sort = "person"; store.set("sort", "person"); } if (S.person === "all" && S.sort === "person") { S.sort = "group"; store.set("sort", "group"); } renderPlans(); return; }
      const hb = e.target.closest("[data-home]");
      if (hb) {
        const [g, c] = hb.dataset.home.split(":");
        const set = S.homes[g];
        if (set.has(c) && set.size === 1) return; // keep at least one
        set.has(c) ? set.delete(c) : set.add(c);
        store.set("homes_" + g, [...set]); renderPlans(); return;
      }
      const head = e.target.closest(".plan-h");
      if (head && !e.target.closest("a")) { const k = head.dataset.key; S.open = S.open === k ? null : k; renderPlans(); const el = plans.querySelector('.plan[data-key="' + k + '"]'); if (el && S.open) el.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
    });
    plans.addEventListener("change", (e) => { if (e.target.id === "sort") { S.sort = e.target.value; store.set("sort", S.sort); renderPlans(); } });
    plans.addEventListener("mouseover", (e) => { const li = e.target.closest(".plan"); const k = li ? li.dataset.key : null; if (k !== S.hover) { S.hover = k; drawPlanRoute(); plans.querySelectorAll(".plan").forEach((x) => x.classList.toggle("is-hover", x.dataset.key === k)); } });
    plans.addEventListener("mouseleave", () => { S.hover = null; drawPlanRoute(); plans.querySelectorAll(".plan").forEach((x) => x.classList.remove("is-hover")); });
    document.addEventListener("click", (e) => {
      const f = e.target.closest("[data-fly]"); if (f) { const [la, ln] = f.dataset.fly.split(",").map(Number); flyTo(la, ln, 12); return; }
      const pl = e.target.closest("[data-place]"); if (pl) { const p = D.places.find((x) => x.id === pl.dataset.place); if (p) { flyTo(p.lat, p.lng, 12); setTimeout(() => placeMarkers[p.id].openPopup(), 850); } }
    });
  }

  function boot() {
    document.title = D.title + ", " + D.dates;
    $("#t-title").textContent = D.title;
    $("#t-when").textContent = D.dates + ". Prices checked " + D.asOfLabel + ".";
    initMap();
    renderPlans(); renderFlights(); renderCars(); renderStays(); renderDays(); renderRules();
    wire();
    setTab(S.tab);
  }
  boot();
})();
