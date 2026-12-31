/* iziker gate: the shared intro before sign-in on every iziker app.
   One idea per app, drawn live and reacting to the pointer; the brand switch opens the app.
   Shows on every visit and every refresh, signed in or not, with a card for the signed-in person.
   Skip: Esc, the Skip button, or ?nogate. */
(function () {
  "use strict";
  var KEY = "iz-gate-seen";
  try { if (/[?&]nogate\b/.test(location.search)) return; } catch (e) { /* still show */ }

  // Who is signed in on this browser (read from the saved Supabase session; nothing is sent anywhere).
  var ME = null;
  try {
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (!/^sb-.*-auth-token$/.test(k)) continue;
      var t = JSON.parse(localStorage.getItem(k) || "null"), u = t && (t.user || (t.currentSession && t.currentSession.user));
      if (!u) continue;
      var md = u.user_metadata || {}, am = u.app_metadata || {}, em = String(u.email || "");
      var acc = null;
      try { acc = (JSON.parse(localStorage.getItem("iz-bk-accounts") || "[]") || []).filter(function (a) { return a && a.e && a.e.toLowerCase() === em.toLowerCase(); })[0]; } catch (e2) { /* none */ }
      ME = { name: String(md.name || md.full_name || (acc && acc.n) || em.split("@")[0] || ""), email: /@staff\.iziker\.app$/i.test(em) ? "" : em,
        role: String(am.role || (acc && acc.r) || ""), since: u.last_sign_in_at || "", created: u.created_at || "", provider: (am.provider && am.provider !== "email") ? am.provider : "" };
      break;
    }
  } catch (e) { ME = null; }

  var host = location.hostname;
  var APP = window.IZ_GATE_APP || (/bookings/.test(host) ? "bookings" : /stocki/.test(host + location.pathname) ? "stocki" : "restobar");
  window.IZ_GATE_ACTIVE = true;
  var COPY = {
    restobar: { name: "Restobar", line: "Your whole team, on every order.", sub: "Floor, bar and kitchen stay connected and talk about each order in one place.", hint: "Move to join the team. Tap to send an order." },
    bookings: { name: "Bookings", line: "Your website books. You stay in control.", sub: "Booking management linked to your own brand website.", hint: "Move across the week. Tap a slot to book it." },
    stocki: { name: "Stocki", line: "Know what you have. Order what you need.", sub: "Stock, deliveries, counts and waste for the whole business in one place.", hint: "Shelves empty as you sell. Tap to restock one." }
  }[APP];
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var GOLD = "212,175,55", GREEN = "52,199,89", OFF = "244,242,238";

  var css = ''
  + '#iz-gate{position:fixed;inset:0;z-index:2147483000;background:#0B0B0B;color:#F4F2EE;font:400 15px/1.45 "DM Sans",system-ui,sans-serif;overflow:hidden;'
  + '--x:50%;--y:45%;clip-path:circle(150% at var(--cx,50%) var(--cy,50%));-webkit-font-smoothing:antialiased;touch-action:none}'
  + '#iz-gate *{box-sizing:border-box}'
  + '#iz-gate::before{content:"";position:absolute;inset:0;pointer-events:none;background:radial-gradient(520px circle at var(--x) var(--y),rgba(' + GOLD + ',.13),transparent 62%);transition:background .2s}'
  + '#iz-gate.on::before{background:radial-gradient(900px circle at var(--x) var(--y),rgba(' + GREEN + ',.12),transparent 65%)}'
  + '#iz-gate canvas{position:absolute;inset:0;width:100%;height:100%;display:block}'
  + '#iz-gate .g-c{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none;padding:24px}'
  + '#iz-gate .g-in{display:flex;flex-direction:column;align-items:center;text-align:center;max-width:760px;gap:14px;position:relative}'
  + '#iz-gate .g-in::before{content:"";position:absolute;inset:-90px -140px;z-index:-1;background:radial-gradient(closest-side,rgba(11,11,11,.82),rgba(11,11,11,.5) 60%,transparent);pointer-events:none}'
  + '#iz-gate .g-brand{display:flex;align-items:center;gap:10px;font:600 11px/1 "DM Sans",sans-serif;letter-spacing:.22em;text-transform:uppercase;color:#9A9AA0}'
  + '#iz-gate .g-brand svg{width:28px;height:28px}'
  + '#iz-gate h1{margin:6px 0 0;font:800 clamp(3rem,12vw,6.4rem)/.92 Syne,"DM Sans",sans-serif;letter-spacing:-.02em;display:flex;overflow:hidden;padding-bottom:.08em}'
  + '#iz-gate h1 span{display:inline-block;transform:translateY(105%);animation:izg-rise .6s cubic-bezier(.22,1,.36,1) forwards}'
  + '#iz-gate .g-line{font:800 clamp(1.15rem,3.2vw,1.6rem)/1.2 Syne,"DM Sans",sans-serif;letter-spacing:-.01em;text-wrap:balance;margin:0;opacity:0;animation:izg-fade .6s .45s cubic-bezier(.22,1,.36,1) forwards}'
  + '#iz-gate .g-sub{margin:0;color:#D9D8D4;max-width:30rem;opacity:0;animation:izg-fade .6s .55s cubic-bezier(.22,1,.36,1) forwards;text-wrap:balance}'
  + '#iz-gate .g-sw{pointer-events:auto;margin-top:18px;display:flex;flex-direction:column;align-items:center;gap:12px;opacity:0;animation:izg-fade .6s .7s cubic-bezier(.22,1,.36,1) forwards}'
  + '#iz-gate .g-tg{position:relative;width:132px;height:68px;border-radius:99px;border:0;padding:0;background:#2A2A2E;cursor:grab;touch-action:none;'
  + 'box-shadow:0 0 0 1px rgba(' + OFF + ',.08) inset,0 18px 50px -12px rgba(' + GOLD + ',.35);transition:background .24s cubic-bezier(.7,0,.2,1),box-shadow .3s}'
  + '#iz-gate .g-tg:hover{box-shadow:0 0 0 1px rgba(' + GOLD + ',.5) inset,0 18px 60px -10px rgba(' + GOLD + ',.5)}'
  + '#iz-gate .g-tg:focus-visible{outline:2px solid #D4AF37;outline-offset:5px}'
  + '#iz-gate .g-tg i{position:absolute;top:8px;left:8px;width:52px;height:52px;border-radius:50%;background:#F4F2EE;box-shadow:0 6px 18px rgba(0,0,0,.45);'
  + 'transform:translateX(var(--k,0px));transition:transform .24s cubic-bezier(.7,0,.2,1),background .24s}'
  + '#iz-gate .g-tg i::after{content:"";position:absolute;inset:16px;border-radius:50%;background:#D4AF37;transition:background .24s}'
  + '#iz-gate .g-tg.drag i{transition:none}'
  + '#iz-gate.on .g-tg{background:#34C759;cursor:default}'
  + '#iz-gate.on .g-tg i::after{background:#34C759}'
  + '#iz-gate .g-lab{font:600 11px/1 "DM Sans",sans-serif;letter-spacing:.2em;text-transform:uppercase;color:#9A9AA0;min-height:1em}'
  + '#iz-gate .g-hint{position:absolute;left:0;right:0;bottom:max(22px,env(safe-area-inset-bottom));text-align:center;font-size:12px;color:#6E6E74;pointer-events:none;opacity:0;animation:izg-fade .6s 1.1s forwards}'
  + '#iz-gate .g-skip{position:absolute;top:max(16px,env(safe-area-inset-top));right:16px;background:transparent;color:#9A9AA0;border:1px solid rgba(' + OFF + ',.14);border-radius:99px;'
  + 'padding:8px 14px;font:500 12px/1 "DM Sans",sans-serif;cursor:pointer;transition:color .18s,border-color .18s;min-height:36px}'
  + '#iz-gate .g-skip:hover{color:#F4F2EE;border-color:rgba(' + GOLD + ',.6)}'
  + '#iz-gate .g-skip:focus-visible{outline:2px solid #D4AF37;outline-offset:3px}'
  + '#iz-gate.out{transition:clip-path .75s cubic-bezier(.65,0,.35,1);clip-path:circle(0px at var(--cx,50%) var(--cy,50%))}'
  + '#iz-gate.out.fade{transition:opacity .3s;clip-path:none;opacity:0}'
  + '#iz-gate .g-me{position:absolute;left:max(16px,env(safe-area-inset-left));top:max(16px,env(safe-area-inset-top));max-width:calc(100% - 120px);display:flex;align-items:center;gap:12px;padding:8px 14px 8px 8px;border-radius:18px;'
  + 'background:rgba(22,22,24,.72);border:1px solid rgba(' + OFF + ',.1);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);opacity:0;animation:izg-fade .6s .85s cubic-bezier(.22,1,.36,1) forwards;z-index:2}'
  + '#iz-gate .g-av{flex:none;width:40px;height:40px;border-radius:13px;display:grid;place-items:center;background:#D4AF37;color:#0B0B0B;font:700 16px/1 "DM Sans",sans-serif}'
  + '#iz-gate .g-av.no{background:#2A2A2E;color:#9A9AA0}'
  + '#iz-gate .g-mt{min-width:0;display:flex;flex-direction:column;gap:3px;text-align:left}'
  + '#iz-gate .g-k{font:600 10px/1 "DM Sans",sans-serif;letter-spacing:.18em;text-transform:uppercase;color:#9A9AA0;display:flex;align-items:center;gap:6px}'
  + '#iz-gate .g-k i{width:7px;height:7px;border-radius:50%;background:#34C759;box-shadow:0 0 0 3px rgba(' + GREEN + ',.18)}'
  + '#iz-gate .g-k i.no{background:#6E6E74;box-shadow:none}'
  + '#iz-gate .g-n{font:600 15px/1.2 "DM Sans",sans-serif;color:#F4F2EE;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:flex;align-items:center;gap:8px}'
  + '#iz-gate .g-r{flex:none;font:600 10px/1 "DM Sans",sans-serif;letter-spacing:.08em;text-transform:uppercase;padding:4px 7px;border-radius:99px;background:rgba(' + GOLD + ',.16);color:#E9CF6E}'
  + '#iz-gate .g-d{display:none;color:#9A9AA0;font-size:12.5px;line-height:1.45;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
  + '@media (min-width:900px) and (min-height:560px){#iz-gate .g-me{top:auto;bottom:max(24px,env(safe-area-inset-bottom));left:24px;max-width:340px;padding:16px 18px 16px 16px;gap:14px;align-items:flex-start;border-radius:22px}'
  + '#iz-gate .g-av{width:52px;height:52px;border-radius:16px;font-size:20px}#iz-gate .g-n{font-size:17px}#iz-gate .g-d{display:block}}'
  + '@keyframes izg-rise{to{transform:none}}@keyframes izg-fade{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}'
  + '@media (prefers-reduced-motion:reduce){#iz-gate h1 span,#iz-gate .g-line,#iz-gate .g-sub,#iz-gate .g-sw,#iz-gate .g-hint,#iz-gate .g-me{animation:none;opacity:1;transform:none}}';

  var TILE = '<svg viewBox="0 0 200 200" aria-hidden="true"><rect width="200" height="200" rx="46" fill="#2A2A2E"/><path transform="translate(30.4,147.24)" d="M6.27-55.86H33.63V0H6.27ZM132.24-38.76 81.97-17.1H132.92V0H44.46V-17.1L94.39-38.76H44.46V-55.86H132.24Z" fill="#F4F2EE"/><rect x="35" y="52.76" width="55.16" height="30.64" rx="15.32" fill="#F4F2EE"/><circle cx="74.87" cy="68.08" r="10.42" fill="#D4AF37"/></svg>';

  function h(x) { return String(x == null ? "" : x).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function meCard() {
    var ROLE = { admin: "Admin", server: "Waiter", kitchen: "Kitchen", bar: "Bar", staff: "Team" };
    if (!ME) return '<aside class="g-me" aria-label="Session"><span class="g-av no" aria-hidden="true">?</span><span class="g-mt"><span class="g-k"><i class="no"></i>Not signed in</span>'
      + '<span class="g-n">Switch on, then sign in</span><span class="g-d">' + (APP === "restobar" ? "Pick your name and enter your PIN." : "Use your team email and password.") + '</span></span></aside>';
    var when = "";
    try { if (ME.since) when = new Date(ME.since).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); } catch (e) { when = ""; }
    var ini = (ME.name || "?").trim().split(/\s+/).map(function (w) { return w.charAt(0); }).slice(0, 2).join("").toUpperCase() || "?";
    var lines = [];
    if (ME.email) lines.push(h(ME.email));
    if (when) lines.push("Signed in " + h(when));
    lines.push("Switch on to go straight to " + (APP === "restobar" ? "your screens" : "your desk"));
    return '<aside class="g-me" aria-label="Signed in"><span class="g-av" aria-hidden="true">' + h(ini) + '</span><span class="g-mt"><span class="g-k"><i></i>Signed in</span>'
      + '<span class="g-n"><span style="overflow:hidden;text-overflow:ellipsis">' + h(ME.name) + '</span>' + (ME.role ? '<span class="g-r">' + h(ROLE[ME.role] || ME.role) + '</span>' : '') + '</span>'
      + lines.map(function (l) { return '<span class="g-d">' + l + '</span>'; }).join("") + '</span></aside>';
  }
  var st = document.createElement("style"); st.id = "iz-gate-css"; st.textContent = css;
  (document.head || document.documentElement).appendChild(st);
  var g = document.createElement("div");
  g.id = "iz-gate"; g.setAttribute("role", "dialog"); g.setAttribute("aria-modal", "true"); g.setAttribute("aria-label", "iziker " + COPY.name);
  var letters = COPY.name.split("").map(function (c, i) { return '<span style="animation-delay:' + (i * 60) + 'ms">' + c + '</span>'; }).join("");
  g.innerHTML = '<canvas aria-hidden="true"></canvas>'
    + '<div class="g-c"><div class="g-in">'
    + '<div class="g-brand">' + TILE + '<span>iziker</span></div>'
    + '<h1 aria-label="' + COPY.name + '">' + letters + '</h1>'
    + '<p class="g-line">' + COPY.line + '</p><p class="g-sub">' + COPY.sub + '</p>'
    + '<div class="g-sw"><button type="button" class="g-tg" role="switch" aria-checked="false" aria-label="Switch on ' + COPY.name + '"><i></i></button><span class="g-lab" aria-live="polite">Slide to switch on</span></div>'
    + '</div></div>'
    + '<p class="g-hint">' + COPY.hint + '</p>'
    + meCard()
    + '<button type="button" class="g-skip">Skip</button>';
  var root = document.body || document.documentElement;
  root.appendChild(g);
  var prevOverflow = document.documentElement.style.overflow;
  document.documentElement.style.overflow = "hidden";

  var cv = g.querySelector("canvas"), ctx = cv.getContext("2d");
  var tg = g.querySelector(".g-tg"), knob = tg.querySelector("i"), lab = g.querySelector(".g-lab");
  var W = 0, H = 0, DPR = Math.min(2, window.devicePixelRatio || 1);
  var P = { x: -999, y: -999, on: false };
  var t0 = performance.now(), last = t0, raf = 0, done = false, burst = 0;

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function dist(a, b) { var dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  /* ---------- Scene: Restobar (team network, orders as pulses) ---------- */
  var nodes = [], pulses = [], tags = [], slots = [], site = null;
  var ORDERS = ["2× goulash", "Lángos · 1", "Spritz · 3", "Fish soup", "Espresso · 2", "Burger", "Paprikás", "Bill, please"];
  function buildRestobar() {
    nodes = []; var m = W < 720;
    var roles = m
      ? [["Floor", .2, .14], ["Bar", .8, .14], ["Kitchen", .2, .88], ["Till", .8, .88]]
      : [["Floor", .16, .24], ["Bar", .84, .22], ["Kitchen", .15, .78], ["Till", .85, .78]];
    roles.forEach(function (r) { nodes.push({ role: r[0], hx: r[1] * W, hy: r[2] * H, x: r[1] * W, y: r[2] * H, r: m ? 6 : 8, flash: 0 }); });
    var n = m ? 18 : 32;
    for (var i = 0; i < n; i++) {
      var x, y, tries = 0;
      do { x = rnd(.05, .95) * W; y = rnd(.06, .94) * H; tries++; }
      while (tries < 30 && Math.abs(x - W / 2) < (m ? W * .42 : 300) && Math.abs(y - H / 2) < (m ? 190 : 210));
      nodes.push({ table: "T" + (i + 1), hx: x, hy: y, x: x, y: y, r: 2.6, ph: rnd(0, 6.28), flash: 0 });
    }
  }
  function roleNodes() { return nodes.filter(function (n) { return n.role; }); }
  function nearestRole(n) { var best = null, bd = 1e9; roleNodes().forEach(function (r) { var d = dist(n, r); if (d < bd) { bd = d; best = r; } }); return best; }
  function sendOrder(from) {
    var tables = nodes.filter(function (n) { return n.table; });
    var t = from || tables[Math.floor(Math.random() * tables.length)];
    var floor = roleNodes()[0], kitchen = roleNodes()[2], bar = roleNodes()[1];
    var dest = Math.random() < .55 ? kitchen : bar;
    var label = ORDERS[Math.floor(Math.random() * ORDERS.length)];
    pulses.push({ path: [t, floor, dest, floor], seg: 0, k: 0, sp: rnd(.9, 1.3), col: GOLD, label: (t.table || "You") + " · " + label });
  }

  /* ---------- Scene: Bookings (website feeds a week of slots) ---------- */
  function buildBookings() {
    slots = []; nodes = []; var m = W < 720;
    var cols = 7, rows = m ? 4 : 6;
    var gw = m ? W * .86 : Math.min(300, W * .21), cw = gw / cols, ch = Math.min(cw, m ? 30 : 40);
    var gx = m ? (W - gw) / 2 : W * .965 - gw, gy = m ? H - rows * ch - 70 : H / 2 - rows * ch / 2;
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      slots.push({ x: gx + c * cw + cw / 2, y: gy + r * ch + ch / 2, w: cw - 6, h: ch - 6, s: 0, a: 0, day: c, row: r });
    }
    site = m ? { x: W / 2, y: 78, hx: W / 2, hy: 78, w: Math.min(220, W * .6), h: 54 } : { x: W * .035 + 95, y: H / 2, hx: W * .035 + 95, hy: H / 2, w: 190, h: 120 };
    for (var i = 0; i < (m ? 14 : 26); i++) nodes.push({ hx: rnd(0, W), hy: rnd(0, H), x: 0, y: 0, r: rnd(1, 2), ph: rnd(0, 6.28) });
    nodes.forEach(function (n) { n.x = n.hx; n.y = n.hy; });
  }
  function bookSlot(s) {
    if (!s) { var free = slots.filter(function (x) { return x.s === 0; }); if (!free.length) { slots.forEach(function (x) { x.s = 0; }); return; } s = free[Math.floor(Math.random() * free.length)]; }
    if (s.s !== 0) return;
    s.s = 1;
    var days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], t = ["09:00", "10:30", "12:00", "14:00", "16:30", "18:00"][s.row % 6];
    pulses.push({ from: site, to: s, k: 0, sp: rnd(.8, 1.1), col: GOLD, label: days[s.day] + " " + t + " · booked from your site" });
  }

  /* ---------- Scene: Stocki (shelves empty with every sale and fill up again before they run out) ---------- */
  var shelves = [];
  var GOODS = ["Coffee beans", "Whole milk", "Tonic water", "Lemons", "Dry gin", "Burger buns", "Prosecco", "Fries", "Oat milk", "Napkins", "Cola", "Tomatoes"];
  function buildStocki() {
    shelves = []; nodes = []; var m = W < 720, cap = m ? 6 : 8, bx = m ? 13 : 20, gap = 4, w = cap * (bx + gap) - gap, rows = m ? 2 : 5;
    var step = m ? 58 : Math.min(112, (H - 180) / rows), left = m ? W * .27 : Math.max(w / 2 + 28, W * .14), right = W - left;
    [left, right].forEach(function (cx, side) {
      for (var r = 0; r < rows; r++) {
        var y = m ? (r === 0 ? 118 : H - 92) : H / 2 - (rows - 1) * step / 2 + r * step + 14;
        shelves.push({ x: cx - w / 2, y: y, w: w, cap: cap, n: Math.floor(rnd(3, cap + 1)), b: bx, gap: gap, name: GOODS[(side * rows + r) % GOODS.length], glow: 0, due: false });
      }
    });
  }
  function sellOne() {
    var s = shelves[Math.floor(Math.random() * shelves.length)];
    if (!s || s.n < 1 || s.due) return;
    s.n--;
    if (s.n <= 2) restock(s);
  }
  function restock(s) {
    if (!s || s.due) return; s.due = true;
    tag(s.x + s.w / 2, s.y - s.b - 14, s.name + " \u00b7 ordered");
    pulses.push({ to: s, k: 0, sp: rnd(.45, .7), from: { x: s.x < W / 2 ? -30 : W + 30, y: s.y - s.b / 2 } });
  }
  function shelfAt(p) { var hit = null; shelves.forEach(function (s) { if (p.x > s.x - 16 && p.x < s.x + s.w + 16 && p.y > s.y - s.b - 26 && p.y < s.y + 26) hit = s; }); return hit; }
  function drawStocki(dt) {
    var hover = P.on ? shelfAt(P) : null;
    ctx.font = '500 11px "DM Sans",system-ui,sans-serif'; ctx.textAlign = "left";
    shelves.forEach(function (s) {
      s.glow = Math.max(0, s.glow - dt * .8);
      var low = s.n <= 2, c = burst || s.glow ? GREEN : low ? GOLD : OFF;
      for (var i = 0; i < s.cap; i++) {
        rr(s.x + i * (s.b + s.gap), s.y - s.b - 3, s.b, s.b, 4);
        if (i < s.n) { ctx.fillStyle = "rgba(" + c + "," + (low || s.glow || burst ? .75 : s === hover ? .6 : .32) + ")"; ctx.fill(); }
        else { ctx.strokeStyle = "rgba(" + OFF + ",.09)"; ctx.lineWidth = 1; ctx.stroke(); }
      }
      line({ x: s.x - 8, y: s.y }, { x: s.x + s.w + 8, y: s.y }, low ? .8 : s === hover ? .5 : .2, low ? GOLD : OFF, 1.4);
      ctx.fillStyle = "rgba(" + OFF + "," + (s === hover || low ? .9 : .45) + ")"; ctx.fillText(s.name, s.x, s.y + 16);
    });
    pulses.forEach(function (p) {
      p.k += dt * p.sp * (reduce ? 0 : 1);
      var e = 1 - Math.pow(1 - Math.min(1, p.k), 3), x = lerp(p.from.x, p.to.x + p.to.w / 2, e), y = p.from.y;
      dot(x, y, 4, GOLD, 1); dot(x, y, 11, GOLD, .16);
      if (p.k >= 1) { p.done = true; p.to.n = p.to.cap; p.to.due = false; p.to.glow = 1; tag(p.to.x + p.to.w / 2, p.to.y - p.to.b - 14, p.to.name + " \u00b7 restocked", GREEN); }
    });
    pulses = pulses.filter(function (p) { return !p.done; });
  }

  function resize() {
    W = innerWidth; H = innerHeight;
    cv.width = W * DPR; cv.height = H * DPR; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    pulses = []; tags = [];
    if (APP === "restobar") buildRestobar(); else if (APP === "stocki") buildStocki(); else buildBookings();
    if (reduce) draw(0, 0);
  }

  /* ---------- Drawing ---------- */
  function line(a, b, alpha, col, w) { ctx.strokeStyle = "rgba(" + (col || OFF) + "," + alpha + ")"; ctx.lineWidth = w || 1; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  function dot(x, y, r, col, a) { ctx.fillStyle = "rgba(" + col + "," + a + ")"; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); }
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function tag(x, y, text, col) {
    var n = 0; tags.forEach(function (o) { if (Math.abs(o.ox - x) < 90 && Math.abs(o.oy - y) < 40) n++; });
    ctx.font = '500 12px "DM Sans",system-ui,sans-serif'; var hw = ctx.measureText(text).width / 2 + 10;
    var cx = Math.max(hw, Math.min(W - hw, x));
    tags.push({ ox: x, oy: y, x: cx, y: y - n * 18, text: text, col: col || GOLD, life: 1 }); if (tags.length > 8) tags.shift(); }
  function drawTags(dt) {
    ctx.font = '500 12px "DM Sans",system-ui,sans-serif'; ctx.textAlign = "center";
    tags.forEach(function (t) { t.life -= dt * .45; t.y -= dt * 14; ctx.fillStyle = "rgba(" + t.col + "," + Math.max(0, t.life) + ")"; ctx.fillText(t.text, t.x, t.y); });
    tags = tags.filter(function (t) { return t.life > 0; });
  }
  function spring(n, dt) {
    var tx = n.hx, ty = n.hy;
    if (P.on) { var d = dist(n, P); if (d < 200) { var f = (1 - d / 200) * .22; tx = lerp(n.hx, P.x, f); ty = lerp(n.hy, P.y, f); } }
    if (n.ph != null) { n.ph += dt * .6; tx += Math.sin(n.ph) * 4; ty += Math.cos(n.ph * .8) * 4; }
    n.x = lerp(n.x, tx, Math.min(1, dt * 4)); n.y = lerp(n.y, ty, Math.min(1, dt * 4));
  }

  function drawRestobar(dt, t) {
    var roles = roleNodes(), tables = nodes.filter(function (n) { return n.table; });
    nodes.forEach(function (n) { spring(n, dt); });
    for (var i = 0; i < roles.length; i++) for (var j = i + 1; j < roles.length; j++) line(roles[i], roles[j], .07 + burst * .25, burst ? GREEN : GOLD, 1);
    tables.forEach(function (n) { line(n, nearestRole(n), .05 + burst * .2, OFF); });
    if (P.on) nodes.forEach(function (n) { var d = dist(n, P); if (d < 220) line(P, n, (1 - d / 220) * .5, GOLD, n.role ? 1.4 : 1); });
    tables.forEach(function (n) { n.flash = Math.max(0, n.flash - dt * 1.5); dot(n.x, n.y, n.r + n.flash * 3, n.flash ? GOLD : OFF, .35 + n.flash * .6); });
    pulses.forEach(function (p) {
      var a = p.path[p.seg], b = p.path[p.seg + 1];
      p.k += dt * p.sp * (reduce ? 0 : 1);
      var x = lerp(a.x, b.x, Math.min(1, p.k)), y = lerp(a.y, b.y, Math.min(1, p.k));
      line(a, { x: x, y: y }, .45, p.col, 1.4);
      dot(x, y, 3.2, p.col, 1); dot(x, y, 9, p.col, .16);
      if (p.k >= 1) {
        p.k = 0; p.seg++; b.flash = 1;
        if (p.seg === 1) tag(b.x, b.y - 22, p.label);
        else if (p.seg === 2) tag(b.x, b.y - 22, b.role + " · on it");
        else if (p.seg === 3) tag(b.x, b.y - 22, "Ready · " + p.label.split(" · ")[0], GREEN);
      }
    });
    pulses = pulses.filter(function (p) { return p.seg < p.path.length - 1; });
    ctx.font = '600 11px "DM Sans",system-ui,sans-serif'; ctx.textAlign = "center";
    roles.forEach(function (r) {
      r.flash = Math.max(0, r.flash - dt * 1.4);
      var near = P.on && dist(r, P) < 220, c = burst ? GREEN : GOLD;
      dot(r.x, r.y, r.r + 10 + Math.sin(t * 2 + r.hx) * 2, c, .08 + r.flash * .25 + (near ? .12 : 0));
      dot(r.x, r.y, r.r, c, 1);
      ctx.fillStyle = "rgba(" + OFF + "," + (near || r.flash ? .95 : .6) + ")";
      ctx.fillText(r.role.toUpperCase(), r.x, r.y + r.r + 20);
    });
  }

  function drawBookings(dt, t) {
    nodes.forEach(function (n) { spring(n, dt); dot(n.x, n.y, n.r, OFF, .18); });
    if (P.on) { var tx = lerp(site.hx, P.x, .08), ty = lerp(site.hy, P.y, .08); site.x = lerp(site.x, tx, dt * 3); site.y = lerp(site.y, ty, dt * 3); }
    else { site.x = lerp(site.x, site.hx, dt * 3); site.y = lerp(site.y, site.hy, dt * 3); }
    // the website card
    var sx = site.x - site.w / 2, sy = site.y - site.h / 2, m = W < 720;
    ctx.fillStyle = "rgba(22,22,24,.92)"; rr(sx, sy, site.w, site.h, 14); ctx.fill();
    ctx.strokeStyle = "rgba(" + GOLD + "," + (.35 + burst * .4) + ")"; ctx.lineWidth = 1; ctx.stroke();
    [0, 1, 2].forEach(function (i) { dot(sx + 14 + i * 9, sy + 13, 2.4, OFF, .25); });
    ctx.font = '600 11px "DM Sans",system-ui,sans-serif'; ctx.textAlign = "left"; ctx.fillStyle = "rgba(" + OFF + ",.6)";
    ctx.fillText("your-brand.com", sx + 44, sy + 17);
    if (!m) { ctx.fillStyle = "rgba(" + OFF + ",.12)"; rr(sx + 14, sy + 34, site.w - 28, 10, 5); ctx.fill(); rr(sx + 14, sy + 52, site.w * .45, 10, 5); ctx.fill(); }
    var bw = 84, bh = 26, bx = sx + site.w - bw - 12, by = sy + site.h - bh - 12;
    ctx.fillStyle = "rgba(" + GOLD + "," + (.85 + Math.sin(t * 3) * .15) + ")"; rr(bx, by, bw, bh, 13); ctx.fill();
    ctx.fillStyle = "#0B0B0B"; ctx.textAlign = "center"; ctx.font = '700 11px "DM Sans",system-ui,sans-serif'; ctx.fillText("Book now", bx + bw / 2, by + 17);
    site.btn = { x: bx + bw / 2, y: by + bh / 2 };
    // day labels
    if (slots.length) {
      ctx.font = '600 10px "DM Sans",system-ui,sans-serif'; ctx.fillStyle = "rgba(" + OFF + ",.4)";
      ["M", "T", "W", "T", "F", "S", "S"].forEach(function (d, i) { var s = slots[i]; ctx.fillText(d, s.x, s.y - s.h / 2 - 10); });
    }
    // hover link
    var hover = null;
    if (P.on) slots.forEach(function (s) { if (Math.abs(P.x - s.x) < s.w / 2 + 3 && Math.abs(P.y - s.y) < s.h / 2 + 3) hover = s; });
    if (hover) line(site.btn, hover, .5, GOLD, 1.2);
    slots.forEach(function (s) {
      s.a = Math.max(0, s.a - dt * 1.2);
      var fill = s.s === 2 ? "rgba(" + GREEN + "," + (.28 + s.a * .5) + ")" : s.s === 1 ? "rgba(" + GOLD + ",.35)" : "rgba(" + OFF + "," + (s === hover ? .16 : .05) + ")";
      ctx.fillStyle = burst ? "rgba(" + GREEN + "," + (.2 + burst * .4) + ")" : fill;
      rr(s.x - s.w / 2, s.y - s.h / 2, s.w, s.h, 7); ctx.fill();
      if (s === hover && s.s === 0) { ctx.strokeStyle = "rgba(" + GOLD + ",.8)"; ctx.stroke(); }
    });
    pulses.forEach(function (p) {
      p.k += dt * p.sp * (reduce ? 0 : 1);
      var a = site.btn, b = p.to, k = Math.min(1, p.k), e = 1 - Math.pow(1 - k, 3);
      var cx = (a.x + b.x) / 2, cy = Math.min(a.y, b.y) - 90;
      var x = (1 - e) * (1 - e) * a.x + 2 * (1 - e) * e * cx + e * e * b.x, y = (1 - e) * (1 - e) * a.y + 2 * (1 - e) * e * cy + e * e * b.y;
      ctx.strokeStyle = "rgba(" + GOLD + ",.3)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(cx, cy, b.x, b.y); ctx.stroke();
      dot(x, y, 3.4, GOLD, 1); dot(x, y, 10, GOLD, .15);
      if (p.k >= 1 && !p.done) { p.done = true; b.s = 2; b.a = 1; tag(b.x, b.y - 24, p.label, GREEN); }
    });
    pulses = pulses.filter(function (p) { return !p.done; });
  }

  function draw(dt, t) {
    ctx.clearRect(0, 0, W, H);
    if (APP === "restobar") drawRestobar(dt, t); else if (APP === "stocki") drawStocki(dt); else drawBookings(dt, t);
    if (P.on && !reduce) { dot(P.x, P.y, 4, GOLD, .9); dot(P.x, P.y, 16, GOLD, .1); }
    drawTags(dt);
  }

  var nextAuto = 0.9;
  function frame(now) {
    var dt = Math.min(.05, (now - last) / 1000), t = (now - t0) / 1000; last = now;
    nextAuto -= dt;
    if (nextAuto <= 0) { nextAuto = APP === "restobar" ? rnd(.9, 1.6) : APP === "stocki" ? rnd(.25, .6) : rnd(.7, 1.3); if (APP === "restobar") sendOrder(); else if (APP === "stocki") sellOne(); else bookSlot(); }
    if (burst) burst = Math.max(0, burst - dt * .9);
    draw(dt, t);
    if (!done) raf = requestAnimationFrame(frame);
  }

  /* ---------- Interaction ---------- */
  function move(e) {
    P.x = e.clientX; P.y = e.clientY; P.on = true;
    g.style.setProperty("--x", P.x + "px"); g.style.setProperty("--y", P.y + "px");
  }
  g.addEventListener("pointermove", move);
  g.addEventListener("pointerleave", function () { P.on = false; });
  cv.addEventListener("pointerdown", function (e) {
    move(e);
    if (APP === "restobar") {
      var me = { x: P.x, y: P.y, table: "You" };
      sendOrder(me); tag(P.x, P.y - 18, "Order sent");
    } else if (APP === "stocki") {
      restock(shelfAt(P) || shelves.slice().sort(function (a, b) { return a.n - b.n; })[0]);
    } else {
      var hit = null;
      slots.forEach(function (s) { if (Math.abs(P.x - s.x) < s.w / 2 + 3 && Math.abs(P.y - s.y) < s.h / 2 + 3) hit = s; });
      if (hit && hit.s === 0) bookSlot(hit); else bookSlot();
    }
  });

  var maxK = 132 - 16 - 52;
  function setKnob(px) { tg.style.setProperty("--k", Math.max(0, Math.min(maxK, px)) + "px"); }
  var drag = null;
  tg.addEventListener("pointerdown", function (e) {
    if (g.classList.contains("on")) return;
    drag = { x: e.clientX, moved: false }; tg.classList.add("drag"); tg.setPointerCapture(e.pointerId); e.stopPropagation();
  });
  tg.addEventListener("pointermove", function (e) {
    if (!drag) return; var dx = e.clientX - drag.x; if (Math.abs(dx) > 4) drag.moved = true;
    setKnob(dx); lab.textContent = dx > maxK * .6 ? "Let go" : "Slide to switch on";
  });
  tg.addEventListener("pointerup", function (e) {
    if (!drag) return; var dx = e.clientX - drag.x, moved = drag.moved; drag = null; tg.classList.remove("drag");
    if (!moved || dx > maxK * .5) switchOn(); else { setKnob(0); lab.textContent = "Slide to switch on"; }
  });
  tg.addEventListener("pointercancel", function () { drag = null; tg.classList.remove("drag"); setKnob(0); });
  tg.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); switchOn(); } });
  g.querySelector(".g-skip").addEventListener("click", function () { close(true); });
  function onKey(e) { if (e.key === "Escape") close(true); }
  document.addEventListener("keydown", onKey);

  function switchOn() {
    if (g.classList.contains("on")) return;
    setKnob(maxK); g.classList.add("on"); tg.setAttribute("aria-checked", "true");
    lab.textContent = "Switched on"; burst = 1;
    if (APP === "restobar") { for (var i = 0; i < 4; i++) sendOrder(); } else if (APP === "stocki") { shelves.forEach(function (s) { s.n = s.cap; }); } else { for (var j = 0; j < 6; j++) bookSlot(); }
    var r = tg.getBoundingClientRect();
    g.style.setProperty("--cx", (r.left + r.width / 2) + "px"); g.style.setProperty("--cy", (r.top + r.height / 2) + "px");
    setTimeout(function () { close(false); }, reduce ? 150 : 620);
  }
  function close(quick) {
    if (done) return; done = true;
    try { sessionStorage.setItem(KEY, "1"); } catch (e) {}
    document.removeEventListener("keydown", onKey);
    if (quick || reduce) g.classList.add("fade");
    g.classList.add("out");
    setTimeout(function () {
      cancelAnimationFrame(raf); g.remove(); st.remove();
      document.documentElement.style.overflow = prevOverflow;
      var f = document.querySelector("#app input, #app button, #app [tabindex]"); if (f && f.focus) try { f.focus({ preventScroll: true }); } catch (e) {}
    }, quick || reduce ? 320 : 780);
  }

  resize();
  addEventListener("resize", function () { if (!done) resize(); });
  document.addEventListener("visibilitychange", function () { if (document.hidden) cancelAnimationFrame(raf); else if (!done && !reduce) { last = performance.now(); raf = requestAnimationFrame(frame); } });
  if (!reduce) raf = requestAnimationFrame(frame);
  setTimeout(function () { try { tg.focus({ preventScroll: true }); } catch (e) {} }, 700);
})();
