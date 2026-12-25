(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Shared helpers for the two canvases
  function hash(n) { var s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function smooth(k) { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }
  function noise(x) { var i = Math.floor(x), f = x - i; return lerp(hash(i), hash(i + 1), f * f * (3 - 2 * f)); }
  function fbm(x) { return noise(x) * 0.6 + noise(x * 2.13 + 7) * 0.28 + noise(x * 4.7 + 13) * 0.12; }
  function makeLayer(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  // ---------------------------------------------------------------------
  // Moonlit sky (fixed canvas): night sky, aurora curtains, full moon,
  // silhouette Santa team, village with windows that light as he passes,
  // snow and gold dust. Every frame is a pure function of time t (0-15 s).
  // ---------------------------------------------------------------------
  (function moonlitSky() {
    var cv = document.getElementById('sky');
    if (!cv) return;
    var g = cv.getContext('2d');
    var calm = window.matchMedia('(prefers-reduced-motion: reduce)');

    var LOOP = 15, FLY = 12, AS = 3;
    var vw = 1, vh = 1, dpr = 1, S = 1, OX = 0, VS = 1;
    var GAP = 112, SLEIGH_BACK = 3 * GAP + 158;
    var X0 = -100, X1 = 2100;

    var aur = null, ag = null, glow = null, gg = null, vc = null;

    /* ---------- aurora ---------- */
    function sprite(stops) {
      var c = makeLayer(1, 256), x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 256);
      stops.forEach(function (s) { gr.addColorStop(s[0], s[1]); });
      x.fillStyle = gr; x.fillRect(0, 0, 1, 256);
      return c;
    }
    var curtains = [
      { base: 255, amp: 70, h: 260, a: 0.72, seed: 3, sp: 0.9,
        s: sprite([[0, 'rgba(150,80,240,0)'], [0.3, 'rgba(130,95,245,.38)'], [0.62, 'rgba(30,200,190,.55)'], [0.88, 'rgba(60,255,160,.95)'], [0.93, 'rgba(190,255,215,1)'], [1, 'rgba(60,255,160,0)']]) },
      { base: 345, amp: 55, h: 210, a: 0.62, seed: 11, sp: -0.7,
        s: sprite([[0, 'rgba(40,190,200,0)'], [0.45, 'rgba(30,190,185,.4)'], [0.86, 'rgba(61,245,160,.9)'], [0.92, 'rgba(160,255,200,.9)'], [1, 'rgba(61,245,160,0)']]) },
      { base: 185, amp: 50, h: 175, a: 0.55, seed: 23, sp: 0.55,
        s: sprite([[0, 'rgba(200,70,200,0)'], [0.45, 'rgba(150,80,230,.5)'], [0.85, 'rgba(110,130,255,.75)'], [1, 'rgba(40,210,200,0)']]) },
      { base: 210, amp: 82, h: 235, a: 0.48, seed: 41, sp: -0.45,
        s: sprite([[0, 'rgba(190,70,150,0)'], [0.32, 'rgba(215,95,165,.34)'], [0.66, 'rgba(80,200,190,.42)'], [0.9, 'rgba(95,255,185,.72)'], [1, 'rgba(60,255,160,0)']]) }
    ];
    function drawAurora(t, wakeX, wake) {
      if (!aur) return;
      ag.clearRect(0, 0, aur.width, aur.height);
      ag.globalCompositeOperation = 'lighter';
      for (var ci = 0; ci < curtains.length; ci++) {
        var c = curtains[ci];
        for (var i = 0; i < aur.width; i++) {
          var px = i * AS;
          var x = (px - OX) / S;
          var near = wake * Math.exp(-Math.pow((x - wakeX) / 170, 2));
          var y = c.base + (fbm(x * 0.0042 + t * 0.07 * c.sp + c.seed) - 0.5) * 2 * c.amp
                + 16 * Math.sin(x * 0.009 + t * 0.6 * c.sp + c.seed) - 14 * near * Math.sin(x * 0.05 - t * 6);
          var env = smooth((fbm(x * 0.0048 - t * 0.05 * c.sp + c.seed * 3) - 0.22) * 2.4);
          var ray = Math.pow(fbm(x * 0.045 + t * 0.35 * c.sp + c.seed * 7), 2.4) * 2.1;
          var h = c.h * (0.55 + 0.75 * fbm(x * 0.02 + t * 0.12 + c.seed * 5));
          ag.globalAlpha = clamp(c.a * env * (0.3 + 0.7 * ray) * (1 + 0.9 * near), 0, 1);
          ag.drawImage(c.s, i, (y * S - h * S) / AS, 1.4, (h * S) / AS);
        }
      }
      gg.clearRect(0, 0, glow.width, glow.height);
      gg.drawImage(aur, 0, 0, glow.width, glow.height);
      g.save();
      g.globalCompositeOperation = 'screen';
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      g.drawImage(aur, 0, 0, vw, vh);
      g.globalAlpha = 0.6;
      g.drawImage(glow, 0, 0, vw, vh);
      g.restore();
    }

    /* ---------- sky, stars, moon ---------- */
    function drawSky(t) {
      var gr = g.createLinearGradient(0, 0, 0, vh);
      gr.addColorStop(0, '#020818');
      gr.addColorStop(0.45, '#07142f');
      gr.addColorStop(1, '#152a48');
      g.fillStyle = gr;
      g.fillRect(0, 0, vw, vh);
      var starMax = Math.max(vh * 0.78, 470 * S);
      var sr = clamp(S, 0.85, 1.3);
      g.fillStyle = '#eaf2ff';
      for (var i = 0; i < 260; i++) {
        var big = hash(i + 9) > 0.96;
        g.globalAlpha = (0.25 + 0.6 * hash(i + 5)) * (0.75 + 0.25 * Math.sin(t * (1 + 2 * hash(i)) + i));
        g.beginPath();
        g.arc(hash(i) * vw, Math.pow(hash(i + 1), 1.3) * starMax, (big ? 1.7 : 0.4 + 0.7 * hash(i + 2)) * sr, 0, 7);
        g.fill();
      }
      g.globalAlpha = 1;
    }
    var MX = 780, MY = 212, MR = 118;
    function drawMoon() {
      var mx = OX + MX * S, my = MY * S, mr = MR * S;
      var r = g.createRadialGradient(mx, my, mr * 0.9, mx, my, mr * 2.7);
      r.addColorStop(0, 'rgba(255,236,196,.34)');
      r.addColorStop(0.35, 'rgba(255,230,190,.10)');
      r.addColorStop(1, 'rgba(255,230,190,0)');
      g.fillStyle = r;
      g.fillRect(mx - mr * 3, my - mr * 3, mr * 6, mr * 6);
      r = g.createRadialGradient(mx - 35 * S, my - 40 * S, 10 * S, mx, my, mr);
      r.addColorStop(0, '#fffaee');
      r.addColorStop(0.7, '#f4e7c6');
      r.addColorStop(1, '#dcc99f');
      g.fillStyle = r;
      g.beginPath();
      g.arc(mx, my, mr, 0, 7);
      g.fill();
      g.save();
      g.beginPath();
      g.arc(mx, my, mr, 0, 7);
      g.clip();
      for (var i = 0; i < 34; i++) {
        var a = hash(i + 40) * 6.28, d = Math.sqrt(hash(i + 41)) * mr, rr = (5 + Math.pow(hash(i + 42), 2) * 30) * S;
        var x = mx + Math.cos(a) * d, y = my + Math.sin(a) * d;
        var s = g.createRadialGradient(x, y, 0, x, y, rr);
        s.addColorStop(0, 'rgba(150,128,96,.20)');
        s.addColorStop(1, 'rgba(150,128,96,0)');
        g.fillStyle = s;
        g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
      }
      g.restore();
    }

    /* ---------- flight path ---------- */
    var PATH = [[-800, 380], [-60, 345], [330, 278], [760, 232], [1130, 205], [1440, 122], [1760, 62], [2400, 30]];
    function pathY(x) {
      var i = 1;
      while (i < PATH.length - 3 && x > PATH[i + 1][0]) i++;
      var p0 = PATH[i - 1], p1 = PATH[i], p2 = PATH[i + 1], p3 = PATH[i + 2];
      var k = clamp((x - p1[0]) / (p2[0] - p1[0]), 0, 1), d = p2[0] - p1[0];
      var m1 = (p2[1] - p0[1]) / (p2[0] - p0[0]) * d, m2 = (p3[1] - p1[1]) / (p3[0] - p1[0]) * d;
      var k2 = k * k, k3 = k2 * k;
      return (2 * k3 - 3 * k2 + 1) * p1[1] + (k3 - 2 * k2 + k) * m1 + (-2 * k3 + 3 * k2) * p2[1] + (k3 - k2) * m2;
    }
    /* slows as it crosses the moon */
    function leadX(t) {
      var u = clamp(t / FLY, 0, 1);
      return X0 + (X1 - X0) * (u + 0.55 * Math.sin(2 * Math.PI * u) / (2 * Math.PI));
    }
    function place(x, t, bob) {
      var sc = 0.86 + 0.26 * clamp(x / 1440, 0, 1);
      var y = pathY(x) + Math.sin(t * 5.2 + bob) * 3.5;
      var a = Math.atan2(pathY(x + 25) - pathY(x - 25), 50);
      return { x: x, y: y, a: a, sc: sc };
    }
    function toWorld(p, lx, ly) {
      var c = Math.cos(p.a), s = Math.sin(p.a);
      return [p.x + (lx * c - ly * s) * p.sc, p.y + (lx * s + ly * c) * p.sc];
    }

    /* ---------- reindeer and sleigh ---------- */
    var DARK = '#0b0f1f', RIM = '#ffd68c';
    function path(d, col) { g.fillStyle = col; g.fill(new Path2D(d)); }
    function line(d, col, w) { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(new Path2D(d)); }
    function leg(hx, hy, a1, a2, col) {
      var kx = hx + Math.sin(a1) * 19, ky = hy + Math.cos(a1) * 19;
      var fx = kx + Math.sin(a2) * 21, fy = ky + Math.cos(a2) * 21;
      g.fillStyle = col;
      g.beginPath();
      var n = 5 * Math.cos(a1), m = 5 * Math.sin(a1);
      g.moveTo(hx - n, hy + m);
      g.quadraticCurveTo((hx + kx) / 2 - n * 0.9, (hy + ky) / 2 + m, kx - 2, ky);
      g.lineTo(kx + 2, ky);
      g.quadraticCurveTo((hx + kx) / 2 + n * 0.9, (hy + ky) / 2 - m, hx + n, hy - m);
      g.fill();
      line('M' + kx + ' ' + ky + 'L' + fx + ' ' + fy, col, 3.4);
      line('M' + fx + ' ' + fy + 'l' + (Math.sin(a2 + 0.35) * 5) + ' ' + (Math.cos(a2 + 0.35) * 5), col, 4.4);
    }
    function deer(ph, col) {
      var hind = function (o, dx) { var s = Math.sin(ph + o), c = Math.cos(ph + o); leg(-25 + dx, 1, -0.55 - 0.55 * s, -1.05 - 0.55 * s + 0.35 * c, col); };
      var fore = function (o, dx) { var s = Math.sin(ph + 2.4 + o), c = Math.cos(ph + 2.4 + o); leg(23 + dx, 3, 0.8 + 0.45 * s, 0.55 + 0.45 * s - 1.5 * Math.max(0, c), col); };
      hind(0.7, 7); fore(0.7, 6);
      line('M46 -44C46 -56 40 -64 40 -74C40 -79 43 -82 47 -82M43 -60Q49 -63 52 -69', col, 1.7);
      path('M30 -9C17 -17 -4 -11 -19 -14C-33 -17 -41 -6 -37 3C-33 13 -20 12 -8 11C6 15 23 16 32 8C39 2 38 -4 30 -9Z', col);
      path('M16 -11C29 -19 31 -31 37 -42L48 -37C44 -24 45 -10 33 3Z', col);
      path('M35 -40C39 -48 48 -47 52 -42C56 -38 63 -36 64 -31C64 -26 58 -26 53 -28C48 -31 43 -30 39 -31Z', col);
      path('M39 -43Q31 -52 26 -49Q29 -41 38 -38Z', col);
      path('M-35 -10Q-47 -19 -48 -12Q-44 -4 -35 -2Z', col);
      line('M42 -44C36 -57 23 -60 19 -74C17 -83 22 -89 29 -88', col, 3);
      line('M32 -56Q40 -60 41 -70M22 -67Q14 -70 10 -79M19 -78Q24 -81 25 -86M43 -44Q53 -45 57 -55', col, 2.1);
      hind(0, 0); fore(0, 0);
    }
    function drawDeer(p, t, i) {
      var ph = t * 6.4 - i * 1.25;
      var sx = OX + p.x * S, sy = p.y * S, sc = p.sc * S;
      g.save(); g.translate(sx, sy - 2 * sc); g.rotate(p.a); g.scale(sc, sc); deer(ph, RIM); g.restore();
      g.save(); g.translate(sx, sy); g.rotate(p.a); g.scale(sc, sc); deer(ph, DARK);
      line('M19 -13Q22 4 34 8M2 -13Q0 2 5 13', 'rgba(255,205,120,.75)', 1.5);
      g.fillStyle = '#ffe2a8';
      var beads = [[21, -5], [24, 2], [29, 6]];
      for (var b = 0; b < beads.length; b++) { g.beginPath(); g.arc(beads[b][0], beads[b][1], 1.7, 0, 7); g.fill(); }
      if (i === 0) {
        var r = g.createRadialGradient(63, -31, 0, 63, -31, 17);
        r.addColorStop(0, 'rgba(255,120,90,1)');
        r.addColorStop(0.22, 'rgba(255,55,45,.85)');
        r.addColorStop(1, 'rgba(255,40,30,0)');
        g.fillStyle = r;
        g.fillRect(44, -50, 38, 38);
      }
      g.restore();
    }
    function sleigh(t, col, gold) {
      var f = Math.sin(t * 8) * 3, wave = Math.sin(t * 4.5) * 4;
      var red = gold ? '#7a1626' : col, ivory = gold ? '#f1e6cc' : col, sack = gold ? '#2a1c22' : col;
      line('M-64 31L36 31C60 31 70 18 66 8C62 -1 50 3 53 12', col, 4.6);
      line('M-34 16L-30 31M18 18L22 31', col, 4);
      /* tied sack */
      path('M-48 -9C-72 -16 -72 -42 -53 -47L-59 -58C-53 -54 -49 -61 -44 -55C-41 -57 -39 -55 -38 -53L-43 -47C-27 -42 -22 -22 -31 -9Z', sack);
      if (gold) line('M-54 -47L-42 -47M-48 -9C-72 -16 -72 -42 -53 -47', 'rgba(255,208,128,.6)', 1.3);
      /* waving arm */
      line('M8 -28Q22 -34 ' + (24 + wave) + ' -52', red, 7);
      g.fillStyle = gold ? col : '#12141f';
      g.beginPath();
      g.ellipse(24.5 + wave, -57, 4.4, 5.4, wave * 0.08, 0, 7);
      g.fill();
      line('M' + (21 + wave * 0.9) + ' -51.5L' + (27 + wave * 0.9) + ' -50.5', ivory, 3);
      /* coat */
      path('M-14 -2C-22 -20 -15 -35 -1 -37C11 -38 19 -30 20 -18C22 -11 20 -6 20 -2Z', red);
      if (gold) line('M-11 -10Q3 -6 19 -10', '#171019', 3.4);
      /* head, nose, beard, hat */
      g.fillStyle = gold ? '#c98f78' : col;
      g.beginPath();
      g.arc(6, -44, 6.6, 0, 7);
      g.arc(12.6, -43.5, 2.5, 0, 7);
      g.fill();
      path('M9 -42C17 -42 24 -38 ' + (22 + f * 0.4) + ' -31C' + (26 + f * 0.4) + ' -28 21 -24 16 -26C15 -20 7 -21 5 -26C0 -29 0 -37 4 -40C6 -37 8 -38 9 -42Z', ivory);
      path('M-1 -48C1 -59 -8 -62 -15 -57C-21 ' + (-53 + f) + ' -24 ' + (-50 + f) + ' -28 ' + (-45 + f) + 'C-20 ' + (-50 + f) + ' -11 -51 -3 -44Z', red);
      line('M-1 -48Q6 -52 13 -48', ivory, 4);
      g.fillStyle = ivory;
      g.beginPath();
      g.arc(-28, -44 + f, 3.8, 0, 7);
      g.fill();
      /* rein arm */
      line('M1 -28Q14 -15 35 -27', red, 7.5);
      line('M31 -23.5L34 -28.5', ivory, 3);
      g.fillStyle = gold ? '#12141f' : col;
      g.beginPath();
      g.arc(36.5, -28, 3.6, 0, 7);
      g.fill();
      path('M-56 -24C-72 -30 -76 -6 -62 9C-50 22 8 22 34 15C52 9 55 -8 49 -17C43 -4 31 -2 16 -4C-4 -7 -28 -1 -39 -11C-46 -17 -47 -23 -56 -24Z', col);
      if (gold) {
        line('M-58 -19C-68 -20 -67 -6 -57 6C-45 17 6 17 32 10C44 6 49 -2 48 -9', 'rgba(255,208,128,.9)', 1.8);
        line('M-46 2C-36 -8 -26 12 -14 4C-8 -1 -16 -7 -18 -1M8 6C18 -4 30 10 38 0', 'rgba(255,208,128,.65)', 1.2);
        var r = g.createRadialGradient(58, -14, 0, 58, -14, 30);
        r.addColorStop(0, 'rgba(255,240,190,1)');
        r.addColorStop(0.15, 'rgba(255,190,80,.75)');
        r.addColorStop(1, 'rgba(255,170,60,0)');
        g.fillStyle = r;
        g.fillRect(28, -44, 60, 60);
        line('M52 -12L58 -18', col, 2);
      }
    }
    function drawTeam(t) {
      if (t > FLY) return;
      var lx = leadX(t);
      var sp = place(lx - SLEIGH_BACK, t, 4);
      var ds = [0, 1, 2, 3].map(function (i) { return place(lx - i * GAP, t, i); });
      var hand = toWorld(sp, 44, -34);
      var hsx = OX + hand[0] * S, hsy = hand[1] * S;
      g.lineCap = 'round';
      ds.forEach(function (d, i) {
        var c = toWorld(d, 20, -8);
        var csx = OX + c[0] * S, csy = c[1] * S;
        g.strokeStyle = 'rgba(255,208,132,.7)';
        g.lineWidth = Math.max(1, 1.2 * S);
        g.beginPath();
        g.moveTo(hsx, hsy);
        var mx = (hsx + csx) / 2, my = (hsy + csy) / 2 + (20 + i * 3) * S + Math.sin(t * 6 + i) * 4 * S;
        g.quadraticCurveTo(mx, my, csx, csy);
        g.stroke();
      });
      for (var i = 3; i >= 0; i--) drawDeer(ds[i], t, i);
      g.save();
      g.translate(OX + sp.x * S, sp.y * S - 2.2 * sp.sc * S);
      g.rotate(sp.a);
      g.scale(sp.sc * 1.24 * S, sp.sc * 1.24 * S);
      sleigh(t, RIM, false);
      g.restore();
      g.save();
      g.translate(OX + sp.x * S, sp.y * S);
      g.rotate(sp.a);
      g.scale(sp.sc * 1.24 * S, sp.sc * 1.24 * S);
      sleigh(t, DARK, true);
      g.restore();
    }

    /* fine gold dust shed from the runners */
    function drawDust(t) {
      g.save();
      var rate = 300, life = 3.8, first = Math.floor((t - life) * rate), last = Math.floor(t * rate);
      var ss = Math.max(0.8, S);
      for (var k = Math.max(0, first); k <= last; k++) {
        var born = k / rate, age = t - born;
        if (born > FLY || age > life || age < 0) continue;
        var p = place(leadX(born) - SLEIGH_BACK, born, 4), o = toWorld(p, -58, 22), u = age / life;
        var x = OX + (o[0] + (hash(k) - 0.5) * (8 + 46 * u) - 26 * age) * S;
        var y = (o[1] + (hash(k + 1) - 0.5) * (8 + 40 * u) + 22 * age * age) * S;
        var a = Math.pow(1 - u, 1.6) * (0.5 + 0.5 * Math.sin(age * 14 + k));
        var r = (0.7 + 2.3 * Math.pow(hash(k + 2), 3)) * (1 - 0.4 * u) * ss;
        g.fillStyle = 'rgba(255,' + (178 + Math.floor(50 * hash(k + 3))) + ',72,' + a + ')';
        g.beginPath();
        g.arc(x, y, r, 0, 7);
        g.fill();
        if (hash(k + 4) > 0.93) {
          var tw = (5 + 4 * (1 - u)) * ss;
          g.fillRect(x - tw, y - 0.4, tw * 2, 0.8);
          g.fillRect(x - 0.4, y - tw, 0.8, tw * 2);
        }
      }
      g.restore();
    }

    /* ---------- village ---------- */
    /* Local village coords: 1440 wide, y = 0 at the viewport bottom, up is negative */
    var VTOP = 600, VBOT = 12, VHH = VTOP + VBOT;
    var houses = [[-20, 112, 78, 62], [88, 84, 104, 70], [196, 46, 168, 92], [240, 118, 70, 58], [352, 96, 92, 64],
                  [1000, 100, 88, 60], [1096, 92, 108, 72], [1200, 46, 160, 90], [1250, 108, 76, 62], [1362, 100, 96, 68]];
    var windows = [];
    houses.forEach(function (h, n) {
      var x = h[0], w = h[1], hh = h[2], cols = w < 60 ? 1 : 3, rows = Math.floor((hh - 18) / 34);
      for (var c = 0; c < cols; c++) for (var r = 0; r < rows; r++) {
        var wx = x + (w - cols * 10 - (cols - 1) * 17) / 2 + c * 27, wy = -hh + 12 + r * 34;
        windows.push({ x: wx, y: wy, at: FLY, warm: hash(n * 31 + c * 7 + r) });
      }
    });
    function passAt(worldX) {
      for (var t = 0; t <= FLY; t += 0.05) if (leadX(t) - SLEIGH_BACK >= worldX) return t;
      return FLY;
    }
    function hillY(x) { return -102 - 34 * fbm(x * 0.006 + 2); }
    function mountain(ctx, cx, top, halfW, baseY, lightCol, darkCol, snowA) {
      var hgt = baseY - top;
      var gr = ctx.createLinearGradient(0, top, 0, baseY);
      gr.addColorStop(0, lightCol);
      gr.addColorStop(1, darkCol);
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.moveTo(cx - halfW, baseY);
      ctx.lineTo(cx - halfW * 0.34, baseY - hgt * 0.62);
      ctx.lineTo(cx, top);
      ctx.lineTo(cx + halfW * 0.3, baseY - hgt * 0.66);
      ctx.lineTo(cx + halfW, baseY);
      ctx.closePath();
      ctx.fill();
      /* shadowed right face */
      ctx.fillStyle = 'rgba(8,20,42,.32)';
      ctx.beginPath();
      ctx.moveTo(cx, top);
      ctx.lineTo(cx + halfW * 0.3, baseY - hgt * 0.66);
      ctx.lineTo(cx + halfW, baseY);
      ctx.lineTo(cx + halfW * 0.1, baseY);
      ctx.closePath();
      ctx.fill();
      /* jagged snow cap */
      var capH = hgt * 0.42, sw = halfW * 0.42;
      var s = ctx.createLinearGradient(0, top, 0, top + capH);
      s.addColorStop(0, 'rgba(228,240,255,' + snowA + ')');
      s.addColorStop(1, 'rgba(116,150,196,' + (snowA * 0.4) + ')');
      ctx.fillStyle = s;
      ctx.beginPath();
      ctx.moveTo(cx, top);
      ctx.lineTo(cx + sw, top + capH);
      ctx.lineTo(cx + sw * 0.55, top + capH * 0.84);
      ctx.lineTo(cx + sw * 0.24, top + capH * 1.16);
      ctx.lineTo(cx, top + capH * 0.88);
      ctx.lineTo(cx - sw * 0.3, top + capH * 1.18);
      ctx.lineTo(cx - sw * 0.6, top + capH * 0.82);
      ctx.lineTo(cx - sw, top + capH);
      ctx.closePath();
      ctx.fill();
    }
    function pine(ctx, x, base, h, col, snow) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(x, base - h);
      var n = 7, i;
      for (i = 1; i <= n; i++) {
        var w = h * 0.24 * i / n + 3, y = base - h + h * 0.93 * i / n;
        ctx.quadraticCurveTo(x + w * 0.4, y - 6, x + w, y + 3);
        ctx.lineTo(x + w * 0.45, y - 3);
      }
      ctx.lineTo(x, base);
      for (i = n; i >= 1; i--) {
        var w2 = h * 0.24 * i / n + 3, y2 = base - h + h * 0.93 * i / n;
        ctx.lineTo(x - w2 * 0.45, y2 - 3);
        ctx.lineTo(x - w2, y2 + 3);
        ctx.quadraticCurveTo(x - w2 * 0.4, y2 - 6, x - w2 * 0.15, y2 - h / n);
      }
      ctx.fill();
      if (snow) {
        ctx.strokeStyle = 'rgba(175,200,240,.28)';
        ctx.lineWidth = 1.4;
        for (i = 2; i <= n; i++) {
          var w3 = h * 0.24 * i / n + 3, y3 = base - h + h * 0.93 * i / n;
          ctx.beginPath();
          ctx.moveTo(x - w3 * 0.85, y3 + 1);
          ctx.quadraticCurveTo(x - w3 * 0.35, y3 - 5, x - 1, y3 - h / n * 0.8);
          ctx.stroke();
        }
      }
    }
    /* Village base is static; draw it once per resize into an offscreen layer. */
    function buildVillage() {
      var pxW = Math.max(1, Math.round(vw * dpr));
      var scaleX = pxW / 1440;
      var pxH = Math.max(1, Math.round(VHH * scaleX));
      vc = makeLayer(pxW, pxH);
      var n = vc.getContext('2d');
      var i;
      n.setTransform(scaleX, 0, 0, scaleX, 0, VTOP * scaleX);
      /* aurora light on the horizon behind the mountains */
      var haze = n.createRadialGradient(720, -210, 20, 720, -210, 660);
      haze.addColorStop(0, 'rgba(74,190,170,.22)');
      haze.addColorStop(0.55, 'rgba(70,130,160,.10)');
      haze.addColorStop(1, 'rgba(20,40,70,0)');
      n.fillStyle = haze;
      n.fillRect(0, -420, 1440, 420);
      /* far snowy range */
      [[330, -330, 190], [690, -320, 220], [1120, -345, 200]].forEach(function (p) {
        mountain(n, p[0], p[1], p[2], -150, '#2d4f76', '#1c3858', 0.5);
      });
      /* near mountains: tall peaks left and right of the card */
      [[70, -430, 165], [215, -565, 215], [390, -470, 185], [530, -390, 165],
       [900, -400, 170], [1055, -555, 220], [1220, -465, 185], [1370, -520, 195],
       [640, -330, 170], [790, -315, 160]].forEach(function (p) {
        mountain(n, p[0], p[1], p[2], -140, '#3b6089', '#122744', 0.72);
      });
      /* haze at the foot of the peaks */
      var mist = n.createLinearGradient(0, -205, 0, -95);
      mist.addColorStop(0, 'rgba(16,36,66,0)');
      mist.addColorStop(1, 'rgba(16,36,66,.85)');
      n.fillStyle = mist;
      n.fillRect(0, -205, 1440, 110);
      /* hill */
      n.fillStyle = '#10213f';
      n.beginPath();
      n.moveTo(0, 12);
      for (var x = 0; x <= 1440; x += 16) n.lineTo(x, hillY(x));
      n.lineTo(1440, 12);
      n.fill();
      /* snow ground along the bottom */
      var snowG = n.createLinearGradient(0, -30, 0, 12);
      snowG.addColorStop(0, 'rgba(61,88,127,0)');
      snowG.addColorStop(0.45, '#3d587f');
      snowG.addColorStop(1, '#9fb6d6');
      n.fillStyle = snowG;
      n.beginPath();
      n.moveTo(-20, 12);
      n.lineTo(-20, -24);
      for (var sx = -20; sx <= 1460; sx += 20) n.lineTo(sx, -24 + 9 * Math.sin(sx * 0.011 + 1) + 7 * fbm(sx * 0.008));
      n.lineTo(1460, 12);
      n.closePath();
      n.fill();
      /* small pines on the hill */
      for (i = 0; i < 90; i++) {
        var tx = hash(i + 70) * 1440;
        pine(n, tx, hillY(tx) + 26, 30 + 34 * hash(i + 71), '#0d1b36', false);
      }
      /* houses */
      houses.forEach(function (h) {
        var hx = h[0], w = h[1], hh = h[2], rh = h[3];
        var top = -hh, spire = w < 60, peak = spire ? rh * 1.35 : rh, ax = hx + w / 2, ay = top - peak;
        n.fillStyle = '#081126';
        n.fillRect(hx, top, w, hh);
        n.beginPath();
        n.moveTo(hx - 8, top + 3);
        n.lineTo(ax, ay);
        n.lineTo(hx + w + 8, top + 3);
        n.fill();
        var snow = n.createLinearGradient(0, ay, 0, top);
        snow.addColorStop(0, '#9fb6dc');
        snow.addColorStop(1, '#3b527f');
        n.fillStyle = snow;
        n.beginPath();
        n.moveTo(hx - 10, top + 3);
        n.lineTo(ax, ay - 2);
        n.lineTo(hx + w + 10, top + 3);
        var drip = spire ? 5 : 11;
        for (i = 10; i >= 0; i--) {
          var px = hx - 10 + (w + 20) * i / 10;
          var edge = top + 3 - peak * (1 - Math.abs(px - ax) / (w / 2 + 10));
          n.lineTo(px, Math.min(top + 6, edge + drip + 7 * hash(hx + i)));
        }
        n.fill();
        if (!spire) {
          n.fillStyle = '#081126';
          n.fillRect(hx + w * 0.72, top - rh * 0.72, 11, 30);
          n.fillStyle = '#8ea6cf';
          n.beginPath();
          n.roundRect(hx + w * 0.72 - 2, top - rh * 0.72 - 5, 15, 7, 3);
          n.fill();
        }
        /* warm string lights along the eaves */
        var lights = spire ? 4 : 9;
        for (var li = 0; li < lights; li++) {
          var lx = hx + 8 + (w - 16) * li / (lights - 1);
          n.fillStyle = 'rgba(255,214,140,.8)';
          n.beginPath();
          n.arc(lx, top + 6, 1.3, 0, 7);
          n.fill();
        }
      });
      /* warm light pools on the snow in front of the houses */
      n.save();
      n.globalCompositeOperation = 'lighter';
      houses.forEach(function (h) {
        var px = h[0] + h[1] / 2, r = h[1] * 1.15;
        var pool = n.createRadialGradient(px, -6, 0, px, -6, r);
        pool.addColorStop(0, 'rgba(255,184,96,.22)');
        pool.addColorStop(1, 'rgba(255,184,96,0)');
        n.fillStyle = pool;
        n.fillRect(px - r, -6 - r, r * 2, r * 2);
      });
      n.restore();
      /* foreground pines, with tall ones framing the left and right edges */
      [[36, 2, 150], [176, 8, 96], [330, 6, 124], [392, 10, 170], [1048, 10, 168], [1180, 8, 100],
       [1338, 6, 150], [104, 10, 300], [1360, 10, 320], [24, 8, 540], [1418, 8, 560]]
        .forEach(function (p) { pine(n, p[0], p[1], p[2], '#040a19', true); });
    }
    function drawVillage(t) {
      if (!vc) return;
      g.drawImage(vc, 0, vh - VTOP * VS, vw, VHH * VS);
      var fade = 1 - smooth((t - (LOOP - 1.6)) / 1.4);
      var xK = vw / 1440;
      for (var i = 0; i < windows.length; i++) {
        var w = windows[i];
        var passed = smooth((t - w.at - w.warm * 0.5) / 0.45) * fade;
        var lit = Math.max(w.warm > 0.72 ? 0.55 : 0.08, passed);
        var wx = w.x * xK, wy = vh + w.y * VS;
        var ww = 10 * xK, wh = 16 * VS;
        if (lit > 0.2) {
          var gx = wx + ww / 2, gy = wy + wh / 2;
          var r = g.createRadialGradient(gx, gy, 0, gx, gy, 30 * VS);
          r.addColorStop(0, 'rgba(255,180,80,' + (0.34 * lit) + ')');
          r.addColorStop(1, 'rgba(255,180,80,0)');
          g.fillStyle = r;
          g.fillRect(gx - 30 * VS, gy - 30 * VS, 60 * VS, 60 * VS);
        }
        g.fillStyle = 'rgba(255,' + (185 + Math.floor(35 * w.warm)) + ',105,' + lit + ')';
        g.fillRect(wx, wy, ww, wh);
        g.fillStyle = '#081126';
        g.fillRect(wx + ww * 0.43, wy, Math.max(1, ww * 0.14), wh);
        g.fillRect(wx, wy + wh * 0.44, ww, Math.max(1, wh * 0.09));
      }
    }

    /* ---------- snow and paper grain ---------- */
    function drawSnow(t) {
      [[150, 0.8, 9, 0.35], [70, 1.6, 17, 0.55], [22, 3, 30, 0.4]].forEach(function (cfg, l) {
        var count = cfg[0], r = cfg[1], v = cfg[2], a = cfg[3];
        g.fillStyle = '#eef4ff';
        for (var i = 0; i < count; i++) {
          var s = i + l * 500;
          var y = (hash(s + 1) * vh + t * (vh / LOOP) * Math.max(1, Math.round(v / 14))) % vh;
          var x = (hash(s) * vw + Math.sin(t * (2 * Math.PI / LOOP) * (1 + (i % 3)) + s) * (6 + l * 6) + vw) % vw;
          g.globalAlpha = a;
          g.beginPath();
          g.arc(x, y, r * (0.6 + 0.7 * hash(s + 2)), 0, 7);
          g.fill();
        }
      });
      g.globalAlpha = 1;
    }
    var grain = makeLayer(240, 240);
    (function () {
      var x = grain.getContext('2d'), d = x.createImageData(240, 240);
      for (var i = 0; i < d.data.length; i += 4) {
        var v = hash(i * 0.37) * 255;
        d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
        d.data[i + 3] = 255;
      }
      x.putImageData(d, 0, 0);
    })();
    function drawGrain() {
      g.save();
      g.globalAlpha = 0.07;
      g.globalCompositeOperation = 'overlay';
      g.fillStyle = g.createPattern(grain, 'repeat');
      g.fillRect(0, 0, vw, vh);
      g.restore();
    }

    function render(time) {
      var t = ((time % LOOP) + LOOP) % LOOP;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      var lx = leadX(t);
      var wakeX = lx - SLEIGH_BACK + 180;
      drawSky(t);
      drawAurora(t, wakeX, t > FLY ? 0 : 1);
      drawMoon();
      drawDust(t);
      drawTeam(t);
      drawVillage(t);
      drawSnow(t);
      drawGrain();
    }

    function resize() {
      vw = Math.max(1, window.innerWidth);
      vh = Math.max(1, window.innerHeight);
      dpr = Math.min(1.5, window.devicePixelRatio || 1);
      cv.width = Math.max(1, Math.round(vw * dpr));
      cv.height = Math.max(1, Math.round(vh * dpr));
      cv.style.width = vw + 'px';
      cv.style.height = vh + 'px';
      /* World scale: full 1440-wide scene on laptop; zoom in on the moon on phones */
      S = Math.max(vw / 1440, 0.42);
      OX = vw * 0.542 - MX * S;
      VS = clamp(vw / 1440, 0.5, 1.2);
      X0 = (-OX / S) - 100;
      X1 = ((vw - OX) / S) + 640;
      aur = makeLayer(Math.ceil(vw / AS), Math.ceil(vh / AS));
      ag = aur.getContext('2d');
      glow = makeLayer(Math.ceil(vw / 20), Math.ceil(vh / 20));
      gg = glow.getContext('2d');
      buildVillage();
      for (var i = 0; i < windows.length; i++) {
        var w = windows[i];
        w.at = passAt(((w.x / 1440) * vw - OX) / S);
      }
      if (calm.matches) render(6.2);
    }

    var raf = 0, start = null, prev = -1;
    function tick(now) {
      if (start === null) start = now;
      if (now - prev > 32) {
        prev = now;
        render((now - start) / 1000);
      }
      raf = requestAnimationFrame(tick);
    }
    function run() {
      cancelAnimationFrame(raf);
      start = null;
      prev = -1;
      if (calm.matches) render(6.2);
      else raf = requestAnimationFrame(tick);
    }
    if (calm.addEventListener) calm.addEventListener('change', run);
    window.addEventListener('resize', function () {
      resize();
      if (!calm.matches) render(0);
    });
    resize();
    run();
  })();

  // ---------------------------------------------------------------------
  // Card garland and glass baubles (canvas over the top of the card)
  // ---------------------------------------------------------------------
  (function garland() {
    var cv = document.getElementById('garland');
    if (!cv) return;
    var g = cv.getContext('2d');
    var calm = window.matchMedia('(prefers-reduced-motion: reduce)');

    /* Canonical box: the card panel is 650 wide from x 395..1045, y 450..600 */
    var BW = 650, BH = 150, BX = 395, BY = 444, CX = 395, CY = 450, CW = 650, LOOP = 15;
    var W = 650, H = 150, k = 1, dpr = 1, needles = null;
    var greens = ['#0f3327', '#17462f', '#1f5a39', '#2b6c46', '#12392e'];

    function garlandY(x) {
      var u = (x - CX) / CW;
      return CY + 4 + 20 * Math.abs(Math.sin(u * Math.PI * 2));
    }
    function buildNeedles() {
      var nw = Math.max(1, Math.round(W * dpr)), nh = Math.max(1, Math.round(H * dpr));
      needles = makeLayer(nw, nh);
      var n = needles.getContext('2d');
      var sx = nw / BW, sy = nh / BH;
      n.setTransform(sx, 0, 0, sy, -BX * sx, -BY * sy);
      n.lineCap = 'round';
      var i;
      for (i = 0; i < 2600; i++) {
        var x = CX - 6 + hash(i + 200) * (CW + 12), y = garlandY(x) + (hash(i + 201) - 0.5) * 15;
        var a = (hash(i + 202) > 0.5 ? 0 : Math.PI) + (hash(i + 203) - 0.35) * 1.7, l = 8 + 12 * hash(i + 204);
        n.strokeStyle = greens[i % greens.length];
        n.lineWidth = 1.2;
        n.beginPath();
        n.moveTo(x, y);
        n.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l * 0.8);
        n.stroke();
      }
      for (i = 0; i < 260; i++) {
        var fx = CX + hash(i + 900) * CW, fy = garlandY(fx) - 6 + hash(i + 901) * 6;
        n.fillStyle = 'rgba(214,230,255,.34)';
        n.beginPath();
        n.arc(fx, fy, 0.8 + hash(i + 902), 0, 7);
        n.fill();
      }
    }
    function render(time) {
      var t = ((time % LOOP) + LOOP) % LOOP;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      /* evergreen needles (cached) */
      if (needles) g.drawImage(needles, 0, 0, W, H);
      /* warm lights along the garland */
      g.save();
      g.scale(k, k);
      g.translate(-BX, -BY);
      g.globalCompositeOperation = 'lighter';
      for (var i = 0; i < 19; i++) {
        var x = CX + 16 + i * (CW - 32) / 18, y = garlandY(x) + (hash(i + 50) - 0.5) * 12;
        var a = 0.7 + 0.3 * Math.sin(t * 2.2 + hash(i) * 9);
        var r = g.createRadialGradient(x, y, 0, x, y, 10);
        r.addColorStop(0, 'rgba(255,242,200,' + a + ')');
        r.addColorStop(0.2, 'rgba(255,160,60,' + (0.6 * a) + ')');
        r.addColorStop(1, 'rgba(255,170,60,0)');
        g.fillStyle = r;
        g.fillRect(x - 13, y - 13, 26, 26);
      }
      g.restore();
    }
    function resize() {
      W = cv.clientWidth || 650;
      H = cv.clientHeight || Math.round(W * BH / BW);
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.max(1, Math.round(W * dpr));
      cv.height = Math.max(1, Math.round(H * dpr));
      k = W / BW;
      buildNeedles();
      if (calm.matches) render(6.2);
    }
    var raf = 0, start = null, prev = -1;
    function tick(now) {
      if (start === null) start = now;
      if (now - prev > 32) {
        prev = now;
        render((now - start) / 1000);
      }
      raf = requestAnimationFrame(tick);
    }
    function run() {
      cancelAnimationFrame(raf);
      start = null;
      prev = -1;
      if (calm.matches) render(6.2);
      else raf = requestAnimationFrame(tick);
    }
    if (calm.addEventListener) calm.addEventListener('change', run);
    window.addEventListener('resize', function () {
      resize();
      if (!calm.matches) render(0);
    });
    resize();
    run();
  })();

  // ---------------------------------------------------------------------
  // Photo gallery
  // ---------------------------------------------------------------------
  (function gallery() {
    var section = document.getElementById('gallery');
    var slidesEl = document.getElementById('slides');
    var dotsEl = document.getElementById('dots');
    if (!section || !slidesEl || !dotsEl) return;

    var photos = [];
    var index = 0;
    var timer = null;
    var INTERVAL = 5000;

    function show(i) {
      index = ((i % photos.length) + photos.length) % photos.length;
      var slides = slidesEl.children;
      for (var n = 0; n < slides.length; n++) {
        slides[n].classList.toggle('active', n === index);
      }
      var dots = dotsEl.children;
      for (var d = 0; d < dots.length; d++) {
        dots[d].classList.toggle('active', d === index);
        dots[d].setAttribute('aria-current', d === index ? 'true' : 'false');
      }
    }

    function stop() {
      if (timer) clearInterval(timer);
      timer = null;
    }

    function start() {
      stop();
      if (photos.length > 1 && !reduceMotion) {
        timer = setInterval(function () { show(index + 1); }, INTERVAL);
      }
    }

    function restart() {
      show(index);
      start();
    }

    photos = [];
    slidesEl.textContent = '';
    dotsEl.textContent = '';

    fetch('/api/photos')
      .then(function (res) {
        if (!res.ok) throw new Error('bad status');
        return res.json();
      })
      .then(function (data) {
        photos = (data && data.photos) || [];
        if (!photos.length) return;

        photos.forEach(function (p, i) {
          var img = document.createElement('img');
          img.src = p.url || '/uploads/' + p.id;
          img.alt = p.filename ? 'Photo: ' + p.filename : 'Photo ' + (i + 1);
          img.decoding = 'async';
          img.loading = i === 0 ? 'eager' : 'lazy';
          slidesEl.appendChild(img);
        });

        if (photos.length > 1) {
          photos.forEach(function (_, i) {
            var dot = document.createElement('button');
            dot.type = 'button';
            dot.className = 'dot';
            dot.setAttribute('aria-label', 'Photo ' + (i + 1));
            dot.addEventListener('click', function () {
              index = i;
              restart();
            });
            dotsEl.appendChild(dot);
          });

          var prev = section.querySelector('.prev');
          var next = section.querySelector('.next');
          if (prev) prev.addEventListener('click', function () { show(index - 1); start(); });
          if (next) next.addEventListener('click', function () { show(index + 1); start(); });
        } else {
          section.classList.add('single');
        }

        show(0);
        section.hidden = false;
        var fallback = document.querySelector('.family');
        if (fallback) fallback.hidden = true;
        start();
      })
      .catch(function () {
        // No photos or API unavailable: keep the gallery hidden.
      });
  })();

  // ---------------------------------------------------------------------
  // Reply form
  // ---------------------------------------------------------------------
  (function replyForm() {
    var form = document.getElementById('reply-form');
    if (!form) return;

    var statusEl = document.getElementById('reply-status');
    var thanksEl = document.getElementById('thanks');
    var nameInput = form.elements.namedItem('name');
    var messageInput = form.elements.namedItem('message');
    var counter = document.getElementById('msg-count');
    var sendBtn = form.querySelector('button[type="submit"]');
    var emojiButtons = Array.prototype.slice.call(form.querySelectorAll('.emoji'));
    var selectedEmoji = '';

    emojiButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var wasOn = btn.getAttribute('aria-pressed') === 'true';
        emojiButtons.forEach(function (b) {
          b.setAttribute('aria-pressed', 'false');
        });
        if (wasOn) {
          selectedEmoji = '';
        } else {
          btn.setAttribute('aria-pressed', 'true');
          selectedEmoji = btn.getAttribute('data-emoji') || '';
        }
      });
    });

    function updateCounter() {
      if (counter) counter.textContent = String(messageInput.value.length);
    }
    messageInput.addEventListener('input', updateCounter);
    updateCounter();

    function setStatus(text, isError) {
      statusEl.textContent = text || '';
      statusEl.className = isError ? 'status error' : 'status';
    }

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      setStatus('', false);

      var name = nameInput.value.trim();
      var message = messageInput.value.trim();

      if (!name) {
        setStatus('Please add your name.', true);
        nameInput.focus();
        return;
      }
      if (!message) {
        setStatus('Please write a short message.', true);
        messageInput.focus();
        return;
      }

      sendBtn.disabled = true;
      sendBtn.textContent = 'Sending…';

      fetch('/api/replies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name, message: message, emoji: selectedEmoji })
      })
        .then(function (res) {
          return res
            .json()
            .catch(function () { return {}; })
            .then(function (data) {
              if (!res.ok) {
                throw new Error((data && data.error) || 'Something went wrong. Please try again.');
              }
              return data;
            });
        })
        .then(function () {
          form.hidden = true;
          var nameOut = thanksEl.querySelector('.thanks-name');
          if (nameOut) nameOut.textContent = name;
          thanksEl.hidden = false;
          thanksEl.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' });
        })
        .catch(function (err) {
          setStatus(err.message || 'Something went wrong. Please try again.', true);
          sendBtn.disabled = false;
          sendBtn.textContent = 'Send reply';
        });
    });
  })();
})();
