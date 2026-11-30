// Damage slicks: full-screen, swipeable slide sets (Roof / Paint & Stucco / Windows) to show homeowners
(function(){
  var H = document.documentElement;
  if (H.classList.contains("wl-app") && !H.classList.contains("wl-mine")) { var b0 = document.getElementById("slicksBtn"); if (b0) b0.remove(); return; }
  var SETS = {
    roof:    { name: "Roof", n: 10, ic: "\ud83c\udfe0", sub: "Shingles \u00b7 leaks \u00b7 wood", bg: "#E8B04A" },
    stucco:  { name: "Paint & Stucco", n: 10, ic: "\ud83e\uddf1", sub: "Cracks \u00b7 stucco cancer", bg: "#E2672B" },
    windows: { name: "Windows", n: 8, ic: "\ud83e\ude9f", sub: "Fog \u00b7 drafts \u00b7 frames", bg: "#F3EFE7" },
    cards:   { name: "Slick cards", n: 18, ic: "\ud83d\uddc2\ufe0f", sub: "All 18 cards", bg: "#C3CDD3" },
    flyer:   { name: "Flyer", n: 2, ic: "\ud83d\udcc4", sub: "Front \u00b7 back \u00b7 QR code", bg: "#9FB3C2" }
  };
  var ORDER = document.documentElement.classList.contains("wl-mine") ? ["roof", "stucco", "windows"] : ["roof", "stucco", "windows", "flyer"];   // the flyer is SoCal's: not in Home Connector
  // preview of the new roof pitch slides + tap-a-photo: open the app once with ?slxpreview=1 (or =0 to turn off)
  var PV = false; try { var q = (location.search.match(/slxpreview=(\d)/) || [])[1]; if (q) localStorage.setItem("slx_preview", q); PV = localStorage.getItem("slx_preview") === "1"; } catch(e){}
  var CPV = PV;   // preview flag still controls new squares (slick cards)
  ORDER.splice(3, 0, "cards");   // slick cards: live
  PV = true;   // live: pitch slides + tap-a-photo for everyone
  var PH = PV ? {"roof": [[], [["missing", 0.0889, 0.2515, 0.2648, 0.4352, "Missing shingles"], ["ridge", 0.3676, 0.2515, 0.2648, 0.4352, "Damaged ridge caps"], ["mold", 0.6463, 0.2515, 0.2648, 0.4352, "Dark streaks"]], [["dead_a", 0.0889, 0.2515, 0.4042, 0.2176, "Worn shingles"], ["dead_b", 0.5069, 0.2515, 0.4042, 0.2176, "What protects a shingle"], ["dead_c", 0.0889, 0.525, 0.4042, 0.2176, "Granules: new vs. 10 years"], ["dead_d", 0.5069, 0.525, 0.4042, 0.2176, "Exposed fiberglass = dead shingles"]], [], [["leak_c", 0.0889, 0.2025, 0.4042, 0.3889, "What people expect: a stain on the ceiling"], ["leak_b", 0.5069, 0.2025, 0.4042, 0.3889, "What happens first: water gets under the shingles"]], [["leak_a", 0.0889, 0.2515, 0.4042, 0.3889, "Wet, stained insulation"], ["leak_d", 0.5069, 0.2515, 0.4042, 0.3889, "Stained, rotting decking"]], [], [["wood_a", 0.0889, 0.2117, 0.4042, 0.2778, "Rotted roof decking"], ["wood_b", 0.5069, 0.2117, 0.4042, 0.2778, "Sections of decking replaced"], ["wood_c", 0.0889, 0.5454, 0.4042, 0.2778, "Eaves and rafters exposed"], ["wood_d", 0.5069, 0.5454, 0.4042, 0.2778, "New wood going down"]], [], []], "stucco": [[], [["stucco_a", 0.0889, 0.2025, 0.4042, 0.3981, "Chipping and peeling"], ["stucco_b", 0.5069, 0.2025, 0.4042, 0.3981, "Stucco letting go"]], [["stucco_m", 0.0889, 0.2515, 0.4042, 0.3704, "Efflorescence: white, powdery stains"], ["stucco_c", 0.5069, 0.2515, 0.4042, 0.3704, "Stucco crumbling at the bottom"]], [["framing", 0.0889, 0.2552, 0.4444, 0.4352, "House framing — what’s behind the stucco"]], [], [["wood_c", 0.0889, 0.2515, 0.4042, 0.3704, "Eaves and rafters exposed"], ["wood_a", 0.5069, 0.2515, 0.4042, 0.3704, "Rotted wood"]], [], [], [], []], "windows": [[], [["win_fog", 0.0889, 0.2552, 0.4444, 0.4352, "Foggy glass — the seal has failed"]], [["win_room", 0.0889, 0.2552, 0.4444, 0.4352, "New windows: quiet, bright, comfortable"]], [["win_frame", 0.0889, 0.2552, 0.4444, 0.4352, "Worn frames and tracks"]], [], [], [], []]} : {};
  
  var css = document.createElement("style");
  css.textContent =
    "#slx{position:fixed;inset:0;z-index:99999;background:#14212B;display:flex;flex-direction:column;color:#F3EFE7;font-family:-apple-system,system-ui,sans-serif;-webkit-user-select:none;user-select:none}" +
    "#slx[hidden]{display:none}" +
    "#slx .bar{display:flex;align-items:center;gap:8px;padding:calc(env(safe-area-inset-top) + 8px) 12px 8px;flex:0 0 auto}" +
    "#slx .ttl{flex:1;font-weight:900;font-size:15px;letter-spacing:2px;text-transform:uppercase;color:#E2672B}" +
    "#slx .nl{border:0;width:40px;height:40px;border-radius:20px;padding:0;font-size:26px;font-weight:600;line-height:1;background:#1e2a35;color:#fff}" +
    "#slx .pen{border:0;width:40px;height:40px;border-radius:20px;background:#1e2a35;color:#fff;font-size:18px}" +
    "#slxF .fpen{position:absolute;top:calc(env(safe-area-inset-top) + 10px);right:68px;border:0;background:#E2672B;color:#14212B;font-weight:800;font-size:15px;height:44px;padding:0 16px;border-radius:22px}" +
    "#slxD{position:fixed;inset:0;z-index:100001;touch-action:none}#slxD[hidden]{display:none}#slxD canvas{position:absolute;inset:0;width:100%;height:100%}" +
    "#slxD .dt{position:absolute;left:50%;bottom:calc(env(safe-area-inset-bottom) + 14px);transform:translateX(-50%);display:flex;gap:8px;background:rgba(20,33,43,.92);padding:8px;border-radius:30px;box-shadow:0 6px 20px rgba(0,0,0,.35)}" +
    "#slxD .dt button{border:0;height:44px;min-width:44px;border-radius:22px;font-weight:800;font-size:14px;padding:0 12px;background:#2a3a48;color:#fff}" +
    "#slxD .dt .cl{width:44px;padding:0;border:3px solid transparent}#slxD .dt .cl.on{border-color:#fff}" +
    "#slxD .dt .dn{background:#E2672B;color:#14212B}" +
    "#slx .sh{border:0;border-radius:6px;padding:10px 14px;font-weight:800;font-size:14px;background:#E2672B;color:#14212B;white-space:nowrap}" +
    "#slx .back{border:0;border-radius:6px;padding:10px 14px;font-weight:800;font-size:14px;background:#1e2a35;color:#F3EFE7}" +
    "#slx .pick.p2{display:block;overflow:auto}" +
    "#slx .p2 .ph{margin:4px 0 10px;font-weight:900;font-size:14px;letter-spacing:2px;text-transform:uppercase;color:#E2672B}" +
    "#slx .wsee{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:22px}" +
    "#slx .ws{border:0;padding:0;background:#1e2a35;border-radius:12px;overflow:hidden;text-align:left;color:#F3EFE7;font-family:inherit}" +
    "#slx .ws img{display:block;width:100%;height:92px;object-fit:cover}" +
    "#slx .ws b{display:block;padding:9px 10px;font-size:15px;font-weight:800}" +
    "#slx .ws:active{transform:scale(.97)}" +
    "#slx .sqs{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px}" +
    "#slx .p2 .sq{aspect-ratio:auto;min-height:78px;padding:10px 12px;flex-direction:row;align-items:center;justify-content:flex-start;gap:10px}" +
    "#slx .p2 .sq i{flex:0 0 auto;font-size:30px;align-self:center}#slx .p2 .sq b{font-size:15px}#slx .p2 .sq small{display:none}" +
    "@media (max-width:600px){#slx .wsee{grid-template-columns:repeat(2,minmax(0,1fr))}#slx .sqs{grid-template-columns:repeat(2,minmax(0,1fr))}#slx .p2 .sq{min-height:64px}}" +
    "#slx .pick{flex:1;display:grid;grid-template-columns:repeat(4,1fr);gap:18px;padding:16px 20px calc(env(safe-area-inset-bottom) + 20px);align-content:center;overflow:auto}" +
    "#slx .sq{aspect-ratio:1;border:0;border-radius:6px;display:flex;flex-direction:column;justify-content:flex-end;align-items:flex-start;text-align:left;padding:20px;color:#14212B;font-family:inherit}" +
    "#slx .sq i{font-style:normal;font-size:clamp(44px,8vw,80px);flex:1;align-self:center;display:flex;align-items:center}" +
    "#slx .sq b{font-size:clamp(20px,3vw,30px);font-weight:900;text-transform:uppercase;line-height:1.05}" +
    "#slx .sq small{font-size:14px;font-weight:700;opacity:.8;margin-top:6px}" +
    "#slx .sq span{display:flex;flex-direction:column}" +
    "#slx .sq:active{transform:scale(.97)}" +
    "@media (max-width:600px) and (orientation:portrait){#slx .pick{grid-template-columns:1fr!important;align-content:start}#slx .sq{aspect-ratio:auto;min-height:140px;flex-direction:row;align-items:center;justify-content:flex-start;gap:18px}#slx .sq i{flex:0 0 auto;align-self:center;font-size:56px}#slx .sq span{display:flex;flex-direction:column}}" +
    "#slx .cnt{font-weight:700;font-size:14px;color:#C3CDD3;min-width:48px;text-align:right}" +
    "#slx .x{border:0;background:#1e2a35;color:#fff;font-size:20px;width:40px;height:40px;border-radius:20px}" +
    "#slx .stage{flex:1;display:flex;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;touch-action:none;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;scrollbar-width:none}" +
    "#slx .stage::-webkit-scrollbar{display:none}" +
    "#slx .sl{flex:0 0 100%;height:100%;scroll-snap-align:center;display:flex;align-items:center;justify-content:center;padding:0 0 calc(env(safe-area-inset-bottom) + 8px)}" +
    "#slx .sl{overflow:hidden}#slx .sl img{max-width:100%;max-height:100%;object-fit:contain;display:block;will-change:transform;transform-origin:center center}" +
    
    "#slxF{position:fixed;inset:0;z-index:100000;background:#0b1117;display:flex;align-items:center;justify-content:center}" +
    "#slxF[hidden]{display:none}#slxF img{max-width:96vw;max-height:92vh;object-fit:contain;border-radius:10px;box-shadow:0 10px 40px rgba(0,0,0,.5);transition:transform .12s;transform-origin:center center}" +
    "#slxF .fx{position:absolute;top:calc(env(safe-area-inset-top) + 10px);right:14px;border:0;background:#1e2a35;color:#fff;font-size:20px;width:44px;height:44px;border-radius:22px}" +
    ".slx-row{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px}" +
    ".slx-go{flex:1 1 auto;border:0;border-radius:6px;padding:12px 14px;font-weight:800;font-size:15px;background:#14212B;color:#fff}";
  document.head.appendChild(css);
  var root = document.createElement("div"); root.id = "slx"; root.hidden = true;
  root.innerHTML = '<div class="bar"><button class="back">\u25c0 Sets</button><div class="ttl">Damage slicks</div><div class="cnt"></div><button class="pen" aria-label="Draw">\u270f\ufe0f</button><button class="sh" aria-label="Share flyer" style="display:none">\ud83d\udce4 Share</button><button class="nl" aria-label="Add">+</button><button class="x" aria-label="Close">\u2715</button></div>' +
    '<div class="pick">' + ORDER.map(function(k){ var t = SETS[k]; return '<button class="sq" data-set="' + k + '" style="background:' + t.bg + '"><i>' + t.ic + '</i><span><b>' + t.name + '</b><small>' + t.sub + '</small></span></button>'; }).join("") + '</div>' +
    '<div class="stage"></div>';
  document.body.appendChild(root);
  root.querySelector(".pick").style.gridTemplateColumns = "repeat(" + (ORDER.length > 4 ? 3 : ORDER.length) + ",minmax(0,1fr))";
  var F = document.createElement("div"); F.id = "slxF"; F.hidden = true; F.innerHTML = '<img alt=""><button class="fpen" aria-label="Draw">\u270f\ufe0f Draw</button><button class="fx" aria-label="Back">\u2715</button>'; document.body.appendChild(F);
  var ZALL = true;   // live: tap any picture to open it big + pinch/double-tap zoom there (preview until approved)
  var FZ = { s: 1, x: 0, y: 0 }, fP = null, fPan = null, fMoved = false, fLast = 0, fImg = F.querySelector("img");
  function fApply(){ var r = fImg.getBoundingClientRect(), w = r.width / FZ.s, h = r.height / FZ.s, mx = w * (FZ.s - 1) / 2, my = h * (FZ.s - 1) / 2;
    FZ.x = Math.max(-mx, Math.min(mx, FZ.x)); FZ.y = Math.max(-my, Math.min(my, FZ.y)); fImg.style.transform = FZ.s > 1 ? "translate(" + FZ.x + "px," + FZ.y + "px) scale(" + FZ.s + ")" : ""; }
  function fReset(){ FZ = { s: 1, x: 0, y: 0 }; fImg.style.transform = ""; }
  function fDist(a, b){ return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); }
  if (ZALL){
    F.style.touchAction = "none";
    F.addEventListener("touchstart", function(e){ if (!D.hidden) return; fMoved = false;
      if (e.touches.length === 2){ fP = { d: fDist(e.touches[0], e.touches[1]), s: FZ.s }; fMoved = true; }
      else if (e.touches.length === 1 && FZ.s > 1){ fPan = { x: e.touches[0].clientX, y: e.touches[0].clientY, ox: FZ.x, oy: FZ.y }; } }, { passive: true });
    F.addEventListener("touchmove", function(e){ if (!D.hidden) return; e.preventDefault();
      if (fP && e.touches.length === 2){ FZ.s = Math.max(1, Math.min(4, fP.s * fDist(e.touches[0], e.touches[1]) / fP.d)); fApply(); }
      else if (fPan && e.touches.length === 1){ fMoved = true; FZ.x = fPan.ox + e.touches[0].clientX - fPan.x; FZ.y = fPan.oy + e.touches[0].clientY - fPan.y; fApply(); } }, { passive: false });
    F.addEventListener("touchend", function(e){ if (e.touches.length < 2) fP = null; if (!e.touches.length) fPan = null; if (FZ.s < 1.05) fReset(); }, { passive: true });
    F.addEventListener("gesturestart", function(e){ e.preventDefault(); });
  }
  F.addEventListener("click", function(e){
    if (ZALL){
      if (fMoved){ fMoved = false; return; }                                   // a pinch or drag isn't a tap
      var now = Date.now();
      if (e.target === fImg){ if (now - fLast < 320){ fLast = 0; if (FZ.s > 1) fReset(); else { FZ.s = 2.5; fApply(); } return; } fLast = now; return; }   // tap the picture: double-tap zooms
      if (FZ.s > 1){ fReset(); return; }
    }
    fReset(); F.hidden = true; fImg.removeAttribute("src"); });
  // draw on a slide or photo: circle damage, point things out. Drawings are temporary (cleared on Done).
  var DRAW_ON = true;   // live
  var D = document.createElement("div"); D.id = "slxD"; D.hidden = true;
  D.innerHTML = '<canvas></canvas><div class="dt">' + ["#ff3b30", "#ffd60a", "#ffffff"].map(function(c, i){ return '<button class="cl' + (i ? '' : ' on') + '" data-c="' + c + '" style="background:' + c + '" aria-label="Color"></button>'; }).join("") +
    '<button class="un">\u21a9 Undo</button><button class="cr">Clear</button><button class="dn">Done</button></div>';
  document.body.appendChild(D);
  var cv = D.querySelector("canvas"), cx = cv.getContext("2d"), strokes = [], cur2 = null, penColor = "#ff3b30";
  function sizeCv(){ var r = window.devicePixelRatio || 1; cv.width = innerWidth * r; cv.height = innerHeight * r; cx.setTransform(r, 0, 0, r, 0, 0); redraw(); }
  function redraw(){ cx.clearRect(0, 0, cv.width, cv.height); strokes.forEach(function(st){ cx.strokeStyle = st.c; cx.lineWidth = 6; cx.lineCap = "round"; cx.lineJoin = "round"; cx.shadowColor = "rgba(0,0,0,.45)"; cx.shadowBlur = 3; cx.beginPath(); st.p.forEach(function(pt, i){ if (i) cx.lineTo(pt[0], pt[1]); else cx.moveTo(pt[0], pt[1]); }); if (st.p.length === 1){ cx.lineTo(st.p[0][0] + .1, st.p[0][1]); } cx.stroke(); }); }
  function drawStart(){ strokes = []; D.hidden = false; sizeCv(); }
  function drawEnd(){ D.hidden = true; strokes = []; cx.clearRect(0, 0, cv.width, cv.height); }
  cv.addEventListener("pointerdown", function(e){ e.preventDefault(); cv.setPointerCapture(e.pointerId); cur2 = { c: penColor, p: [[e.clientX, e.clientY]] }; strokes.push(cur2); redraw(); });
  cv.addEventListener("pointermove", function(e){ if (!cur2) return; e.preventDefault(); cur2.p.push([e.clientX, e.clientY]); redraw(); });
  ["pointerup", "pointercancel"].forEach(function(t){ cv.addEventListener(t, function(){ cur2 = null; }); });
  D.querySelectorAll(".cl").forEach(function(b){ b.onclick = function(){ penColor = b.getAttribute("data-c"); D.querySelectorAll(".cl").forEach(function(x){ x.classList.toggle("on", x === b); }); }; });
  D.querySelector(".un").onclick = function(){ strokes.pop(); redraw(); };
  D.querySelector(".cr").onclick = function(){ strokes = []; redraw(); };
  D.querySelector(".dn").onclick = drawEnd;
  window.addEventListener("resize", function(){ if (!D.hidden) sizeCv(); });
  F.querySelector(".fx").addEventListener("click", function(e){ e.stopPropagation(); fReset(); F.hidden = true; fImg.removeAttribute("src"); });
  F.querySelector(".fpen").onclick = function(e){ e.stopPropagation(); drawStart(); };
  if (!DRAW_ON){ F.querySelector(".fpen").style.display = "none"; }
  function photoAt(e){   // which photo on the current slide was tapped (only when not zoomed)
    if (!PV || !cur || Z.s > 1 || !PH[cur]) return null; var i = idx(), rows = PH[cur][i]; if (!rows || !rows.length) return null;
    var im = stage.children[i] && stage.children[i].querySelector("img"); if (!im) return null; var r = im.getBoundingClientRect();
    var fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
    for (var j = 0; j < rows.length; j++){ var p = rows[j]; if (fx >= p[1] && fx <= p[1] + p[3] && fy >= p[2] && fy <= p[2] + p[4]) return p; }
    return null;
  }
  var stage = root.querySelector(".stage"), cnt = root.querySelector(".cnt"), pick = root.querySelector(".pick"), ttl = root.querySelector(".ttl"), back = root.querySelector(".back"), shBtn = root.querySelector(".sh"), cur = null;
  function mode(slides){ var pb = root.querySelector(".pen"); if (pb) pb.style.display = (slides && DRAW_ON) ? "" : "none"; pick.style.display = slides ? "none" : ""; stage.style.display = slides ? "" : "none"; back.style.display = slides ? "" : "none"; cnt.style.display = slides ? "" : "none"; }
  function picker(){ shBtn.style.display = "none"; cur = null; stage.innerHTML = ""; ttl.textContent = "Damage slicks"; mode(false); }
  function idx(){ return Math.round(stage.scrollLeft / Math.max(1, stage.clientWidth)); }
  function upd(){ if (cur) cnt.textContent = (idx() + 1) + " / " + SETS[cur].n; }
  function load(set){
    cur = set;
    ttl.textContent = SETS[set].name; mode(true);
    shBtn.style.display = (set === "flyer") ? "" : "none";
    var h = ""; for (var i = 1; i <= SETS[set].n; i++){ var f = (i < 10 ? "0" : "") + i;
      h += '<div class="sl"><img ' + (i <= 2 ? "" : 'loading="lazy" ') + 'src="slicks/sets/' + (SETS[set].dir || set) + "/" + f + '.jpg?v=5" alt="' + SETS[set].name + ' slide ' + i + '"></div>'; }
    Z = { s: 1, x: 0, y: 0, img: null }; stage.style.overflowX = ""; stage.innerHTML = h; stage.scrollLeft = 0; upd();
  }
  function go(d){ zreset(); var i = Math.max(0, Math.min(SETS[cur].n - 1, idx() + d)); stage.scrollTo({ left: i * stage.clientWidth, behavior: "smooth" }); }
  function open(set){ root.hidden = false; document.body.style.overflow = "hidden"; if (SETS[set]) load(set); else picker(); }
  function close(){ drawEnd(); F.hidden = true; root.hidden = true; document.body.style.overflow = ""; stage.innerHTML = ""; cur = null; }
  stage.addEventListener("scroll", upd, { passive: true });
  root.querySelector(".x").onclick = close;
  // swipe to change slides; pinch to zoom (spread = bigger, pinch = smaller); drag to look around while zoomed; double-tap to reset
  var tx = null, ty = null, sl0 = 0, Z = { s: 1, x: 0, y: 0, img: null }, P = null, pan = null, pinched = false, lastTap = 0;
  function zimg(){ var i = Math.round(stage.scrollLeft / Math.max(1, stage.clientWidth)); var sl = stage.children[i]; return sl ? sl.querySelector("img") : null; }
  function zapply(){ if (!Z.img) return; var w = Z.img.clientWidth, h = Z.img.clientHeight, mx = w * (Z.s - 1) / 2, my = h * (Z.s - 1) / 2;
    Z.x = Math.max(-mx, Math.min(mx, Z.x)); Z.y = Math.max(-my, Math.min(my, Z.y));
    Z.img.style.transform = Z.s > 1 ? "translate(" + Z.x + "px," + Z.y + "px) scale(" + Z.s + ")" : ""; stage.style.overflowX = Z.s > 1 ? "hidden" : ""; }
  function zreset(){ if (Z.img){ Z.img.style.transition = "transform .2s"; Z.s = 1; Z.x = Z.y = 0; zapply(); var im = Z.img; setTimeout(function(){ im.style.transition = ""; }, 220); } Z = { s: 1, x: 0, y: 0, img: null }; stage.style.overflowX = ""; }
  function dist(a, b){ return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); }
  stage.addEventListener("touchstart", function(e){
    if (!cur) return;
    if (e.touches.length === 2){ pinched = true; tx = null; var im = zimg(); if (Z.img !== im){ zreset(); Z.img = im; }
      P = { d: dist(e.touches[0], e.touches[1]), s: Z.s, x: Z.x, y: Z.y, mx: (e.touches[0].clientX + e.touches[1].clientX) / 2, my: (e.touches[0].clientY + e.touches[1].clientY) / 2 }; return; }
    if (e.touches.length === 1){ var t = e.touches[0];
      if (Z.s > 1){ pan = { x: t.clientX, y: t.clientY, ox: Z.x, oy: Z.y }; tx = null; }
      else { tx = t.clientX; ty = t.clientY; sl0 = stage.scrollLeft; pinched = false; } }
  }, { passive: true });
  stage.addEventListener("touchmove", function(e){
    if (P && e.touches.length === 2 && Z.img){ e.preventDefault();
      var r = Z.img.getBoundingClientRect(), cx0 = r.left + r.width / 2 - Z.x, cy0 = r.top + r.height / 2 - Z.y;   // image centre when not panned
      var ns = Math.max(1, Math.min(3.5, P.s * dist(e.touches[0], e.touches[1]) / P.d));
      var mx = (e.touches[0].clientX + e.touches[1].clientX) / 2, my = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      Z.x = (P.mx - cx0) - (P.mx - cx0 - P.x) * ns / P.s + (mx - P.mx); Z.y = (P.my - cy0) - (P.my - cy0 - P.y) * ns / P.s + (my - P.my);
      Z.s = ns; zapply(); return; }
    if (pan && e.touches.length === 1 && Z.s > 1){ e.preventDefault(); var t = e.touches[0]; Z.x = pan.ox + (t.clientX - pan.x); Z.y = pan.oy + (t.clientY - pan.y); zapply(); return; }
    if (tx !== null && e.touches.length === 1 && Z.s === 1){ e.preventDefault(); stage.style.scrollSnapType = "none"; stage.scrollLeft = sl0 - (e.touches[0].clientX - tx); }   // slide follows your finger
  }, { passive: false });
  stage.addEventListener("touchend", function(e){
    if (P && e.touches.length < 2){ P = null; if (Z.s < 1.05) zreset(); return; }
    if (pan && e.touches.length === 0){ pan = null; }
    if (e.touches.length === 0 && e.changedTouches.length === 1 && !pinched){ var now = Date.now(); if (now - lastTap < 300){ lastTap = 0; if (Z.s > 1) zreset(); else { Z.img = zimg(); Z.s = 2.2; Z.x = Z.y = 0; if (Z.img){ Z.img.style.transition = "transform .2s"; zapply(); var im = Z.img; setTimeout(function(){ im.style.transition = ""; }, 220); } } tx = null; return; } lastTap = now; }
    if (tx === null || !cur || Z.s > 1) { tx = null; return; } var t = e.changedTouches[0], dx = t.clientX - tx, dy = t.clientY - ty; tx = null;
    var base = Math.round(sl0 / Math.max(1, stage.clientWidth)), i = base;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) i = Math.max(0, Math.min(SETS[cur].n - 1, base + (dx < 0 ? 1 : -1)));
    stage.scrollTo({ left: i * stage.clientWidth, behavior: "smooth" }); setTimeout(function(){ stage.style.scrollSnapType = ""; }, 450);
  }, { passive: true });
  root.addEventListener("gesturestart", function(e){ e.preventDefault(); });   // stop Safari zooming the whole page
  stage.addEventListener("scroll", function(){ if (Z.img && Z.s === 1) Z.img = null; }, { passive: true });
  stage.addEventListener("click", function(e){ if (!cur || Z.s > 1) return;
    var ph = photoAt(e); if (ph){ lastTap = 0; var fi = F.querySelector("img"); fi.src = "slicks/photos/" + ph[0] + ".jpg?v=1"; fi.alt = ph[5] || ""; F.hidden = false; return; }
    if (ZALL && !(PH[cur] && PH[cur].length)){ var w0 = stage.clientWidth; if (e.clientX >= w0 * 0.2 && e.clientX <= w0 * 0.8){ var im0 = stage.children[idx()] && stage.children[idx()].querySelector("img"); if (im0){ lastTap = 0; var fi0 = F.querySelector("img"); fi0.src = im0.src; fi0.alt = im0.alt || ""; F.hidden = false; return; } } } var w = stage.clientWidth; if (e.clientX < w * 0.25) go(-1); else if (e.clientX > w * 0.75) go(1); });
  root.querySelectorAll(".sq").forEach(function(t){ t.onclick = function(){ load(t.getAttribute("data-set")); }; });
  back.onclick = picker;
  // "What do you see?" buttons: jump straight to the slide for the damage at the door (preview until approved)
  var SEE_ON = true;   // live
  var SEE = [
    ["Roof"], ["Missing shingles","roof",2], ["Ridge caps","cards",16], ["Shiny fiberglass","roof",3], ["Leaks / attic","roof",6], ["Leak inside the home","cards",12],
      ["Toxic mold","roof",7], ["Multiple layers","cards",13], ["Improper valleys","cards",14], ["Rotted wood","roof",8],
    ["Paint & stucco"], ["Peeling paint","stucco",2], ["Fading paint","cards",2], ["Bubbling paint","cards",3], ["Stucco cancer","stucco",3], ["Cracks","stucco",4],
      ["Stud cracks","cards",1], ["Sill plate / diagonal cracks","cards",6], ["Stucco layers","cards",10], ["Peeling fascia","stucco",6], ["Eaves damage","cards",17],
      ["Termites","cards",7], ["Wood damage","cards",8],
    ["Windows"], ["Foggy windows","windows",2], ["Hot / drafty","windows",3], ["Hard to open","windows",4], ["Water around frames","windows",5]];
  if (SEE_ON){
    var sqs = document.createElement("div"); sqs.className = "sqs";
    Array.prototype.slice.call(pick.querySelectorAll(".sq")).forEach(function(b){ sqs.appendChild(b); });
    pick.classList.add("p2"); pick.style.gridTemplateColumns = "";
    var hw = "";
    SEE.forEach(function(x, i){
      if (x.length === 1){ hw += (i ? '</div>' : '') + '<p class="ph">' + (i ? '' : 'What do you see? \u00b7 ') + x[0] + '</p><div class="wsee">'; return; }
      var f = (x[2] < 10 ? "0" : "") + x[2];
      hw += '<button class="ws" data-go="' + x[1] + ':' + x[2] + '"><img loading="lazy" src="slicks/sets/' + (SETS[x[1]].dir || x[1]) + '/' + f + '.jpg?v=5" alt=""' + (x[1] === "cards" ? ' style="object-position:center 30%"' : '') + '><b>' + x[0] + '</b></button>';
    });
    pick.innerHTML = hw + '</div><p class="ph">Full sets</p>';
    pick.appendChild(sqs);
    pick.querySelectorAll("[data-go]").forEach(function(b){ b.onclick = function(){ var g = b.getAttribute("data-go").split(":"), n = +g[1];
      load(g[0]); requestAnimationFrame(function(){ requestAnimationFrame(function(){ stage.scrollLeft = (n - 1) * stage.clientWidth; upd(); }); }); }; });
  }
  var penBtn = root.querySelector(".pen"); penBtn.onclick = drawStart;
  // share the flyer (front + back) from the slicks, with a short text (preview only until approved)
  shBtn.onclick = function(){
    var txt = "Hi, it's Art with SoCal Contractors Exchange. Great meeting you today! Here's our flyer. Scan the QR code for any other projects. Talk soon!";
    Promise.all(["01", "02"].map(function(n, i){ return fetch("slicks/sets/flyer/" + n + ".jpg?v=4").then(function(r){ return r.blob(); }).then(function(bl){ return new File([bl], "SoCal-flyer-" + (i ? "back" : "front") + ".jpg", { type: "image/jpeg" }); }); }))
      .then(function(files){
        if (navigator.canShare && navigator.canShare({ files: files, text: txt })) return navigator.share({ files: files, text: txt });
        files.forEach(function(f){ window.open(URL.createObjectURL(f), "_blank"); });
      }).catch(function(){});
  };
  root.querySelector(".nl").onclick = function(){ close(); var b = document.getElementById("newBtnTop") || document.getElementById("newBtnFab"); if (b) b.click(); };
  window.addEventListener("resize", function(){ if (cur) upd(); });
  document.addEventListener("keydown", function(e){ if (root.hidden || !cur && e.key !== "Escape") return; if (e.key === "Escape") close(); else if (e.key === "ArrowRight") go(1); else if (e.key === "ArrowLeft") go(-1); });
  document.addEventListener("click", function(e){ var b = e.target.closest && e.target.closest("[data-slx]"); if (!b) return; e.preventDefault(); open(b.getAttribute("data-slx")); });
  var btn = document.getElementById("slicksBtn"); if (btn) btn.onclick = function(){ open(); };
  // which sets fit a lead's projects
  window.SLX = { open: open, forLead: function(l){
    var s = {}; (l.interests || []).forEach(function(i){ if (/^Roof/.test(i)) s.roof = 1; else if (/Paint|Stucco|Fascia|Trim/.test(i)) s.stucco = 1; else if (/^Windows/.test(i)) s.windows = 1; });
    var ks = ORDER.filter(function(k){ return s[k]; });
    return ks.length ? '<div class="slx-row">' + ks.map(function(k){ return '<button type="button" class="slx-go" data-slx="' + k + '">📖 Show ' + SETS[k].name.toLowerCase() + ' damage</button>'; }).join("") + '</div>' : "";
  } };
  try { if (window.LG && LG.viewing && LG.viewing()) LG.refreshDetail(); } catch(e){}
})();
