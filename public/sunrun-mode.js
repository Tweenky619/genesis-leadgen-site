// ===== Sunrun mode (Home Connector): turns the lead form into the Sunrun lead sheet =====
// Lead data rides on the lead itself (lead.sr), so it saves and syncs with the rest of the lead.
(function(){
  var $ = function(id){ return document.getElementById(id); };
  if (!$("srPanel")) return;
  var MODE_K = "wl_sr_mode", RT_K = "wl_sr_rtype", RN_K = "wl_sr_rname", NUM_K = "wl_sr_rnum"; var SLOT_K = "wl_sr_slots";
  var TXT = ["sr_rname","sr_rnum","sr_kwh","sr_bill","sr_highkwh","sr_highmonth","sr_yoy","sr_demand","sr_nembal","sr_nemtrue","sr_why","sr_objections"] ;
  var SEL = ["sr_rtype","sr_own","sr_onpeak","sr_provider"];
  var CHK = ["sr_solar","sr_care","sr_medical","sr_pool","sr_ac","sr_ev","sr_senior","sr_allowners","sr_conf","sr_remind","sr_bills"];
  function get(k, d){ try{ var v = localStorage.getItem(k); return v === null ? d : v; }catch(e){ return d; } }
  function put(k, v){ try{ localStorage.setItem(k, v); }catch(e){} }
  function v(id){ var el = $(id); return el ? String(el.value || "").trim() : ""; }
  function c(id){ var el = $(id); return !!(el && el.checked); }
  function num(id){ return parseFloat(v(id).replace(/[^0-9.\-]/g, "")); }
  function esc(s){ return String(s).replace(/[&<>"']/g, function(ch){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]; }); }

  // ---- mode ----
  function isOn(){ return document.documentElement.classList.contains("srm"); }
  function setMode(on){
    document.documentElement.classList.toggle("srm", !!on);
    put(MODE_K, on ? "sunrun" : "hc");
    render();
  }
  document.addEventListener("click", function(e){
    var b = e.target.closest && e.target.closest("[data-srmode]"); if (!b) return;
    setMode(b.getAttribute("data-srmode") === "sunrun");
  });
  if (get(MODE_K, "") === "sunrun") document.documentElement.classList.add("srm");

  // ---- recipient ----
  function isSR(){ return v("sr_rtype") !== "hc"; }
  function rname(){ return v("sr_rname") || (isSR() ? "Kyle Hara" : "your contractor"); }
  function prefs(){ $("sr_rtype").value = get(RT_K, "sunrun"); $("sr_rname").value = get(RN_K, "Kyle Hara"); $("sr_rnum").value = get(NUM_K, "") || "+16197715568"; $("sr_slots").value = get(SLOT_K, "12, 2 or 3:30"); }

  // ---- read the main form ----
  function names(){
    var f = v("f_first_name"), l = v("f_last_name"), sp = v("f_spouse");
    var extra = Array.prototype.map.call(document.querySelectorAll("#dmExtra input[type=text]"), function(i){ return i.value.trim(); }).filter(Boolean);
    var main;
    if (sp && !/\s/.test(sp)) main = [f, "&", sp, l].filter(Boolean).join(" ");
    else main = [[f, l].filter(Boolean).join(" "), sp].filter(Boolean).join(" & ");
    return [main].concat(extra).filter(Boolean).join(", ");
  }
  function when(){
    var d = v("f_appt_date"), t = v("f_appt_time"); if (!d) return "";
    var p = d.split("-").map(Number), dt = new Date(p[0], p[1] - 1, p[2]);
    return dt.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", year: "numeric" }) + (t ? " at " + t : "");
  }

  // ---- heat grade ----
  function grade(){
    var s = 0, plus = [], minus = [];
    var bill = num("sr_bill") || 0, kwh = num("sr_kwh") || 0, yoy = num("sr_yoy"), nb = num("sr_nembal") || 0, high = 0;
    var bp = null, kp = null, bt = "", kt = "";
    if (v("sr_bill")){
      if (bill >= 275){ bp = 2; bt = "High bill ($" + Math.round(bill) + "/mo, SDG&E typical is about $178)"; }
      else if (bill >= 150){ bp = 1; bt = "Average bill ($" + Math.round(bill) + "/mo)"; }
      else if (c("sr_care")){ bp = 0; }
      else { bp = -1; bt = "Low bill (under $150)"; }
    }
    if (v("sr_kwh")){
      if (kwh >= 600){ kp = 2; kt = "High usage (" + kwh + " kWh/mo, typical is about 372)"; }
      else if (kwh >= 400){ kp = 1; kt = "Above-typical usage (" + kwh + " kWh/mo)"; }
      else if (c("sr_solar")){ kp = 0; }
      else { kp = -1; kt = "Low usage (under 400 kWh)"; }
    }
    var useK = kp !== null && (bp === null || kp > bp || c("sr_care"));
    var up = useK ? kp : bp, ut = useK ? kt : bt;
    if (up !== null && up !== 0){ s += up; (up > 0 ? plus : minus).push(ut); }
    if (c("sr_care") && !v("sr_kwh")) minus.push("CARE: get kWh, the bill understates usage");
    if (c("sr_solar")) plus.push("Has solar: kWh shown is net, real use is higher");
    if (c("sr_medical")) plus.push("Medical Baseline: backup power matters");
    if (yoy >= 20){ s += 1; plus.push("Usage up " + Math.round(yoy) + "% vs last year"); }
    if (v("sr_onpeak") === "High"){ s += 1; plus.push("Heavy 4-9 PM use (battery case)"); }
    if (nb >= 1000){ s += 1; plus.push("NEM balance $" + Math.round(nb) + " building toward true-up"); }
    if (v("sr_why")){ s += 1; plus.push("Stated a reason in their words"); }
    if (c("sr_pool") || c("sr_ac") || c("sr_ev")){ s += 1; plus.push("Heavy loads (pool/AC/EV)"); }
    if (c("sr_allowners")){ s += 2; plus.push("All owners attending"); } else { s -= 1; minus.push("Not all owners confirmed"); }
    if (c("sr_conf")){ s += 2; plus.push("Time confirmed verbally"); } else minus.push("Time not confirmed");
    if (c("sr_remind")){ s += 2; plus.push("Reminder text verified"); } else minus.push("Reminder not verified");
    if (c("sr_bills")){ s += 1; plus.push("Bill ready"); }
    if (v("sr_objections")){ s -= 1; minus.push("Objections raised"); }
    var any = v("sr_bill") || v("sr_kwh") || v("sr_why") || c("sr_conf");
    var g = !any ? "" : (s >= 8 && c("sr_allowners") && c("sr_conf")) ? "Hot" : s >= 4 ? "Warm" : "Cool";
    $("sr_heatval").textContent = g ? g + " · " + s + " pts" : "—";
    $("sr_heatbox").className = "sr-heat " + g.toLowerCase();
    $("sr_heatwhy").innerHTML = g ? plus.map(function(t){ return "<li>+ " + esc(t) + "</li>"; }).join("") + minus.map(function(t){ return "<li>– " + esc(t) + "</li>"; }).join("") : "<li>Fills in as you go</li>";
    return g;
  }

  // ---- rough system size (San Diego: ~130 kWh/month per kW, 400 W panels) ----
  function estimate(){
    var kwh = num("sr_kwh") || 0, hk = num("sr_highkwh") || 0, dem = num("sr_demand") || 0;
    var base = kwh && hk ? Math.round((kwh + hk) / 2) : (kwh || hk);
    if (!base || c("sr_solar")) return null;
    var kw = base / 130, lo = Math.max(4, Math.round(kw * 2.5 * 0.9)), hi = Math.max(lo + 2, Math.round(kw * 2.5 * 1.1));
    var bat = 1;
    if (base >= 900 || dem >= 8 || (v("sr_onpeak") === "High" && base >= 600) || c("sr_pool") || c("sr_ac") || c("sr_ev")) bat = 2;
    if (base >= 1500 || dem >= 12 || (c("sr_pool") && (c("sr_ac") || c("sr_ev")))) bat = 3;
    return { lo: lo, hi: hi, kw: kw, bat: bat };
  }

  // ---- homeowner snapshot ----
  function snapshot(g){
    var kwh = num("sr_kwh") || 0, bill = num("sr_bill") || 0, hk = num("sr_highkwh") || 0, yoy = num("sr_yoy"), nb = num("sr_nembal") || 0, items = [];
    if (kwh){
      if (c("sr_solar")) items.push("You still bought " + kwh + " kWh from SDG&E this month, even with solar.");
      else { var x = kwh / 372; items.push("You used " + kwh + " kWh this month. A typical SDG&E home uses about 372" + (x >= 1.3 ? ", so that is about " + x.toFixed(1) + " times typical." : x <= 0.7 ? ", so your usage is on the low side." : ".")); }
    }
    if (hk) items.push("Your highest month" + (v("sr_highmonth") ? " (" + v("sr_highmonth") + ")" : "") + " was " + hk + " kWh.");
    if (bill) items.push("Electric charges this month: $" + Math.round(bill) + ". A typical SDG&E home pays about $178.");
    if (v("sr_yoy") && !isNaN(yoy)) items.push(yoy >= 0 ? "Your usage is up " + Math.round(yoy) + "% from last year." : "Your usage is down " + Math.round(-yoy) + "% from last year.");
    if (v("sr_onpeak") === "High") items.push("A big share of your power is used 4-9 PM, SDG&E's most expensive hours.");
    if (c("sr_solar") && !nb) items.push("Your panels stop at sunset, so evening power still comes from SDG&E.");
    if (nb) items.push("Your net-metering balance is $" + Math.round(nb) + " so far" + (v("sr_nemtrue") ? ", settled at your true-up on " + v("sr_nemtrue") : "") + ".");
    if (c("sr_care")) items.push("You are on CARE, which lowers your rate.");
    var est = estimate();
    if (est && est.lo > 40) items.push("Rough estimate for your usage: 40+ panels (" + est.kw.toFixed(0) + "+ kW) and " + est.bat + " batteries. That is more than most roofs hold; Kyle designs what fits.");
    else if (est) items.push("Rough estimate for your usage: about " + est.lo + "\u2013" + est.hi + " panels (" + est.kw.toFixed(1) + " kW) and " + est.bat + " batter" + (est.bat === 1 ? "y" : "ies") + ". Kyle confirms the real design.");
    else if (c("sr_solar") && kwh) items.push("Battery or add-on size depends on your current system. Kyle sizes it at the appointment.");
    var box = $("sr_snap"); box.innerHTML = "";
    var h = document.createElement("h4"); h.textContent = items.length ? "Your energy snapshot" : "Scan or fill in the bill to build the snapshot"; box.appendChild(h);
    if (!items.length) return;
    var ul = document.createElement("ul");
    items.forEach(function(t){ var li = document.createElement("li"); li.textContent = t; ul.appendChild(li); });
    box.appendChild(ul);
    var b = document.createElement("div"); b.className = "b";
    var worth = kwh >= 400 || bill >= 150 || c("sr_solar") || nb > 0 || v("sr_onpeak") === "High" || (v("sr_yoy") && yoy >= 20) || c("sr_medical") || c("sr_ev") || c("sr_ac") || c("sr_pool");
    b.textContent = worth
      ? "Worth a 45-minute look: " + rname() + (isSR() ? ", Sunrun Energy Consultant," : "") + " can show whether solar or a battery would lower this."
      : "Your usage is already fairly low, so solar may not save much. " + rname() + " can confirm in a few minutes.";
    box.appendChild(b);
  }

  // ---- slip for the recipient (no homeowner phone/email) ----
  function slip(g){
    var L = isSR()
      ? ["NEW SUNRUN APPT", "Rep: Arturo Delgado Mora (attending)", "Energy Consultant: " + rname()]
      : ["NEW APPT – Goldenbee MALAJ Home Connector", "Rep: Arturo Delgado Mora (attending)", "Sent to: " + rname()];
    L.push("Names: " + (names() || "—"));
    L.push("Address: " + ([v("f_address"), v("f_zip")].filter(Boolean).join(", ") || "—"));
    L.push("When: " + (when() || "—"));
    function add(label, val){ if (val) L.push(label + ": " + val); }
    add("Talking to", v("sr_own"));
    if (c("sr_senior")) L.push("Owner 65+: yes (5-day cancel)");
    var conf = [c("sr_conf") && "time confirmed verbally", c("sr_allowners") && "all owners attending", c("sr_remind") && "reminder texted and verified"].filter(Boolean);
    if (conf.length) L.push("Confirmed: " + conf.join(", "));
    if (v("sr_bill")) L.push("Electric bill: $" + v("sr_bill") + "/mo");
    if (v("sr_kwh")) L.push("Usage: " + v("sr_kwh") + " kWh/mo" + (c("sr_solar") ? " (net, has solar)" : ""));
    if (v("sr_highkwh")) L.push("Highest month: " + v("sr_highkwh") + " kWh" + (v("sr_highmonth") ? " (" + v("sr_highmonth") + ")" : ""));
    if (v("sr_yoy")) L.push("Vs last year: " + v("sr_yoy") + "%");
    add("On-peak share", v("sr_onpeak"));
    if (v("sr_demand")) L.push("Max demand: " + v("sr_demand") + " kW");
    add("Provider", v("sr_provider"));
    if (v("sr_nemtrue") || v("sr_nembal")) L.push("NEM: true-up " + (v("sr_nemtrue") || "?") + (v("sr_nembal") ? ", balance $" + v("sr_nembal") : ""));
    var prog = [c("sr_care") && "CARE/FERA", c("sr_medical") && "Medical Baseline"].filter(Boolean);
    if (prog.length) L.push("Programs: " + prog.join(", "));
    var has = [c("sr_pool") && "Pool/spa", c("sr_ac") && "Central AC", c("sr_ev") && "EV", c("sr_bills") && "Bill ready"].filter(Boolean);
    if (has.length) L.push("Has: " + has.join(", "));
    var e2 = estimate();
    if (e2) L.push("Rough size: " + e2.lo + "-" + e2.hi + " panels (" + e2.kw.toFixed(1) + " kW), " + e2.bat + " batter" + (e2.bat === 1 ? "y" : "ies"));
    add("Why they booked", v("sr_why"));
    add("Objections", v("sr_objections"));
    add("Heat", g);
    return L.join("\n");
  }
  function billReqText(){
    var first = v("f_first_name"), co = isSR() ? "Sunrun" : "Goldenbee MALAJ Home Connector";
    return "Hi" + (first ? " " + first : "") + ", it's Arturo with " + co + ". When you get a chance, can you text me a screenshot or photo of your latest SDG&E bill (the page with the usage chart), or email the PDF to " + (isSR() ? "arturo.delgadomora@sunrun.com" : "arturodmora@goldenbeemalaj.com") + "?\n\n" +
      "I'll look at your energy usage so " + rname() + " has your real numbers and sizes everything right, so nobody wastes your time. Thanks!";
  }
  function updBillReq(){ var a = $("sr_billreq"); if (a) a.href = "sms:" + v("f_phone").replace(/[^\d+]/g, "") + "?&body=" + encodeURIComponent(billReqText()); }
  document.addEventListener("click", function(e){
    var a = e.target.closest && e.target.closest("#sr_billreq"); if (!a) return;
    updBillReq();
    $("sr_billreq_note").textContent = v("f_phone") ? "Opened in Messages. When it comes in, upload it with Screenshot, photo or PDF." : "No cell number yet, so pick them in Messages (or add their cell below first).";
  });
  function shortWhen(){
    var d = v("f_appt_date"), t = v("f_appt_time"); if (!d) return "";
    var p = d.split("-").map(Number), dt = new Date(p[0], p[1] - 1, p[2]);
    return dt.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }) + (t ? " at " + t : "");
  }
  function reminderText(){
    var first = v("f_first_name") || "there", sp = v("f_spouse");
    var who = isSR() ? rname() + " (Sunrun Energy Consultant)" : rname();
    var co = isSR() ? "Sunrun" : "Goldenbee MALAJ Home Connector";
    return "Hi " + first + ", it's Arturo with " + co + ". Reminder: " + who + " and I will see you" + (sp ? " and " + sp : "") +
      " on " + shortWhen() + " at " + v("f_address") + ".\n\nIt takes about 45 minutes. Please have your SDG&E bill or app login ready.\n\nIf anything changes, just text me here. Thanks!";
  }
  function remindMissing(){ return [!v("f_phone") && "cell phone", !v("f_appt_date") && "date", !v("f_appt_time") && "time", !v("f_address") && "address"].filter(Boolean); }
  function updRemind(){
    var a = $("sr_remind_btn"); if (!a) return;
    a.href = "sms:" + v("f_phone").replace(/[^\d+]/g, "") + "?&body=" + encodeURIComponent(reminderText());
  }
  document.addEventListener("click", function(e){
    var a = e.target.closest && e.target.closest("#sr_remind_btn"); if (!a) return;
    var m = remindMissing();
    if (m.length){ e.preventDefault(); $("sr_remind_note").textContent = "Fill in the " + m.join(", ") + " first."; return; }
    updRemind();
    updBillReq(); $("sr_remind_note").textContent = "Opened in Messages. Ask: \"Did it come through?\" Then check Reminder verified.";
  });
  function missing(){ return !names() || !v("f_address") || !v("f_appt_date") || !v("f_appt_time"); }

  function render(){
    if (!isOn()) return;
    var g = grade(); snapshot(g);
    var t = slip(g); $("sr_slip").textContent = t;
    updRemind();
    updBillReq();
    $("sr_sms").href = "sms:" + v("sr_rnum").replace(/[^\d+]/g, "") + "?&body=" + encodeURIComponent(t);
    Array.prototype.forEach.call(document.querySelectorAll(".sr-who"), function(el){ el.textContent = rname(); });
    Array.prototype.forEach.call(document.querySelectorAll(".sr-slots"), function(el){ el.textContent = v("sr_slots") || "12, 2 or 3:30"; });
  }
  $("leadForm").addEventListener("input", render);
  $("leadForm").addEventListener("change", render);
  ["sr_rtype","sr_rname","sr_rnum","sr_slots"].forEach(function(id){ $(id).addEventListener("change", function(){ put(RT_K, v("sr_rtype")); put(RN_K, v("sr_rname")); put(NUM_K, v("sr_rnum")); put(SLOT_K, v("sr_slots")); }); });

  function showFull(){
    var src = $("sr_snap"), body = $("sr_full_body");
    body.innerHTML = "";
    Array.prototype.forEach.call(src.childNodes, function(n){ body.appendChild(n.cloneNode(true)); });
    var full = $("sr_full"), logo = $("sr_full_logo");
    full.classList.toggle("sunrun", isSR());
    logo.src = isSR() ? "/sunrun-logo.jpg" : "/goldenbee-hc-logo-v4.png";
    logo.alt = isSR() ? "Sunrun" : "Goldenbee MALAJ Home Connector";
    full.hidden = false; document.body.style.overflow = "hidden";
  }
  function hideFull(){ $("sr_full").hidden = true; document.body.style.overflow = ""; }
  $("sr_show").addEventListener("click", showFull);
  $("sr_full_x").addEventListener("click", hideFull);
  $("sr_full_done").addEventListener("click", hideFull);
  function note(msg){ var s = $("sr_scanstatus"); s.textContent = msg; }
  $("sr_copy").addEventListener("click", function(){
    if (missing()){ note("Fill in name, address, and appointment date and time first."); return; }
    try { navigator.clipboard.writeText($("sr_slip").textContent).then(function(){ note("Copied. Paste it to " + rname() + "."); }); } catch(e){ note("Copy blocked. Press and hold the slip to copy."); }
  });
  $("sr_share").addEventListener("click", function(){
    if (missing()){ note("Fill in name, address, and appointment date and time first."); $("sr_scanstatus").scrollIntoView({ block: "center" }); alert0(); return; }
    var text = $("sr_slip").textContent;
    if (navigator.share){
      navigator.share({ text: text }).catch(function(){});
    } else {
      location.href = "sms:" + v("sr_rnum").replace(/[^\d+]/g, "") + "?&body=" + encodeURIComponent(text);
    }
  });
  function alert0(){ var b = $("sr_share"); b.style.background = "#c0392b"; setTimeout(function(){ b.style.background = ""; }, 900); }
  $("sr_sms").addEventListener("click", function(e){ if (missing()){ e.preventDefault(); note("Fill in name, address, and appointment date and time first."); } });

  // ---- bill scanner (server reads the photo; nothing is stored) ----
  function shrink(file){
    return createImageBitmap(file).then(function(bmp){
      var sc = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), cv = document.createElement("canvas");
      cv.width = Math.round(bmp.width * sc); cv.height = Math.round(bmp.height * sc);
      cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
      return cv.toDataURL("image/jpeg", 0.85).split(",")[1];
    });
  }
  function b64file(file){
    return new Promise(function(res, rej){ var r = new FileReader(); r.onload = function(){ res(String(r.result).split(",")[1]); }; r.onerror = rej; r.readAsDataURL(file); });
  }
  function isPdf(f){ return f.type === "application/pdf" || /\.pdf$/i.test(f.name || ""); }
  function onFiles(e){
    var files = Array.prototype.slice.call(e.target.files || [], 0, 3); e.target.value = "";
    if (!files.length) return;
    var pdf = files.filter(isPdf)[0];
    if (pdf && pdf.size > 15 * 1024 * 1024){ note("That PDF is too big. Take a photo of the bill instead."); return; }
    note(pdf ? "Reading the PDF…" : "Reading the bill…");
    (pdf ? b64file(pdf).then(function(d){ return { pdf: d }; }) : Promise.all(files.map(shrink)).then(function(imgs){ return { images: imgs }; })).then(function(payload){
      return fetch("/api/bill-scan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    }).then(function(r){ return r.json().then(function(j){ return { ok: r.ok, status: r.status, j: j }; }); }).then(function(res){
      if (!res.ok){
        var j = res.j || {}, d = String(j.detail || ""), msg;
        if (res.status === 503) msg = "The scanner isn't set up yet (no API key in Cloudflare).";
        else if (res.status === 429) msg = "Daily scan limit reached. Fill in by hand.";
        else if (j.error === "upstream" && j.status === 401) msg = "Scanner error: the API key isn't valid. Make a new key and replace it in Cloudflare.";
        else if (j.error === "upstream" && /credit|balance|billing/i.test(d)) msg = "Scanner error: no API credit on the account this key belongs to.";
        else if (j.error === "upstream") msg = "Scanner error " + (j.status || "") + ": " + (d || "Claude couldn't process it.");
        else if (j.error === "unreadable") msg = "Couldn't read that bill. Try a closer, flatter photo of the usage box." + (d ? " (" + d + ")" : "");
        else if (j.error === "no_image") msg = "That file didn't come through. Try again or use a screenshot.";
        else msg = "Scanner error " + res.status + (d ? ": " + d : "");
        note(msg);
        return;
      }
      var d = res.j || {};
      function set(id, val){ if (val !== null && val !== undefined && val !== "") $(id).value = String(val); }
      set("sr_kwh", d.kwh_this_month); set("sr_highkwh", d.highest_month_kwh); set("sr_highmonth", d.highest_month);
      set("sr_yoy", d.yoy_change_pct); set("sr_bill", d.electric_charges_usd); set("sr_demand", d.max_demand_kw);
      set("sr_nemtrue", d.nem_true_up); set("sr_nembal", d.nem_ytd_balance_usd);
      if (["Low","Medium","High"].indexOf(d.on_peak_share) > -1) $("sr_onpeak").value = d.on_peak_share;
      if (["SDG&E only","San Diego Community Power","Clean Energy Alliance"].indexOf(d.provider) > -1) $("sr_provider").value = d.provider;
      if (typeof d.care === "boolean") $("sr_care").checked = d.care;
      if (d.medical_baseline === true) $("sr_medical").checked = true;
      if (d.ev_rate === true) $("sr_ev").checked = true;
      var hint = (d.likely_ac === true && !$("sr_ac").checked) ? " Summer usage spikes: likely AC, ask them." : "";
      if (typeof d.has_solar === "boolean") $("sr_solar").checked = d.has_solar;
      render();
      note("Filled in from the bill. Check the numbers against it." + hint);
    }).catch(function(){ note("Couldn't reach the scanner. Fill in by hand."); });
  }
  $("sr_photo").addEventListener("change", onFiles);
  $("sr_file").addEventListener("change", onFiles);

  // ---- hooks used by the app's save / edit / new-lead code ----
  window.SR = {
    isOn: isOn,
    bill: function(){ return v("sr_bill"); },
    collect: function(){
      if (!isOn()) return null;
      var o = { mode: "sunrun", heat: grade() };
      TXT.concat(SEL).forEach(function(id){ o[id.slice(3)] = v(id); });
      CHK.forEach(function(id){ o[id.slice(3)] = c(id); });
      return o;
    },
    fill: function(o, editing){
      var sr = !!(o && o.mode === "sunrun");
      if (editing) document.documentElement.classList.toggle("srm", sr);
      else document.documentElement.classList.toggle("srm", get(MODE_K, "") === "sunrun");
      TXT.concat(SEL).forEach(function(id){ $(id).value = ""; });
      CHK.forEach(function(id){ $(id).checked = false; });
      prefs(); note("");
      if (sr){
        TXT.concat(SEL).forEach(function(id){ var k = id.slice(3); if (o[k] !== undefined && o[k] !== "") $(id).value = o[k]; });
        CHK.forEach(function(id){ $(id).checked = !!o[id.slice(3)]; });
      }
      render();
    }
  };
  prefs(); render();
})();
