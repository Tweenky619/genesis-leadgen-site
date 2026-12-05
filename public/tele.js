// ===== Telemarketing mode: call list, phone script, one-tap outcomes, appointments drop into Lead Gen =====
(function(){
  var LG = window.LG, A = window.App || {};
  if (!LG) return;
  var PRE = LG.prefix || "socal_", KEY = PRE + "tele_v1", LOGK = PRE + "tele_log_v1";
  var view = document.getElementById("view-tele"), body = document.getElementById("teleBody");
  var btn = document.getElementById("teleBtn");
  if (!view || !body || !btn) return;

  // ---------- storage ----------
  function load(k){ try{ return JSON.parse(localStorage.getItem(k) || "[]") || []; }catch(e){ return []; } }
  var list = load(KEY), calls = load(LOGK);
  window.TM_leadScript = function(q, l){ try { return leadScript(q, l); } catch(e){ return ""; } };
  window.TM_busy = function(){ return view.classList.contains("active"); };
  // sync: another device's changes arrived — reload, keep the card you're on, re-render unless a form is half filled
  window.TM_reload = function(){
    var cid = cur && cur.id; list = load(KEY); calls = load(LOGK);
    cur = cid ? list.filter(function(c){ return c.id === cid; })[0] || null : null;
    if (curLead){ var lid = curLead.id; curLead = LG.leads.filter(function(l){ return l.id === lid; })[0] || null; }
    var f = document.getElementById("tmForm"), typing = (f && f.innerHTML) || document.querySelector(".tm-ov");
    if (view.classList.contains("active") && !typing) render();
  };
  function save(){ try{ localStorage.setItem(KEY, JSON.stringify(list)); localStorage.setItem(LOGK, JSON.stringify(calls.slice(-5000))); }catch(e){} }
  function esc(s){ return String(s == null ? "" : s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
  function digits(p){ return String(p || "").replace(/\D/g, "").replace(/^1(\d{10})$/, "$1"); }
  function fmtPh(p){ var d = digits(p); return d.length === 10 ? "(" + d.slice(0,3) + ") " + d.slice(3,6) + "-" + d.slice(6) : p; }
  function rep(){ try{ return (A.meFirst && A.meFirst()) || "Art"; }catch(e){ return "Art"; } }
  function co(){ return LG.coName || "our company"; }
  function todayISO(){ return LG.todayISO ? LG.todayISO() : new Date().toISOString().slice(0,10); }
  function isoAdd(n){ var d = new Date(); d.setDate(d.getDate() + n); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0,10); }
  function products(){
    var p = [].map.call(document.querySelectorAll("#view-form .f_interest"), function(i){ return i.value; }).filter(function(v){ return v && v !== "Other"; });
    return p.length ? p.filter(function(v, i){ return p.indexOf(v) === i; }) : ["Roof", "Paint/Stucco", "Windows"];
  }
  var DNC_ST = { dnc: 1, wrong: 1, booked: 1, ni: 1, reload: 1 };
  var OUT = {
    na:     { t: "No answer",      c: "#6b7570", contact: false },
    fu:     { t: "Follow-up later", c: "#8a5a00", contact: true },
    vm:     { t: "Left voicemail", c: "#6b7570", contact: false },
    cb:     { t: "Call back",      c: "#8a5a00", contact: true },
    ni:     { t: "Not now \u2192 follow up", c: "#a8321f", contact: true },
    wrong:  { t: "Wrong number",   c: "#6a2fb0", contact: false },
    dnc:    { t: "Do not call",    c: "#2b2b2b", contact: true },
    booked: { t: "Appointment set",c: "#0b6b3a", contact: true },
    reload: { t: "\ud83d\udcb0 Sold before \u2014 Reload", c: "#b7791f", contact: true }
  };

  // ---------- calling hours: 8 AM - 9 PM (federal rule, homeowner's local time) ----------
  function inHours(){ var h = new Date().getHours(); return h >= 8 && h < 21; }

  // ---------- queue order: callbacks due -> new -> no-answer retries (2h apart, max 4 tries) ----------
  function nextUp(){
    var now = Date.now();
    var open = list.filter(function(c){ return !DNC_ST[c.status]; });
    var due = open.filter(function(c){ return c.status === "cb" && c.cb_at && c.cb_at <= now; }).sort(function(a, b){ return a.cb_at - b.cb_at; });
    if (due.length) return due[0];
    var fresh = open.filter(function(c){ return !c.status; });
    if (fresh.length) return fresh[0];
    var vmBack = true;   // live
    if (vmBack){   // voicemails go to the back of the line: only after everyone else (new, callbacks, no-answer retries) has had a turn
      var naR = open.filter(function(c){ return c.status === "na" && (c.tries || 0) < 4 && now - (c.last || 0) > 2 * 3600e3; }).sort(function(a, b){ return (a.last || 0) - (b.last || 0); });
      if (naR.length) return naR[0];
      var vmR = open.filter(function(c){ return c.status === "vm" && (c.tries || 0) < 4 && now - (c.last || 0) > 2 * 3600e3; }).sort(function(a, b){ return (a.last || 0) - (b.last || 0); });
      return vmR[0] || null;
    }
    var retry = open.filter(function(c){ return (c.status === "na" || c.status === "vm") && (c.tries || 0) < 4 && now - (c.last || 0) > 2 * 3600e3; })
      .sort(function(a, b){ return (a.last || 0) - (b.last || 0); });
    return retry[0] || null;
  }
  function counts(){
    var now = Date.now(), o = { all: list.length, fresh: 0, cb: 0, retry: 0, done: 0 };
    list.forEach(function(c){
      if (DNC_ST[c.status]) o.done++;
      else if (!c.status) o.fresh++;
      else if (c.status === "cb") o.cb++;
      else o.retry++;
    });
    return o;
  }
  function todayStats(){
    var t0 = new Date(); t0.setHours(0,0,0,0); t0 = +t0;
    var tc = calls.filter(function(x){ return x.ts >= t0; });
    var contacts = tc.filter(function(x){ return OUT[x.o] && OUT[x.o].contact; }).length;
    var appts = tc.filter(function(x){ return x.o === "booked" || x.o === "reload"; }).length;
    return { dials: tc.length, contacts: contacts, appts: appts,
      cr: tc.length ? Math.round(contacts / tc.length * 100) : 0, br: contacts ? Math.round(appts / contacts * 100) : 0 };
  }

  // ---------- import: paste lines or a CSV (name, phone, address, city/zip, notes in any order) ----------
  function parseRows(text){
    var rows = String(text || "").split(/\r?\n/).map(function(l){ return l.trim(); }).filter(Boolean);
    var out = [], head = null;
    rows.forEach(function(line, i){
      var cells = line.match(/("([^"]|"")*"|[^,\t]*)(?=[,\t]|$)/g) || [line];
      cells = cells.filter(function(x, j){ return !(x === "" && j && cells[j-1] !== ""); }).map(function(x){ return x.replace(/^"|"$/g, "").replace(/""/g, '"').trim(); });
      if (i === 0 && /phone/i.test(line) && !/\d{7}/.test(line)){ head = cells.map(function(h){ return h.toLowerCase(); }); return; }
      var r = {};
      if (head){
        head.forEach(function(h, k){ var v = cells[k] || "";
          if (/phone|cell|mobile|number/.test(h) && !r.phone) r.phone = v;
          else if (/first/.test(h)) r.first = v; else if (/last/.test(h)) r.last = v;
          else if (/name|owner/.test(h) && !r.name) r.name = v;
          else if (/addr|street/.test(h)) r.address = v; else if (/city/.test(h)) r.city = v;
          else if (/zip|postal/.test(h)) r.zip = v; else if (/note|comment/.test(h)) r.notes = v; });
        if (!r.name) r.name = [r.first, r.last].filter(Boolean).join(" ");
      } else {
        cells.forEach(function(v){
          if (!r.phone && digits(v).length >= 10 && digits(v).length <= 11) r.phone = v;
          else if (!r.address && /^\d+\s+\S/.test(v)) r.address = v;
          else if (!r.zip && /^\d{5}$/.test(v)) r.zip = v;
          else if (!r.name && /[a-z]/i.test(v)) r.name = v;
          else if (v) r.notes = (r.notes ? r.notes + " · " : "") + v;
        });
      }
      if (digits(r.phone).length === 10) out.push(r);
    });
    return out;
  }
  function addRows(rows){
    var have = {}; list.forEach(function(c){ have[digits(c.phone)] = 1; });
    var added = 0, dup = 0;
    rows.forEach(function(r){
      var d = digits(r.phone); if (have[d]){ dup++; return; } have[d] = 1;
      var nm = String(r.name || "").trim().replace(/^([^,]+),\s*(.+)$/, "$2 $1");   // "Smith, John" -> "John Smith"
      list.push({ id: "t_" + Date.now().toString(36) + Math.random().toString(36).slice(2,6), name: nm, phone: d,
        address: r.address || "", city: r.city || "", zip: r.zip || "", notes: r.notes || "", tries: 0, hist: [] });
      added++;
    });
    save(); return { added: added, dup: dup };
  }

  // ---------- phone script (Art's formula, by phone) ----------
  var CUE = { "Roof": "any curling or missing shingles, or leaks after the rain", "Paint/Stucco": "the paint fading or peeling, or cracks in the stucco",
    "Windows": "drafts, foggy glass, or windows that are hard to open", "Fascia/Trim Boards": "the trim boards peeling or rotting", "Solar": "how high the electric bill has been" };
  function scriptHtml(c, prod){
    var first = (c.name || "").split(" ")[0] || "[Name]";
    var cue = CUE[prod] || "anything you've been wanting to fix";
    var sl = srcLead(c), met = "";
    if (sl && lfirst(sl)) first = lfirst(sl);
    if (sl){ try{ var dd = new Date(+sl.created_at), ad = ageDays(sl);
      met = ad <= 6 ? "on " + dd.toLocaleDateString("en-US", { weekday: "long" }) : ad <= 30 ? "on " + dd.toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "back in " + dd.toLocaleDateString("en-US", { month: "long" }) + (dd.getFullYear() !== new Date().getFullYear() ? " " + dd.getFullYear() : ""); }catch(e){} }
    var S = function(t, say, tip){ return '<div class="tm-s"><b>' + t + '</b><p>' + say + '</p>' + (tip ? '<i>' + tip + '</i>' : '') + '</div>'; };
    if (sl) return S("1 · Greet", "Hi, is this " + esc(first) + "? Hey " + esc(first) + ", it\u2019s " + esc(rep()) + " with " + esc(co()) + " \u2014 we met at your door" + (met ? " " + esc(met) : "") + ". How are you?",
             "They already know you \u2014 smile, keep it friendly. If they say \u201cdoing fine, and yourself?\u201d: \u201cDoing great \u2014 first time I heard that all day!\u201d") +
      S("2 · Why you're calling", "The reason I\u2019m calling \u2014 you mentioned your " + esc(prod.toLowerCase().replace("/", " and ")) + (sl.notes ? " (" + esc(String(sl.notes).slice(0, 80)) + ")" : "") + ", and my company, tomorrow is doing free inspections in your area. Have you noticed " + cue + " since we talked?",
             "Bring back what they told you at the door. Let them talk.") +
      S("3 · Close", "I\u2019d love to get you a free inspection so you know exactly where your " + esc(prod.toLowerCase().replace("/", " and ")) + " stands \u2014 no cost, no obligation. Would 10 in the morning work, or does 2 in the afternoon sound better for you?", "The goal of every call is the inspection. Two times, both yeses. No prices on the phone.") +
      S("4 · Lock it in", "Perfect. Still at " + esc(c.address || "[address]") + ", right? Will everyone on the title be home too, so they can see it firsthand?", "Then tap Appointment set \u2014 it updates this same lead.") +
      '<details class="tm-obj"><summary>Quick comebacks</summary>' +
      S("\u201cJust send me a quote.\u201d", "I wish I could \u2014 every house is different, so the free inspection is how we give you a real number. It\u2019s quick. Morning or afternoon better?") +
      S("\u201cI'm busy right now.\u201d", "No problem \u2014 when's a better time to call you back today?", "Tap Call back and set the time.") +
      S("\u201cNot interested anymore.\u201d", "Totally fair. Even if you\u2019re not ready, the free inspection tells you where things stand before it gets worse \u2014 no obligation. Would a quick look at 10 or 2 work?", "Always come back to the inspection. One try, then let it go politely.") +
      '</details>';
    return S("1 · Greet", "Hi, is this " + esc(first) + "? Hey " + esc(first) + ", my name is " + esc(rep()) + " with " + esc(co()) + " — how are you?",
             "Say your name and company up front. If they say “doing fine, and yourself?”: “Doing great — first time I heard that all day!”") +
      S("2 · Why you're calling", "The reason I'm calling — my company, tomorrow is doing free inspections in " + esc(c.city || "your neighborhood") + " on different services that we do. Have you noticed " + cue + "?",
             "Let them talk. Whatever they say about the house is your opening.") +
      S("3 · Close", "We'll be right in your area — I'd love to get you a free inspection, no cost, no obligation. Would 10 in the morning work, or does 2 in the afternoon sound better for you?",
             "Two times, both yeses. Don't quote prices on the phone — that's what the estimate is for.") +
      S("4 · Lock it in", "Perfect. I have you at " + esc(c.address || "[address]") + ", right? Will everyone on the title be home too, so they can see it firsthand? And this is the best number to confirm?",
             "Confirm address, all decision makers, best number. Then tap Appointment set.") +
      '<details class="tm-obj"><summary>Quick comebacks</summary>' +
      S("“Just send me a quote.”", "I wish I could — every house is different, so the free inspection is how we give you a real number. It's quick. Morning or afternoon better?") +
      S("“I'm busy right now.”", "No problem, I'll be quick — or when's a better time to call you back today?", "Tap Call back and set the time they give you.") +
      S("“Not interested.”", "Totally fair. Even if you're not ready, a free inspection tells you where things stand — no obligation. Would a quick look at 10 or 2 work?", "Always come back to the inspection. One try, then let it go politely.") +
      S("“How did you get my number?”", "We reach out to homeowners in your area. If you'd rather not get calls, I'll take you off our list right now.", "If they want off: tap Do not call. Never call again.") +
      '</details>';
  }

  // ---------- calls to my own leads: SoCal's Blowout, Reset Reconfirmation and Rehash scripts ----------
  var LQ = {
    blow:   { t: "\ud83d\udca8 Blowout", st: ["Blow Out","No Show","No Mr./Mrs.","Call to Cancel"], h: "Missed appointments + past appointments with no result \u2014 get them rescheduled" },
    reset:  { t: "\ud83d\udd01 Reset confirm", st: ["Rep Reset","Reset"], up: true, h: "Upcoming resets \u2014 confirm and make sure they let the rep in" },
    rehash: { t: "\u267b\ufe0f Rehash", st: ["Pitch & Miss"], h: "Demo, no sale \u2014 ratings, then send a manager" },
    conf:   { t: "\ud83d\udce4 To confirm", st: ["Appt Set","Rep Reset","Reset","Rolled","Confirm NA"], up: true, h: "Upcoming appointments \u2014 text them to your confirmer" }
  };
  function cfName(){ return getSet("tele_cf_name", "Jorge"); }
  function cfPhone(){ return digits(getSet("tele_cf_phone", "6197174342")); }
  function smsUrl(body){ return "sms:+1" + cfPhone() + "&body=" + encodeURIComponent(body); }
  function cfBody(ls){
    return "Hey " + cfName() + ", " + (ls.length > 1 ? ls.length + " leads to confirm" : "lead to confirm") + " \u2014 thank you!\n\n" +
      ls.map(function(l){ return LG.leadText ? LG.leadText(l) : [lname(l), l.phone, l.address, ldate(l)].join("\n"); }).join("\n\n\u2014\u2014\u2014\n\n");
  }
  function markSent(ls){ ls.forEach(function(l){ l.cf_sent = Date.now(); LG.addLog(l, "Sent to " + cfName() + " to confirm"); }); LG.save(); if (LG.refresh) LG.refresh(); }
  var lq = "blow", curLead = null, rate = {};
  // One-time repair: leads restored from a CSV backup all came in as "New" — rebuild each one's real outcome from its follow-up log
  (function repairStatus(){
    var K = PRE + "status_repair_v1"; try{ if (localStorage.getItem(K)) return; }catch(e){ return; }
    var MAP = [
      [/^Sale cancelled/i, "Cancelled"], [/^Cancellation undone|^Sold\b|^Sale date/i, "Sold"],
      [/^Pitch miss/i, "Pitch & Miss"], [/^No show/i, "No Show"], [/^Blow[ -]?out/i, "Blow Out"],
      [/^No Mr\.\/Mrs\./i, "No Mr./Mrs."], [/^Called to cancel/i, "Call to Cancel"],
      [/^Bad number, couldn.t reach after knocking/i, "Not Interested"], [/^Bad number/i, "Bad Number"], [/^Not interested/i, "Not Interested"],
      [/^Rep reset for/i, "Rep Reset"], [/^Reset \u2014 rescheduling/i, "Reset"], [/^Rolled to/i, "Rolled"],
      [/^Dispatch confirmed/i, "Confirmed"], [/^Sent to Monday/i, "Sent to Monday"], [/^No answer on confirmation/i, "Confirm NA"],
      [/^Status \u2192 (.+)$/, null], [/appointment set|^Appointment set/i, "Appt Set"], [/^Talked/i, "Contacted"], [/^No answer$/i, "No Answer"]
    ];
    var fixed = 0, t = todayISO();
    LG.leads.forEach(function(l){
      if ((l.status || "New") !== "New" && l.status !== "Appt Set") return;
      var log = (l.log || []).slice().sort(function(a, b){ return (b.ts || 0) - (a.ts || 0); });
      for (var i = 0; i < log.length; i++){
        var txt = String(log[i].text || "").trim(), st = null;
        for (var j = 0; j < MAP.length && !st; j++){ var m = txt.match(MAP[j][0]); if (m) st = MAP[j][1] || m[1]; }
        if (st){
          if (st === "Appt Set" && !(l.appt_date && l.appt_date >= t)) st = l.appt_date ? "Blow Out" : null;   // past appointment, no result logged
          if (st && st !== l.status){ l.status = st; fixed++; }
          break;
        }
      }
    });
    if (fixed){
      LG.save(); if (LG.refresh) LG.refresh();
      // leads that turn out to be Sold come off the not-yet-called part of the call list (use Reload when you call them)
      var sold = {}; LG.leads.forEach(function(l){ if (l.status === "Sold") sold[l.id] = 1; });
      list = list.filter(function(c){ return !(c.src && sold[c.src] && !c.status && !(c.tries > 0)); }); save();
    }
    try{ localStorage.setItem(K, String(fixed)); }catch(e){}
    if (fixed) setTimeout(function(){ toast("\ud83d\udd27 Restored the real outcome on " + fixed + " lead" + (fixed === 1 ? "" : "s") + " from their history."); }, 1200);
  })();
  function getSet(k, d){ try{ return localStorage.getItem(PRE + k) || d; }catch(e){ return d; } }
  function setSet(k, v){ try{ localStorage.setItem(PRE + k, v); }catch(e){} }
  function leadsFor(q){
    var t = todayISO();
    return LG.leads.filter(function(l){ var st = l.status || "New";
      if (q === "blow" && l.appt_date && l.appt_date < t && ["New","Appt Set","Contacted","No Answer","Confirmed","Sent to Monday","Confirm NA"].indexOf(st) > -1) return true;   // past appointment, no result
      return LQ[q].st.indexOf(st) > -1 && (!LQ[q].up || !l.appt_date || l.appt_date >= t); })
      .sort(function(a, b){ return String(a.last_tele || 0).localeCompare(String(b.last_tele || 0)); });
  }
  function timeKey(t){ var m = String(t || "").match(/(\d+):(\d+)\s*(AM|PM)/i); if (!m) return "99"; return ("0" + ((+m[1] % 12) + (/pm/i.test(m[3]) ? 12 : 0))).slice(-2) + m[2]; }
  function lname(l){ return l.homeowner_name || [l.first_name, l.last_name].filter(Boolean).join(" ") || "Homeowner"; }
  function lfirst(l){ return l.first_name || lname(l).split(" ")[0]; }
  function lprod(l){ var i = (l.interests || []).filter(function(x){ return !/^Other/.test(x); })[0] || (l.interests || [])[0] || "roof"; return String(i).replace(/^Other:\s*/, "").replace("Paint/Stucco", "paint and stucco").toLowerCase(); }
  function ldate(l){ var d = l.appt_date ? new Date(l.appt_date + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }) : "[DATE]"; return d + (l.appt_time ? " at " + l.appt_time : ""); }
  function leadScript(q, l){
    var me = esc(rep()), f = esc(lfirst(l)), p = esc(lprod(l)), con = esc(getSet("tele_contractor", "Tidal Remodeling")), rp = esc(getSet("tele_rep", "Ryan"));
    if (q === "blow"){
      var age = /roof/.test(p) && /^\d+/.test(String(l.roof_age || "")) ? " since you haven\u2019t got your roof done for the past " + esc(String(l.roof_age).match(/^\d+/)[0]) + " years" : "";
      return "Hi " + f + ", how\u2019s your day going? This is " + me + " calling from " + esc(co()) + ", finally getting back to you. We had an appointment with you on " + esc(ldate(l)) + " to give you a free estimate on the " + p + age +
        ". One of my guys came over and it seems like you had something come up and couldn\u2019t make the appointment. Are you still at " + esc(l.address || "[ADDRESS]") + "? <i>(Great.)</i> We\u2019re back in your area again, and based on the notes here about your " + p +
        ", I\u2019d like to get you rescheduled for a free inspection. I have available tomorrow 10am, 2pm, or 6pm \u2014 which works best for you?";
    }
    if (q === "reset"){
      return "Hi " + f + ", how\u2019s your day going? This is " + me + " calling from " + con + ". The reason for my call is I just wanna confirm we do have an appointment on " + esc(ldate(l)) + ". One of the guys that\u2019s coming over, his name is " + rp +
        ", please make sure to let him in and we\u2019re gonna go through the estimate. Once again, there\u2019s no need to pay for anything \u2014 the estimate is good for if and when you\u2019re ready. All we ask back is you think about us when you are ready. Fair enough?";
    }
    return "Hey " + f + ", how\u2019s your day going? This is " + me + ", finally got around to giving you a call back regarding your appointment with " + con + ". One of my guys, " + rp + ", came over to give you a free estimate on your " + p + ".<br><br>" +
      "Let me ask you, how would you rate " + rp + " on a scale of 1 to 5? <i>(Great, thank you.)</i><br><br>How was the product \u2014 can you rate the product please from 1 to 5? <i>(Great, so you can definitely see it on your home \u2014 thank you so much.)</i><br><br>" +
      "On a scale of 1 to 5, how would you rate the company? <i>(Excellent \u2014 someone you can see yourself doing business with? Beautiful, thank you so much.)</i><br><br>" +
      "So let me ask you this: pretty much you loved everything, it sounds to me like it came down to the investment \u2014 you wish the price was cheaper? Cause what I wanna do is send a manager over. You guys have been pre-approved for a free marketing home, so I wanna send a manager over to take a look at the project and give you a better price in writing. The only one that can do it is the manager, and it\u2019s not gonna take two hours anymore \u2014 it\u2019ll be very quick. What time works best for you: 10am, 2pm, or 6pm?";
  }
  function leadsHtml(){
    var h = '<div class="tm-prod" style="margin-bottom:10px">' + Object.keys(LQ).map(function(k){ return '<button data-lq="' + k + '"' + (k === lq ? ' class="on"' : '') + '>' + LQ[k].t + ' (' + leadsFor(k).length + ')</button>'; }).join("") + '</div>';
    if (curLead && LG.leads.indexOf(curLead) < 0) curLead = null;
    if (lq === "conf"){
      var cl = leadsFor("conf").sort(function(a, b){ return (a.appt_date + timeKey(a.appt_time)).localeCompare(b.appt_date + timeKey(b.appt_time)); });
      var unsent = cl.filter(function(l){ return !l.cf_sent; });
      return h + '<div class="tm-card"><div class="tm-lbl" style="margin-top:0">Confirmer</div><div class="tm-row2"><input id="cfN" value="' + esc(cfName()) + '" placeholder="Name"><input id="cfP" value="' + esc(fmtPh(cfPhone())) + '" placeholder="Phone" inputmode="tel"></div>' +
        (unsent.length ? '<a class="tm-call" id="cfAll" href="' + esc(smsUrl(cfBody(unsent))) + '">\ud83d\udcac Text ' + unsent.length + ' new to ' + esc(cfName()) + '</a>' : '<div class="tm-call off">Everything here was sent to ' + esc(cfName()) + ' \u2705</div>') +
        '<p class="tm-help">Opens Messages with every lead not sent yet. Tap a lead below to send just that one.</p></div>' +
        (cl.length ? cl.map(function(l){ return '<div class="tm-row" data-cf="' + esc(l.id) + '"><div><b>' + esc(lname(l)) + '</b><span>' + esc(ldate(l)) + ' \u00b7 ' + esc(l.status) + '</span></div><em style="color:' + (l.cf_sent ? '#0b6b3a' : '#1d4f8a') + '">' + (l.cf_sent ? 'Sent \u2713' : 'Text \u203a') + '</em></div>'; }).join("")
          : '<div class="tm-card tm-empty"><p>No upcoming appointments to confirm.</p></div>');
    }
    if (!curLead){
      var ls = leadsFor(lq);
      return h + '<div class="tm-sum">' + LQ[lq].h + '</div>' + (ls.length ? ls.map(function(l){
        return '<div class="tm-row" data-ld="' + esc(l.id) + '"><div><b>' + esc(lname(l)) + '</b><span>' + esc(l.phone || "No phone") + ' \u00b7 ' + esc(l.status) + (l.appt_date ? ' \u00b7 ' + esc(ldate(l)) : '') + '</span></div><em>' + (l.last_tele ? 'Called<br>' + new Date(l.last_tele).toLocaleDateString([], { month: "short", day: "numeric" }) : 'Call \u203a') + '</em></div>'; }).join("")
        : '<div class="tm-card tm-empty"><p>No leads here right now.</p></div>');
    }
    var l = curLead, d = digits(l.phone);
    return h + '<div class="tm-card"><button type="button" class="tm-skip" style="text-align:left;margin:0 0 6px;padding:0" id="tlBack">\u2190 ' + LQ[lq].t + ' list</button>' +
      '<div class="tm-name">' + esc(lname(l)) + '</div><div class="tm-sub">' + esc(l.address || "") + '</div>' + mapsHtml(l.address, l.zip, l.lat, l.lng) + notesHtml(l) + '<div class="tm-sub">' + esc(l.status) + (l.appt_date ? ' \u00b7 ' + esc(ldate(l)) : '') + '</div>' +
      (d.length === 10 && inHours() ? '<a class="tm-call" id="tmCall" href="tel:+1' + d + '">\ud83d\udcde Call ' + esc(fmtPh(d)) + '</a>' : d.length !== 10 ? '<div class="tm-call off">No phone number on this lead</div>' : '<div class="tm-call off">\ud83c\udf19 Outside calling hours (8 AM \u2013 9 PM)</div>') +
      '<div class="tm-timer" id="tmTimer"></div>' +
      (lq !== "blow" ? '<div class="tm-row2"><input id="tlCon" placeholder="Contractor" value="' + esc(getSet("tele_contractor", "Tidal Remodeling")) + '"><input id="tlRep" placeholder="Rep who went out" value="' + esc(getSet("tele_rep", "Ryan")) + '"></div>' : '') +
      '<details class="tm-script" open><summary>\ud83d\udcdd ' + LQ[lq].t.replace(/^\S+\s/, "") + ' script</summary><div class="tm-s"><p>' + leadScript(lq, l) + '</p></div></details>' +
      (lq === "rehash" ? '<div class="tm-lbl">Ratings (1\u20135)</div>' + ["Rep","Product","Company"].map(function(k){ return '<div class="tm-rate"><span>' + k + '</span>' + [1,2,3,4,5].map(function(n){ return '<button data-rate="' + k + '" data-n="' + n + '"' + (rate[k] === n ? ' class="on"' : '') + '>' + n + '</button>'; }).join("") + '</div>'; }).join("") : '') +
      '<button type="button" class="tm-rpb" id="tlRp">\ud83d\udcac Text replies (they texted back)</button>' +
      '<div class="tm-lbl">Outcome</div><div class="tm-out">' +
        (lq === "reset" ? '<button data-lo="conf" style="--c:#0b6b3a" class="big">Confirmed \u2014 fair enough</button>' : '<button data-lo="resched" style="--c:#0b6b3a" class="big">Rescheduled</button>') +
        '<button data-lo="na" style="--c:#6b7570">No answer</button><button data-lo="vm" style="--c:#6b7570">Left voicemail</button>' +
        (lq === "reset" ? '<button data-lo="resched" style="--c:#8a5a00">Moved the time</button>' : '<button data-lo="cb" style="--c:#8a5a00">Call back</button>') +
        '<button data-lo="ni" style="--c:#a8321f">Not now \u2192 follow up</button>' +
      '</div><div id="tlForm"></div><button type="button" class="tm-skip" id="tlOpen">Open full lead \u2192</button></div>' + rules();
  }
  function leadOutcome(o){
    var l = curLead, tag = { blow: "Blowout call", reset: "Reset reconfirm call", rehash: "Rehash call" }[lq];
    var rt = lq === "rehash" && (rate.Rep || rate.Product || rate.Company) ? " \u2014 ratings: rep " + (rate.Rep || "-") + ", product " + (rate.Product || "-") + ", company " + (rate.Company || "-") : "";
    function done(text){ l.last_tele = Date.now(); LG.addLog(l, tag + ": " + text + rt); LG.save(); calls.push({ ts: Date.now(), o: o === "resched" || o === "conf" ? "booked" : o === "ni" ? "ni" : o === "cb" ? "cb" : "na", id: l.id }); save(); rate = {}; curLead = null; if (LG.refresh) LG.refresh(); render(); toast("\u2705 " + lname(l) + " \u2014 " + text); }
    var f = document.getElementById("tlForm");
    if (o === "resched"){
      f.innerHTML = '<div class="tm-sub2"><div class="tm-lbl">New appointment</div><div class="tm-row2"><input type="date" id="tlD" value="' + isoAdd(1) + '"><select id="tlT">' + timesHtml().replace(" selected", "") + '</select></div>' +
        '<div class="tm-quick"><button data-qt="10:00 AM">10 AM</button><button data-qt="2:00 PM">2 PM</button><button data-qt="6:00 PM">6 PM</button></div><button type="button" class="tm-go green" id="tlSave">Save new time</button></div>';
      f.querySelectorAll("[data-qt]").forEach(function(b){ b.onclick = function(){ document.getElementById("tlT").value = b.getAttribute("data-qt"); }; });
      document.getElementById("tlSave").onclick = function(){
        var d = document.getElementById("tlD").value, t = document.getElementById("tlT").value; if (!d){ alert("Pick the date."); return; }
        l.appt_date = d; l.appt_time = t; l.status = "Appt Set"; l.next_followup = "";
        try{ l.appt_day = new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "long" }); }catch(e){}
        lastBook = { id: l.id, label: "Rescheduled" }; done("rescheduled for " + ldate(l) + (lq === "rehash" ? " (manager visit)" : ""));
      };
      return f.scrollIntoView({ block: "center", behavior: "smooth" });
    }
    if (o === "cb"){
      f.innerHTML = '<div class="tm-sub2"><div class="tm-lbl">Call back on</div><input type="date" id="tlCb" value="' + isoAdd(1) + '"><button type="button" class="tm-go" id="tlCbS">Save callback</button></div>';
      document.getElementById("tlCbS").onclick = function(){ var d = document.getElementById("tlCb").value; l.next_followup = d; done("call back " + d); };
      return f.scrollIntoView({ block: "center", behavior: "smooth" });
    }
    if (o === "conf"){ l.status = "Confirmed"; return done("confirmed for " + ldate(l)); }
    if (o === "ni"){ return fuChooser(f, function(days){ l.status = "Contacted"; l.next_followup = isoAdd(days); done("not interested right now \u2014 follow up " + l.next_followup); }); }
    done(o === "vm" ? "left voicemail" : "no answer");
  }

  // ---------- booking form (monday.com) after every phone booking ----------
  var BOOK_FORM = "https://wkf.ms/3mOAl1A", lastBook = null;
  function bookedPanel(){
    if (!lastBook) return "";
    var l = LG.leads.filter(function(x){ return x.id === lastBook.id; })[0]; if (!l){ lastBook = null; return ""; }
    return '<div class="tm-bk"><b>\u2705 ' + esc(lastBook.label) + ' \u2014 ' + esc(lname(l)) + '</b><span>' + esc(ldate(l)) + '</span>' +
      '<a class="tm-call" id="bkForm" href="' + BOOK_FORM + '" target="_blank" rel="noopener">\ud83d\udcf2 Submit on booking form</a>' +
      '<button type="button" class="tm-skip" id="bkDone">Done \u2014 next call \u2192</button></div>';
  }

  // "No" never kills the lead: it becomes a Follow-up (Contacted) with a date, shows in Due when it's time
  function followUp(l, days, why){
    if (!l) return;
    l.status = "Contacted"; l.next_followup = isoAdd(days);
    LG.addLog(l, (why || "Not interested right now") + " \u2014 follow up " + l.next_followup);
    LG.save(); if (LG.refresh) LG.refresh();
  }
  function fuChooser(f, cb){
    f.innerHTML = '<div class="tm-sub2"><div class="tm-lbl">Not now \u2014 follow up in</div><div class="tm-quick"><button data-fu="14">2 weeks</button><button data-fu="30">1 month</button><button data-fu="90">3 months</button><button data-fu="180">6 months</button></div><p class="tm-help">The lead stays alive as a follow-up and comes back in Due on that date.</p></div>';
    f.querySelectorAll("[data-fu]").forEach(function(b){ b.onclick = function(){ cb(+b.getAttribute("data-fu")); }; });
    f.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  // ---------- Text replies (pivots) when a homeowner texts back ----------
  function replies(first, prod, addr, appt){
    var p = String(prod || "roof").toLowerCase().replace("/", " and "), me = rep(), c = co();
    var cue = { roof: "leaks and missing shingles", "paint and stucco": "cracks and peeling", windows: "drafts and foggy glass", solar: "high electric bills" }[p] || "small problems";
    return {
      neg: [
        ["Ask why (one try)", 3, "Totally understand, " + first + "! Quick question \u2014 was it the timing, or did you already get your " + p + " taken care of? Either way, the free inspection still stands if you ever want a second set of eyes. \u2013 " + me],
        ["Leave the door open", 90, "Got it, thank you for letting me know! Mind if I check back in a few months? Things like " + cue + " tend to get worse with the rain, and the free inspection is always on the table. \u2013 " + me],
        ["Follow up later", 30, "No problem at all, " + first + "! I\u2019ll check back with you down the road. If anything changes with your " + p + " before then, just text me here. Have a great day! \u2013 " + me]
      ],
      pos: [
        ["Book it", "Awesome, " + first + "! I have tomorrow at 10am, 2pm or 6pm open for your free inspection \u2014 which works best for you?"],
        ["What is it?", "It\u2019s a free inspection on your " + p + " \u2014 we take a look, show you exactly where things stand, and give you a price in writing. No cost, no obligation. Does 10am or 2pm work better?"],
        ["Maybe / busy", "No rush! What works better for you this week \u2014 a weekday evening or a Saturday morning? I\u2019ll save you a spot for the free inspection."],
        ["Who is this?", "Hi! It\u2019s " + me + " with " + c + " \u2014 we met at your door about your " + p + ". We\u2019re doing free inspections in your area and I saved you a spot. Want me to lock it in?"],
        ["Confirm booked", "Perfect, you\u2019re all set" + (appt ? " for " + appt : "") + (addr ? " at " + addr : "") + ". Will everyone on the title be home too, so they can see it firsthand? Thank you! \u2013 " + me]
      ]
    };
  }
  function openReplies(name, phone, prod, addr, appt, leadRef){
    var d = digits(phone); if (d.length !== 10){ alert("No 10-digit phone number on this lead."); return; }
    var first = String(name || "").split(" ")[0] || "there", R = replies(first, prod, addr, appt);
    var ov = document.createElement("div"); ov.className = "tm-ov";
    var sec = function(t, arr, col){ return '<div class="tm-lbl" style="color:' + col + '">' + t + '</div>' + arr.map(function(x, i){
      var days = typeof x[1] === "number" ? x[1] : 0, txt = days ? x[2] : x[1];
      return '<div class="tm-rp"><b>' + esc(x[0]) + (days ? ' <span style="font-weight:600;color:var(--text-muted)">\u00b7 follow up in ' + (days >= 30 ? Math.round(days / 30) + ' mo' : days + ' days') + '</span>' : '') + '</b><p>' + esc(txt) + '</p><a href="sms:+1' + d + '&body=' + encodeURIComponent(txt) + '" data-rp="' + esc(x[0]) + '" data-days="' + days + '">Send \u203a</a></div>'; }).join(""); };
    ov.innerHTML = '<div class="tm-sheet"><div class="tm-name" style="font-size:18px">\ud83d\udcac Text replies \u2014 ' + esc(name || fmtPh(d)) + '</div><div class="tm-sub">' + esc(fmtPh(d)) + ' \u00b7 always steer to the free inspection</div>' +
      sec("\ud83d\udc4d They\u2019re interested", R.pos, "#0b6b3a") + sec("\ud83d\udc4e \u201cNo thanks\u201d", R.neg, "#a8321f") +
      '<textarea id="rpNote" rows="2" class="tm-q" placeholder="Note to stamp on the lead (optional) \u2014 e.g. what they said"></textarea>' +
      '<p class="tm-help" style="margin-top:10px">A \u201cno\u201d never kills the lead \u2014 sending one of these turns it into a follow-up and it comes back in Due. Only if they say stop: send nothing else and mark Do not call.</p>' +
      '<button type="button" class="tm-go" id="rpClose">Close</button></div>';
    document.body.appendChild(ov);
    ov.addEventListener("click", function(e){
      if (e.target === ov || e.target.id === "rpClose"){ ov.remove(); return; }
      var a = e.target.closest("[data-rp]"); if (!a) return;
      var note = (document.getElementById("rpNote") || {}).value; note = note ? note.trim() : "";
      var stamp = "\ud83d\udcac Texted back \u2014 replied: " + a.getAttribute("data-rp") + (note ? " \u2014 \u201c" + note + "\u201d" : "");
      if (leadRef){
        LG.addLog(leadRef, stamp); if (note) leadRef.notes = (leadRef.notes ? leadRef.notes + "\n" : "") + new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" }) + ": " + note;
        var dd = +a.getAttribute("data-days"); if (dd) followUp(leadRef, dd, "Texted back \u201cno thanks\u201d"); else LG.save();
      }
      var item = list.filter(function(c){ return leadRef ? c.src === leadRef.id : c.phone === d; })[0];
      if (item){ item.hist = item.hist || []; item.hist.unshift({ ts: Date.now(), o: "text", note: stamp }); save(); }
      setTimeout(function(){ ov.remove(); if (back) goBack(); else if (view.classList.contains("active")) render(); }, 300);
    });
  }
  window.TM_replies = function(l){ openReplies(l.homeowner_name || [l.first_name, l.last_name].filter(Boolean).join(" "), l.phone, (l.interests || [])[0], l.address, l.appt_date ? ldate(l) : "", l); };

  // ---------- render ----------
  var mode = "dial", cur = null, prod = null, timerT0 = 0, timerInt = null;
  function header(){
    var s = todayStats(), k = counts();
    return '<div class="tm-stats"><div><b>' + s.dials + '</b><span>Dials</span></div><div><b>' + s.contacts + '</b><span>Contacts</span></div><div><b>' + s.appts + '</b><span>Appts</span></div><div><b>' + s.cr + '%</b><span>Contact</span></div><div><b>' + s.br + '%</b><span>Booking</span></div></div>' +
      '<div class="tm-tabs"><button data-tm="dial"' + (mode === "dial" ? ' class="on"' : '') + '>📞 Dial</button><button data-tm="list"' + (mode === "list" ? ' class="on"' : '') + '>📋 List (' + k.all + ')</button><button data-tm="leads"' + (mode === "leads" ? ' class="on"' : '') + '>\ud83d\udd01 Leads</button><button data-tm="add"' + (mode === "add" ? ' class="on"' : '') + '>➕ Add</button></div>';
  }
  function render(){
    clearInterval(timerInt);
    var h = header() + bookedPanel() + '<input id="tmS" class="tm-q" type="search" placeholder="\ud83d\udd0e Search any lead \u2014 name, phone or address" value="' + esc(sq) + '">';
    if (sq.trim()){ body.innerHTML = h + searchHtml(); wire(); return; }
    if (mode === "add") h += addHtml();
    else if (mode === "list") h += listHtml();
    else if (mode === "leads") h += leadsHtml();
    else h += dialHtml();
    body.innerHTML = h;
    wire();
  }
  function dialHtml(){
    if (!list.length) return '<div class="tm-card tm-empty"><b>No numbers yet.</b><p>Tap <b>➕ Add</b> to paste or import your call list.</p></div>' + rules();
    cur = cur && !DNC_ST[cur.status] && list.indexOf(cur) > -1 ? cur : nextUp();
    if (!cur){ var k = counts(); return '<div class="tm-card tm-empty"><b>List done for now 🎉</b><p>' + k.cb + ' callbacks scheduled · ' + k.retry + ' no-answers waiting to retry (2 hours apart).</p></div>' + rules(); }
    var ps = products(), slp = srcLead(cur), lp = slp && (slp.interests || []).filter(function(x){ return ps.indexOf(x) > -1; })[0];
    prod = prod && ps.indexOf(prod) > -1 ? prod : (cur.prod || lp || ps[0]);
    var hours = inHours();
    return (back ? '<button type="button" class="tm-back" id="tmBack">\u21a9\ufe0f Back to campaign' + (back.cur && back.mode === "dial" ? ' \u2014 ' + esc(back.cur.name || fmtPh(back.cur.phone)) : '') + '</button>' : '') +
      '<div class="tm-card">' +
      (cur.status === "cb" ? '<div class="tm-flag">⏰ Callback' + (cur.cb_note ? ' — ' + esc(cur.cb_note) : '') + '</div>' : '') +
      '<div class="tm-name">' + esc(cur.name || "Homeowner") + '</div>' +
      '<div class="tm-sub">' + esc([cur.address, cur.city, cur.zip].filter(Boolean).join(", ") || "No address") + '</div>' +
      (function(){ var sl = srcLead(cur); return mapsHtml(cur.address, [cur.city, cur.zip].filter(Boolean).join(" "), sl && sl.lat, sl && sl.lng) + notesHtml(sl); })() +
      (srcLead(cur) ? '<div class="tm-sub">Met at the door ' + ageDays(srcLead(cur)) + ' days ago</div>' : '') +
      '<div class="tm-sub">Tries: ' + (cur.tries || 0) + (cur.notes ? ' · ' + esc(cur.notes) : '') + '</div>' +
      histHtml(cur) +
      (hours ? '<a class="tm-call" id="tmCall" href="tel:+1' + digits(cur.phone) + '">📞 Call ' + esc(fmtPh(cur.phone)) + '</a>'
             : '<div class="tm-call off">🌙 Outside calling hours (8 AM – 9 PM)</div>') +
      '<div class="tm-timer" id="tmTimer"></div>' +
      '<div class="tm-lbl">Pitch</div><div class="tm-prod">' + ps.map(function(p){ return '<button data-prod="' + esc(p) + '"' + (p === prod ? ' class="on"' : '') + '>' + esc(p) + '</button>'; }).join("") + '</div>' +
      (cur.camp ? '<div class="tm-flag" style="background:#e9edf2;color:#152535">\ud83d\udccb ' + esc(cur.camp) + '</div>' : '') +
      (cur.q && srcLead(cur) ? '<details class="tm-script" open><summary>\ud83d\udcdd ' + (cur.q === "blow" ? "Blowout" : "Rehash") + ' script</summary><div class="tm-s"><p>' + leadScript(cur.q, srcLead(cur)) + '</p></div></details>'
        : '<details class="tm-script" open><summary>\ud83d\udcdd Phone script</summary>' + scriptHtml(cur, prod) + '</details>') +
      vmHtml(cur) + '<button type="button" class="tm-rpb" id="tmRp">\ud83d\udcac Text replies (they texted back)</button>' +
      '<div class="tm-lbl">Outcome</div><div class="tm-out">' +
        ["na","vm","cb","ni","wrong","dnc","reload","booked"].map(function(o){ return '<button data-out="' + o + '" style="--c:' + OUT[o].c + '"' + (o === "booked" ? ' class="big"' : '') + '>' + OUT[o].t + '</button>'; }).join("") +
      '</div><div id="tmForm"></div>' +
      '<button type="button" class="tm-skip" id="tmSkip">Skip for now →</button></div>' + rules();
  }
  function rules(){
    return '<details class="tm-rules"><summary>⚖️ Calling rules</summary><ul>' +
      '<li>Call only <b>8 AM – 9 PM</b> the homeowner’s time.</li>' +
      '<li>Say your name and company at the start of every call.</li>' +
      '<li>Door leads (they asked about a project): OK to call for <b>3 months</b>. Customers who bought: <b>18 months</b>. Older than that and their number is on the National Do Not Call Registry \u2192 don\u2019t call unless they gave written permission. Purchased or cold lists: scrub against the Registry first.</li>' +
      '<li>Anyone who asks not to be called → tap <b>Do not call</b>. They’re never shown again.</li>' +
      '<li>Dial by hand only — no auto-dialers or recorded messages to cell phones without written consent.</li>' +
      '<li>No price quotes or promises on the phone.</li></ul></details>';
  }
  var tq = "", sq = "";
  function searchHtml(){
    var ql = sq.trim().toLowerCase(), qd = digits(sq), seen = {};
    var hitL = function(n, p, a){ return (qd.length >= 3 && digits(p).indexOf(qd) > -1) || (/[a-z]/.test(ql) && ((n || "").toLowerCase().indexOf(ql) > -1 || (a || "").toLowerCase().indexOf(ql) > -1)); };
    var ls = LG.leads.filter(function(l){ return hitL(lname(l), l.phone, l.address); }).slice(0, 40);
    ls.forEach(function(l){ seen[digits(l.phone)] = 1; });
    var cs = list.filter(function(c){ return !seen[c.phone] && hitL(c.name, c.phone, c.address); }).slice(0, 20);
    if (!ls.length && !cs.length) return '<div class="tm-card tm-empty"><p>No lead or number matches \u201c' + esc(sq) + '\u201d.</p></div>';
    return ls.map(function(l){ return '<div class="tm-row" data-sl="' + esc(l.id) + '"><div><b>' + esc(lname(l)) + '</b><span>' + esc(fmtPh(l.phone) || "No phone") + ' \u00b7 ' + esc(l.address || "") + '</span><span>' + esc(l.status || "New") + (l.appt_date ? ' \u00b7 ' + esc(ldate(l)) : '') + ' \u00b7 met ' + ageDays(l) + ' days ago</span></div><em>Call \u203a</em></div>'; }).join("") +
      cs.map(function(c){ return '<div class="tm-row" data-pick="' + c.id + '"><div><b>' + esc(c.name || fmtPh(c.phone)) + '</b><span>' + esc(fmtPh(c.phone)) + ' \u00b7 call list</span></div><em>' + (c.status ? OUT[c.status].t : 'Call \u203a') + '</em></div>'; }).join("");
  }
  function openLeadCall(l){
    var d = digits(l.phone); if (d.length !== 10){ alert("This lead has no 10-digit phone number."); return; }
    var it = list.filter(function(c){ return c.src === l.id || c.phone === d; })[0];
    var st = l.status || "New", q = ["Blow Out","No Show","No Mr./Mrs.","Call to Cancel"].indexOf(st) > -1 ? "blow" : st === "Pitch & Miss" ? "rehash" : null;
    if (!it){
      it = { id: "t_" + Date.now().toString(36) + Math.random().toString(36).slice(2,6), name: lname(l), phone: d, address: l.address || "", zip: l.zip || "", city: "",
        notes: [st, (l.interests || []).join(", ")].filter(Boolean).join(" \u00b7 "), tries: 0, hist: [], src: l.id, q: q, camp: "Search" };
      list.push(it); save();
    } else { it.src = it.src || l.id; if (DNC_ST[it.status] && it.status !== "dnc") delete it.status; }
    if (it.status === "dnc"){ alert(lname(l) + " is marked Do Not Call."); return; }
    remember(); cur = it; prod = null; sq = ""; mode = "dial"; render(); window.scrollTo(0, 0);
  }
  // Searching a lead remembers where you were, so you can jump back to your campaign
  var back = null;
  function remember(){ if (!back) back = { mode: mode, cur: cur, lq: lq, curLead: curLead }; }
  function goBack(){ if (!back) return; mode = back.mode; cur = back.cur; lq = back.lq; curLead = back.curLead; back = null; prod = null; sq = ""; render(); window.scrollTo(0, 0); toast("\u21a9\ufe0f Back to your campaign"); }
  function listHtml(){
    if (!list.length) return '<div class="tm-card tm-empty"><p>No numbers yet.</p></div>';
    var k = counts(), qd = digits(tq), ql = tq.trim().toLowerCase();
    var src = !ql ? list : list.filter(function(c){ return (qd.length >= 3 && c.phone.indexOf(qd) > -1) || (/[a-z]/.test(ql) && ((c.name || "").toLowerCase().indexOf(ql) > -1 || (c.address || "").toLowerCase().indexOf(ql) > -1)); });
    var order = src.slice().sort(function(a, b){ var r = function(c){ return DNC_ST[c.status] ? 3 : c.status === "cb" ? 0 : !c.status ? 1 : 2; }; return r(a) - r(b); });
    return '<div class="tm-sum">' + k.fresh + ' new · ' + k.cb + ' callbacks · ' + k.retry + ' retry · ' + k.done + ' done</div>' +
      order.map(function(c){
        var st = c.status ? OUT[c.status].t : "New";
        return '<div class="tm-row" data-pick="' + c.id + '"><div><b>' + esc(c.name || fmtPh(c.phone)) + '</b><span>' + esc(fmtPh(c.phone)) + (c.address ? ' · ' + esc(c.address) : '') + '</span></div>' +
          '<em style="color:' + (c.status ? OUT[c.status].c : '#1d4f8a') + '">' + st + (c.status === "cb" && c.cb_at ? '<br>' + new Date(c.cb_at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : '') + '</em></div>';
      }).join("") +
      '<button type="button" class="tm-clear" id="tmClear">Remove finished numbers</button>';
  }
  var CAMP = [
    ["fresh", "\ud83c\udd95 New / never booked", function(st){ return ["New","Contacted","No Answer","Bad Number"].indexOf(st) > -1; }, null],
    ["reset", "\ud83d\udca8 Reset (No Demo)", function(st){ return ["Blow Out","No Show","No Mr./Mrs.","Call to Cancel"].indexOf(st) > -1; }, "blow"],
    ["rehash", "\u267b\ufe0f Rehash (Demo, No Sale)", function(st){ return st === "Pitch & Miss"; }, "rehash"],
    ["dead", "\ud83d\udc80 Not interested (re-knock by phone)", function(st){ return st === "Not Interested"; }, null],
    ["cancel", "\ud83d\udeab Cancelled", function(st){ return st === "Cancelled"; }, null]
  ];
  // Campaigns by lead age (days since you met them at the door); skips Sold, Not Interested and upcoming appointments
  var AGE = [
    ["a7",   "\ud83d\udd25 This week (0\u20137 days)", 0, 7],
    ["a30",  "\ud83d\udcc5 1\u20134 weeks old (8\u201330 days)", 8, 30],
    ["a90",  "\ud83d\uddd3\ufe0f 1\u20133 months old", 31, 90],
    ["a180", "\ud83d\udd70\ufe0f 3\u20136 months old \u26a0\ufe0f check Do Not Call", 91, 180],
    ["aold", "\ud83d\udce6 6+ months old \u26a0\ufe0f check Do Not Call", 181, 99999]
  ];
  function ageDays(l){ return Math.floor((Date.now() - (+l.created_at || Date.now())) / 864e5); }
  function ageOk(l){ var st = l.status || "New", t = todayISO(); return st !== "Sold" && st !== "Not Interested" && !(l.appt_date && l.appt_date >= t && ["Appt Set","Confirmed","Sent to Monday","Rep Reset","Reset","Rolled","Confirm NA"].indexOf(st) > -1); }
  function campLeads(k){
    var a = AGE.filter(function(x){ return x[0] === k; })[0];
    if (a) return LG.leads.filter(function(l){ var d = ageDays(l); return d >= a[2] && d <= a[3] && ageOk(l) && digits(l.phone).length === 10; })
      .sort(function(x, y){ return (+y.created_at || 0) - (+x.created_at || 0); });
    var c = CAMP.filter(function(x){ return x[0] === k; })[0]; return LG.leads.filter(function(l){ return c[2](l.status || "New") && digits(l.phone).length === 10; }); }
  function addCamp(k){
    var c = CAMP.filter(function(x){ return x[0] === k; })[0] || AGE.filter(function(x){ return x[0] === k; }).map(function(a){ return [a[0], a[1], null, null]; })[0], have = {}; list.forEach(function(x){ have[digits(x.phone)] = x; });
    var added = 0, dup = 0;
    campLeads(k).forEach(function(l){
      var d = digits(l.phone);
      if (have[d]){ dup++; return; }
      var it = { id: "t_" + Date.now().toString(36) + Math.random().toString(36).slice(2,6), name: lname(l), phone: d, address: l.address || "", zip: l.zip || "", city: "",
        notes: [l.status, (l.interests || []).join(", ")].filter(Boolean).join(" \u00b7 "), tries: 0, hist: [], src: l.id, q: c[3], camp: c[1].replace(/^\S+\s/, "") };
      list.push(it); have[d] = it; added++;
    });
    save(); return { added: added, dup: dup };
  }
  function addHtml(){
    var btn = function(c){ var n = campLeads(c[0]).length; return '<button type="button" class="tm-campb" data-camp="' + c[0] + '"' + (n ? '' : ' disabled') + '>' + c[1] + ' <b>' + n + '</b></button>'; };
    return '<div class="tm-card"><div class="tm-lbl" style="margin-top:0">Campaigns by lead age</div><p class="tm-help">Your door leads, by how long ago you met them (newest first). Skips Sold, Not Interested and upcoming appointments. Booking one updates that same lead.</p>' +
      AGE.map(btn).join("") + '</div>' +
      '<div class="tm-card"><div class="tm-lbl" style="margin-top:0">Campaigns by status</div>' +
      CAMP.map(function(c){ var n = campLeads(c[0]).length; return '<button type="button" class="tm-campb" data-camp="' + c[0] + '"' + (n ? '' : ' disabled') + '>' + c[1] + ' <b>' + n + '</b></button>'; }).join("") + '</div>' +
      '<div class="tm-card"><div class="tm-lbl">Paste your call list</div>' +
      '<p class="tm-help">One per line: name, phone, address (any order). Or paste a CSV with a header row (Name, Phone, Address, City, Zip, Notes).</p>' +
      '<textarea id="tmPaste" rows="8" placeholder="Maria Lopez, 619-555-1234, 123 Main St\nJohn Smith, (858) 555-9876, 45 Oak Ave, 92113"></textarea>' +
      '<button type="button" class="tm-go" id="tmAddGo">Add to call list</button>' +
      '<label class="tm-file">📂 Import a .csv file<input type="file" id="tmFile" accept=".csv,text/csv,text/plain" hidden></label>' +
      '<div class="tm-lbl" style="margin-top:16px">Or add one</div>' +
      '<input id="tmN" placeholder="Name"><input id="tmP" placeholder="Phone" inputmode="tel"><input id="tmA" placeholder="Address"><input id="tmZ" placeholder="Zip" inputmode="numeric">' +
      '<button type="button" class="tm-go" id="tmOne">Add number</button><div id="tmMsg" class="tm-help"></div></div>';
  }

  // call history: every time this number was called (across campaigns), when, and whether you reached them (preview until approved)
  function histOn(){ return true; }   // live
  function histHtml(c){
    if (!histOn() || !c) return "";
    var ph = digits(c.phone).slice(-10), rows = [];
    list.forEach(function(x){ if (x === c || (ph && digits(x.phone).slice(-10) === ph)) (x.hist || []).forEach(function(h){ if (OUT[h.o]) rows.push(h); }); });
    var seen = {}; rows = rows.filter(function(h){ var k = h.ts + h.o; if (seen[k]) return false; seen[k] = 1; return true; }).sort(function(a, b){ return b.ts - a.ts; });
    if (!rows.length) return '<div class="tm-hist"><div class="tm-hh">\ud83d\udcde Call history</div><div class="tm-hr" style="color:#6b7570">Not called yet</div></div>';
    var reached = rows.filter(function(h){ return OUT[h.o].contact; }).length;
    return '<details class="tm-hist"' + (rows.length <= 4 ? ' open' : '') + '><summary class="tm-hh">\ud83d\udcde Call history \u2014 ' + rows.length + ' call' + (rows.length > 1 ? 's' : '') + ' \u00b7 ' + reached + ' reached</summary>' +
      rows.map(function(h){ var ok = OUT[h.o].contact, d = new Date(h.ts);
        return '<div class="tm-hr"><span class="tm-hb ' + (ok ? 'ok' : 'no') + '">' + (ok ? '\u2705 Contacted' : '\u274c Not reached') + '</span>' +
          '<span class="tm-ht">' + d.toLocaleDateString("en-US", { weekday: "short", month: "numeric", day: "numeric" }) + ' \u00b7 ' + d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) + '</span>' +
          '<span class="tm-ho">' + esc(OUT[h.o].t) + (h.note && h.o !== "cb" ? ' \u2014 ' + esc(h.note) : '') + '</span></div>'; }).join("") + '</details>';
  }
  // ---------- outcomes ----------
  function record(o, extra){
    var c = cur; if (!c) return;
    c.status = o; c.last = Date.now(); c.tries = (c.tries || 0) + 1; c.prod = prod;
    c.hist = c.hist || []; c.hist.unshift({ ts: Date.now(), o: o, note: extra || "" });
    if (o !== "cb"){ delete c.cb_at; delete c.cb_note; }
    if ((o === "na" || o === "vm") && c.tries >= 4) c.status = "ni", c.hist[0].note = "4 tries, no answer";
    calls.push({ ts: Date.now(), o: o, id: c.id });
    var sl = srcLead(c); if (sl && o !== "booked" && o !== "reload" && o !== "ni"){ LG.addLog(sl, "Phone call (" + (c.camp || "telemarketing") + "): " + OUT[o].t + (extra ? " \u2014 " + extra : "")); if (o === "dnc"){ sl.status = "Not Interested"; LG.addLog(sl, "Do Not Call \u2014 asked not to be called"); } LG.save(); }
    save(); cur = null; prod = null;
    if (back) return goBack();
    render();
  }
  function formCb(){
    var f = document.getElementById("tmForm");
    f.innerHTML = '<div class="tm-sub2"><div class="tm-lbl">Call back when?</div>' +
      '<div class="tm-quick"><button data-cbq="60">In 1 hour</button><button data-cbq="tonight">Tonight 6 PM</button><button data-cbq="tmrw">Tomorrow 10 AM</button></div>' +
      '<input type="datetime-local" id="tmCbAt"><input id="tmCbNote" placeholder="Note (e.g. ask for the husband)"><button type="button" class="tm-go" id="tmCbSave">Save callback</button></div>';
    f.querySelectorAll("[data-cbq]").forEach(function(b){ b.onclick = function(){
      var d = new Date(), q = b.getAttribute("data-cbq");
      if (q === "60") d = new Date(Date.now() + 3600e3); else if (q === "tonight"){ d.setHours(18,0,0,0); } else { d.setDate(d.getDate() + 1); d.setHours(10,0,0,0); }
      var loc = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0,16);
      document.getElementById("tmCbAt").value = loc; }; });
    document.getElementById("tmCbSave").onclick = function(){
      var v = document.getElementById("tmCbAt").value; if (!v){ alert("Pick when to call back."); return; }
      cur.cb_at = new Date(v).getTime(); cur.cb_note = document.getElementById("tmCbNote").value.trim();
      record("cb", new Date(cur.cb_at).toLocaleString());
    };
    f.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  function timesHtml(){ var o = ""; for (var m = 540; m <= 1140; m += 30){ var h = Math.floor(m / 60), mm = m % 60, ap = h >= 12 ? "PM" : "AM", hh = h % 12 || 12; var t = hh + ":" + (mm ? "30" : "00") + " " + ap; o += '<option' + (t === "10:00 AM" ? " selected" : "") + '>' + t + '</option>'; } return o; }
  function srcLead(c){ return c && c.src ? LG.leads.filter(function(l){ return l.id === c.src; })[0] : null; }
  // Voicemail: under 30 seconds, name + company twice, one reason, the free inspection, number twice
  function vmHtml(c){
    var sl = srcLead(c), f = esc(sl ? lfirst(sl) : ((c.name || "").split(" ")[0] || "there")), me = esc(rep()), num = esc(fmtPh(getSet("tele_vm_phone", "6198796874")));
    var p = esc(String(prod || "roof").toLowerCase().replace("/", " and ")), say;
    if (c.q === "blow") say = "Hi " + f + ", it\u2019s " + me + " with " + esc(co()) + ". We had you down for a free estimate on your " + p + " and looks like something came up \u2014 no worries at all. We\u2019re back in your area tomorrow and I saved you a spot for a free inspection.";
    else if (c.q === "rehash") say = "Hi " + f + ", it\u2019s " + me + " with " + esc(co()) + ". Quick follow-up on the estimate for your " + p + " \u2014 I have some good news on the price I want to share with you.";
    else if (sl) say = "Hi " + f + ", it\u2019s " + me + " with " + esc(co()) + " \u2014 we met at your door about your " + p + ". We\u2019re doing free inspections in your area tomorrow and I saved you a spot \u2014 no cost, no obligation.";
    else say = "Hi " + f + ", this is " + me + " with " + esc(co()) + ". We\u2019re doing free inspections in your neighborhood tomorrow on " + p + ", and I\u2019d love to save you a spot \u2014 no cost, no obligation.";
    return '<details class="tm-script" style="border-color:var(--border)"><summary>\ud83c\udf99\ufe0f Voicemail script</summary><div class="tm-s"><p>' + say +
      " If you\u2019re interested, call me back or just send me a text at " + num + " and I\u2019ll get you on the schedule. Again, it\u2019s " + me + ", " + num + ". Talk soon!</p><i>Under 30 seconds. Smile while you talk. Then tap Left voicemail.</i></div>" +
      '<div class="tm-row2" style="padding-bottom:10px"><input id="vmP" value="' + num + '" placeholder="Callback number" inputmode="tel"></div></details>';
  }
  // Sold before -> book a Reload (next project for an existing customer) and send it to the confirmer
  // See the house: Apple Maps (satellite) or Google Maps (Street View when we have the pin)
  function mapsHtml(addr, zip, lat, lng){
    var a = [addr, zip].filter(Boolean).join(", "); if (!a && !(lat && lng)) return "";
    var q = a ? a + (/\bCA\b/i.test(a) ? "" : ", CA") : lat + "," + lng;
    var apple = "https://maps.apple.com/?q=" + encodeURIComponent(q) + (lat && lng ? "&ll=" + lat + "," + lng : "&address=" + encodeURIComponent(q)) + "&t=k";
    var goo = lat && lng ? "https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=" + lat + "," + lng : "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(q);
    return '<div class="tm-maps"><a href="' + esc(apple) + '" target="_blank" rel="noopener">\ud83d\uddfa\ufe0f Apple Maps</a><a href="' + esc(goo) + '" target="_blank" rel="noopener">\ud83c\udf0e Google Maps' + (lat && lng ? ' \u00b7 Street View' : '') + '</a></div>';
  }
  // Notes you took at the door when the lead was generated
  function notesHtml(l){
    if (!l) return "";
    var F = [["spouse","Spouse / DM"],["years_owned","Years owned"],["roof_age","Roof age"],["roof_layers","Roof layers"],["roof_leaks","Leaks"],["leak_location","Leak location"],
      ["solar_panels","Solar"],["last_painted","Last painted"],["paint_colors","Colors"],["cracks","Cracks"],["wear_tear","Wear & tear"],["fascia","Fascia/wood"],
      ["window_count","Windows"],["sliding_doors","Sliding doors"],["french_doors","French doors"]];
    var rows = F.filter(function(f){ var v = l[f[0]]; return v && v !== "No" && String(v).trim(); }).map(function(f){ return '<div><b>' + f[1] + ':</b> ' + esc(l[f[0]]) + '</div>'; });
    var pn = l.project_notes && typeof l.project_notes === "object" ? Object.keys(l.project_notes).filter(function(k){ return l.project_notes[k]; }).map(function(k){ return '<div><b>' + esc(k) + ':</b> ' + esc(l.project_notes[k]) + '</div>'; }) : [];
    var others = (l.others || []).filter(function(o){ return o.name; }).map(function(o){ return '<div><b>' + esc(o.rel) + ':</b> ' + esc(o.name) + '</div>'; });
    var notes = l.notes ? '<p>' + esc(l.notes).replace(/\n/g, "<br>") + '</p>' : "";
    var prods = (l.interests || []).length ? '<div><b>Interested in:</b> ' + esc(l.interests.join(", ")) + '</div>' : "";
    var body = notes + prods + pn.join("") + rows.join("") + others.join("");
    if (!body) return '<div class="tm-notes empty">\ud83d\udcdd No door notes on this lead.</div>';
    var d = ""; try{ d = new Date(+l.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }); }catch(e){}
    return '<div class="tm-notes"><div class="tm-lbl" style="margin:0 0 6px">\ud83d\udcdd Door notes' + (d ? ' \u00b7 ' + d : '') + '</div>' + body + '</div>';
  }
  function formReload(){
    var f = document.getElementById("tmForm"), sl = srcLead(cur), ps = products();
    var had = sl && (sl.interests || []).filter(function(x){ return ps.indexOf(x) > -1; })[0];
    var opt = function(sel){ return ps.map(function(p){ return '<option' + (p === sel ? ' selected' : '') + '>' + esc(p) + '</option>'; }).join(""); };
    var nm = sl ? lname(sl) : (cur.name || "");
    f.innerHTML = '<div class="tm-sub2" style="border:2px solid #b7791f"><div class="tm-lbl" style="color:#b7791f">\ud83d\udcb0 Reload \u2014 existing customer</div>' +
      '<p class="tm-help">\u201cHow\u2019s the ' + esc((had || "project").toLowerCase()) + ' treating you? \u2026 Since you\u2019re already a customer, I\u2019d love to get you a free inspection on your ___ while we\u2019re in the area. 10 or 2?\u201d</p>' +
      '<div class="tm-lbl">They bought</div><select id="rlSold">' + opt(had || ps[0]) + '</select>' +
      '<div class="tm-lbl">Reload project</div><select id="rlNew">' + opt(ps.filter(function(p){ return p !== (had || ps[0]); })[0] || ps[0]) + '</select>' +
      (sl ? '' : '<input id="rlName" placeholder="Name" value="' + esc(nm) + '"><input id="rlAddr" placeholder="Address" value="' + esc(cur.address) + '">') +
      '<div class="tm-lbl">Appointment</div><div class="tm-row2"><input type="date" id="rlD" value="' + isoAdd(1) + '"><select id="rlT">' + timesHtml() + '</select></div>' +
      '<div class="tm-quick"><button data-rq="10:00 AM">10 AM</button><button data-rq="2:00 PM">2 PM</button><button data-rq="6:00 PM">6 PM</button></div>' +
      '<textarea id="rlN" rows="2" placeholder="Notes (what they want done)"></textarea>' +
      '<button type="button" class="tm-go" style="background:#b7791f" id="rlSave">\ud83d\udcb0 Book reload & send to ' + esc(cfName()) + '</button></div>';
    f.querySelectorAll("[data-rq]").forEach(function(b){ b.onclick = function(){ document.getElementById("rlT").value = b.getAttribute("data-rq"); }; });
    document.getElementById("rlSave").onclick = function(){
      var d = document.getElementById("rlD").value, t = document.getElementById("rlT").value, sold = document.getElementById("rlSold").value, nw = document.getElementById("rlNew").value;
      if (!d){ alert("Pick the appointment date."); return; }
      var nt = document.getElementById("rlN").value.trim(), l = sl;
      if (!l){
        var parts = (document.getElementById("rlName").value.trim() || "").split(" ");
        l = { id: LG.uid(), first_name: parts[0] || "", last_name: parts.slice(1).join(" "), homeowner_name: parts.join(" "), phone: fmtPh(cur.phone),
          address: document.getElementById("rlAddr").value.trim(), zip: cur.zip || "", created_at: Date.now(), log: [], source: "Telemarketing" };
        LG.leads.push(l);
      }
      l.sold_before = sold; l.reload = true; l.interests = [nw];
      l.appt_date = d; l.appt_time = t; l.status = "Appt Set"; l.next_followup = "";
      try{ l.appt_day = new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "long" }); }catch(e){}
      l.notes = "RELOAD \u2014 sold " + sold + " before" + (nt ? ". " + nt : "") + (l.notes ? "\n" + l.notes : "");
      LG.addLog(l, "Reload booked by phone \u2014 " + nw + " (sold " + sold + " before) \u2014 " + d + " " + t);
      l.cf_sent = Date.now(); LG.addLog(l, "Sent to " + cfName() + " to confirm (reload)");
      LG.save(); cur.lead_id = l.id; if (LG.refresh) LG.refresh();
      var body = "Hey " + cfName() + ", RELOAD to confirm \u2014 sold " + sold + " before, now " + nw + ". Thank you!\n\n" + (LG.leadText ? LG.leadText(l) : lname(l));
      lastBook = { id: l.id, label: "Reload booked" }; record("reload", nw + " " + d + " " + t);
      toast("\ud83d\udcb0 Reload booked \u2014 " + t + ". Opening Messages to " + cfName() + "\u2026");
      setTimeout(function(){ location.href = smsUrl(body); }, 400);
    };
    f.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  function formBook(){
    var f = document.getElementById("tmForm"), nm = (cur.name || "").split(" ");
    f.innerHTML = '<div class="tm-sub2"><div class="tm-lbl">Appointment</div>' +
      '<input id="tbF" placeholder="First name" value="' + esc(nm[0] || "") + '"><input id="tbL" placeholder="Last name" value="' + esc(nm.slice(1).join(" ")) + '">' +
      '<input id="tbA" placeholder="Address" value="' + esc(cur.address) + '"><input id="tbZ" placeholder="Zip" inputmode="numeric" value="' + esc(cur.zip) + '">' +
      '<input id="tbS" placeholder="Spouse / other decision maker">' +
      '<div class="tm-row2"><input type="date" id="tbD" value="' + isoAdd(1) + '"><select id="tbT">' + timesHtml() + '</select></div>' +
      '<textarea id="tbN" rows="2" placeholder="What they said about the ' + esc(prod.toLowerCase()) + '"></textarea>' +
      '<button type="button" class="tm-go green" id="tbSave">✅ Book it — add to my leads</button></div>';
    document.getElementById("tbSave").onclick = function(){
      var d = document.getElementById("tbD").value, t = document.getElementById("tbT").value;
      if (!d){ alert("Pick the appointment date."); return; }
      var fn = document.getElementById("tbF").value.trim(), ln = document.getElementById("tbL").value.trim();
      var src = srcLead(cur);
      if (src){
        src.appt_date = d; src.appt_time = t; src.status = "Appt Set"; src.next_followup = "";
        try{ src.appt_day = new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "long" }); }catch(e){}
        var nt = document.getElementById("tbN").value.trim(); if (nt) src.notes = (src.notes ? src.notes + "\n" : "") + nt;
        LG.addLog(src, "Booked by phone (" + (cur.camp || "telemarketing") + ") \u2014 " + d + " " + t); LG.save(); cur.lead_id = src.id;
        if (LG.refresh) LG.refresh(); lastBook = { id: src.id, label: "Booked" }; record("booked", d + " " + t);
        toast("\u2705 Booked " + lname(src) + " \u2014 " + t + ". Lead updated."); return;
      }
      var lead = { id: LG.uid(), first_name: fn, last_name: ln, homeowner_name: [fn, ln].filter(Boolean).join(" "),
        spouse: document.getElementById("tbS").value.trim(), address: document.getElementById("tbA").value.trim(), zip: document.getElementById("tbZ").value.trim(),
        phone: fmtPh(cur.phone), interests: [prod], appt_date: d, appt_time: t, notes: document.getElementById("tbN").value.trim(),
        source: "Telemarketing", created_at: Date.now(), status: "Appt Set", next_followup: "", log: [] };
      try{ var wd = new Date(d + "T12:00:00"); lead.appt_day = wd.toLocaleDateString("en-US", { weekday: "long" }); }catch(e){}
      LG.addLog(lead, "Booked by phone (telemarketing) — " + prod);
      LG.leads.push(lead); LG.save(); cur.lead_id = lead.id;
      if (LG.refresh) LG.refresh();
      lastBook = { id: lead.id, label: "Booked" }; record("booked", d + " " + t);
      toast("✅ Booked " + (lead.homeowner_name || "appointment") + " — " + t + ". It's in your leads.");
    };
    f.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  function toast(msg){ var t = document.createElement("div"); t.className = "tm-toast"; t.textContent = msg; document.body.appendChild(t); setTimeout(function(){ t.remove(); }, 3500); }

  function wire(){
    body.querySelectorAll("[data-tm]").forEach(function(b){ b.onclick = function(){ mode = b.getAttribute("data-tm"); sq = ""; render(); }; });
    var si = document.getElementById("tmS");
    if (si) si.addEventListener("input", function(){ sq = si.value; var pos = si.selectionStart; render(); var n = document.getElementById("tmS"); if (n){ n.focus(); try{ n.setSelectionRange(pos, pos); }catch(e){} } });
    body.querySelectorAll("[data-sl]").forEach(function(r){ r.onclick = function(){ var l = LG.leads.filter(function(x){ return x.id === r.getAttribute("data-sl"); })[0]; if (l) openLeadCall(l); }; });
    body.querySelectorAll("[data-prod]").forEach(function(b){ b.onclick = function(){ prod = b.getAttribute("data-prod"); render(); }; });
    body.querySelectorAll("[data-out]").forEach(function(b){ b.onclick = function(){
      var o = b.getAttribute("data-out");
      if (o === "cb") return formCb();
      if (o === "booked") return formBook();
      if (o === "reload") return formReload();
      if (o === "ni") return fuChooser(document.getElementById("tmForm"), function(days){ var sl = srcLead(cur); if (sl) followUp(sl, days, "Phone call: not interested right now"); else { cur.cb_at = Date.now() + days * 864e5; } record("ni", "follow up in " + days + " days"); });
      if (o === "dnc" && !confirm("Mark " + (cur.name || fmtPh(cur.phone)) + " as Do Not Call? They won't come up again.")) return;
      record(o);
    }; });
    body.querySelectorAll("[data-lq]").forEach(function(b){ b.onclick = function(){ lq = b.getAttribute("data-lq"); curLead = null; rate = {}; render(); }; });
    body.querySelectorAll("[data-ld]").forEach(function(r){ r.onclick = function(){ curLead = LG.leads.filter(function(x){ return x.id === r.getAttribute("data-ld"); })[0] || null; rate = {}; render(); window.scrollTo(0, 0); }; });
    body.querySelectorAll("[data-lo]").forEach(function(b){ b.onclick = function(){ leadOutcome(b.getAttribute("data-lo")); }; });
    body.querySelectorAll("[data-rate]").forEach(function(b){ b.onclick = function(){ rate[b.getAttribute("data-rate")] = +b.getAttribute("data-n"); render(); }; });
    var ca = document.getElementById("cfAll");
    if (ca) ca.addEventListener("click", function(){ markSent(leadsFor("conf").filter(function(l){ return !l.cf_sent; })); setTimeout(render, 600); });
    body.querySelectorAll("[data-cf]").forEach(function(r){ r.onclick = function(){
      var l = LG.leads.filter(function(x){ return x.id === r.getAttribute("data-cf"); })[0]; if (!l) return;
      if (l.cf_sent && !confirm(lname(l) + " was already sent to " + cfName() + ". Send again?")) return;
      markSent([l]); location.href = smsUrl(cfBody([l])); setTimeout(render, 600); }; });
    var bf = document.getElementById("bkForm");
    if (bf) bf.addEventListener("click", function(e){
      var l = LG.leads.filter(function(x){ return lastBook && x.id === lastBook.id; })[0]; if (!l) return;
      LG.addLog(l, "Booking form opened"); LG.save();
      // iPhone: open in the real Safari app (not a sheet over this app) so you can switch back and forth
      var ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      if (ios){ e.preventDefault(); window.location.href = "x-safari-" + BOOK_FORM; }
    });
    var bd = document.getElementById("bkDone"); if (bd) bd.onclick = function(){ lastBook = null; render(); };
    var qi = document.getElementById("tmQ");
    if (qi) qi.addEventListener("input", function(){ tq = qi.value; var pos = qi.selectionStart; render(); var n = document.getElementById("tmQ"); if (n){ n.focus(); try{ n.setSelectionRange(pos, pos); }catch(e){} } });
    var rb2 = document.getElementById("tlRp"); if (rb2) rb2.onclick = function(){ if (curLead) window.TM_replies(curLead); };
    var bk = document.getElementById("tmBack"); if (bk) bk.onclick = goBack;
    var rb = document.getElementById("tmRp");
    if (rb) rb.onclick = function(){ var sl = srcLead(cur); if (sl) return window.TM_replies(sl); openReplies(cur.name, cur.phone, prod, cur.address, "", null); };
    var vp = document.getElementById("vmP");
    if (vp) vp.onchange = function(){ if (digits(vp.value).length !== 10){ alert("Enter a 10-digit number."); return; } setSet("tele_vm_phone", digits(vp.value)); render(); };
    var cn = document.getElementById("cfN"), cp = document.getElementById("cfP");
    if (cn) cn.onchange = function(){ setSet("tele_cf_name", cn.value.trim() || "Jorge"); render(); };
    if (cp) cp.onchange = function(){ if (digits(cp.value).length !== 10){ alert("Enter a 10-digit number."); return; } setSet("tele_cf_phone", digits(cp.value)); render(); };
    var tb = document.getElementById("tlBack"); if (tb) tb.onclick = function(){ curLead = null; render(); };
    var to = document.getElementById("tlOpen"); if (to) to.onclick = function(){ if (curLead && LG.openDetail) LG.openDetail(curLead.id); };
    ["tlCon","tlRep"].forEach(function(id){ var el = document.getElementById(id); if (el) el.onchange = function(){ setSet(id === "tlCon" ? "tele_contractor" : "tele_rep", el.value.trim()); render(); }; });
    var call = document.getElementById("tmCall");
    if (call) call.addEventListener("click", function(){
      timerT0 = Date.now(); clearInterval(timerInt);
      timerInt = setInterval(function(){ var s = Math.floor((Date.now() - timerT0) / 1000), el = document.getElementById("tmTimer"); if (el) el.textContent = "⏱ " + Math.floor(s / 60) + ":" + ("0" + s % 60).slice(-2); }, 1000);
    });
    var sk = document.getElementById("tmSkip");
    if (sk) sk.onclick = function(){ var i = list.indexOf(cur); if (i > -1){ list.splice(i, 1); list.push(cur); save(); } cur = null; render(); };
    body.querySelectorAll("[data-pick]").forEach(function(r){ r.onclick = function(){
      var c = list.filter(function(x){ return x.id === r.getAttribute("data-pick"); })[0]; if (!c) return;
      if (c.lead_id && LG.openDetail){ LG.openDetail(c.lead_id); return; }
      if (sq && c.status !== "dnc" && DNC_ST[c.status]) delete c.status;
      if (DNC_ST[c.status]) { alert((c.name || fmtPh(c.phone)) + ": " + OUT[c.status].t + (c.hist && c.hist[0] && c.hist[0].note ? " (" + c.hist[0].note + ")" : "")); return; }
      if (sq) remember(); cur = c; sq = ""; mode = "dial"; render(); window.scrollTo(0, 0); }; });
    var clr = document.getElementById("tmClear");
    if (clr) clr.onclick = function(){
      var n = list.filter(function(c){ return c.status === "booked" || c.status === "ni" || c.status === "wrong"; }).length;
      if (!n){ alert("Nothing finished to remove. Do-not-call numbers are always kept so they're never re-added."); return; }
      if (!confirm("Remove " + n + " finished numbers (booked, not interested, wrong number)? Do-not-call numbers stay blocked.")) return;
      list = list.filter(function(c){ return !(c.status === "booked" || c.status === "ni" || c.status === "wrong"); }); save(); render(); };
    var go = document.getElementById("tmAddGo");
    if (go) go.onclick = function(){ var r = addRows(parseRows(document.getElementById("tmPaste").value)); msg(r); };
    var fl = document.getElementById("tmFile");
    if (fl) fl.onchange = function(){ var f = fl.files[0]; if (!f) return; var rd = new FileReader(); rd.onload = function(){ msg(addRows(parseRows(rd.result))); }; rd.readAsText(f); };
    body.querySelectorAll("[data-camp]").forEach(function(b){ b.onclick = function(){ msg(addCamp(b.getAttribute("data-camp"))); }; });
    var one = document.getElementById("tmOne");
    if (one) one.onclick = function(){
      var r = { name: document.getElementById("tmN").value.trim(), phone: document.getElementById("tmP").value.trim(), address: document.getElementById("tmA").value.trim(), zip: document.getElementById("tmZ").value.trim() };
      if (digits(r.phone).length !== 10){ alert("Enter a 10-digit phone number."); return; }
      msg(addRows([r]));
    };
  }
  function msg(r){
    var m = document.getElementById("tmMsg") || {};
    toast(r.added ? "Added " + r.added + " number" + (r.added === 1 ? "" : "s") + (r.dup ? " (" + r.dup + " already on the list)" : "") : r.dup ? "Those numbers are already on your list." : "No 10-digit phone numbers found.");
    if (r.added){ mode = "dial"; render(); }
  }

  // First campaigns, ready to go: Reset (No Demo) first, then Rehash, then New / never booked
  function autoCampaigns(){
    if (getSet("tele_auto_v2", "")) return;
    list = list.filter(function(c){ return !(c.src && !c.status && !(c.tries > 0)); });   // drop not-yet-called status campaign items
    var tot = 0; AGE.forEach(function(a){ tot += addCamp(a[0]).added; });
    setSet("tele_auto_v2", "1");
    if (tot) toast("\ud83d\udcde " + tot + " of your leads loaded by age \u2014 newest first. Start dialing!");
  }
  btn.addEventListener("click", function(){ autoCampaigns(); mode = list.length ? "dial" : "add"; render(); LG.showView("view-tele"); });
  document.getElementById("backFromTeleBtn").addEventListener("click", function(){ clearInterval(timerInt); LG.showView("view-list"); if (LG.refresh) LG.refresh(); });

  var css = document.createElement("style");
  css.textContent =
    ".tm-stats{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-bottom:10px}.tm-stats div{background:#fff;border:1px solid var(--border);border-radius:10px;padding:8px 2px;text-align:center}" +
    ".tm-stats b{display:block;font-size:18px;color:var(--brand)}.tm-stats span{font-size:10.5px;font-weight:700;color:var(--text-muted);text-transform:uppercase}" +
    ".tm-tabs{display:flex;gap:6px;margin-bottom:12px}.tm-tabs button{flex:1;padding:10px 2px;white-space:nowrap;border-radius:10px;border:1px solid var(--border);background:#fff;font-weight:800;font-size:14px;color:var(--text)}.tm-tabs button.on{background:var(--brand);color:#fff;border-color:var(--brand)}" +
    ".tm-card{background:#fff;border:1px solid var(--border);border-radius:14px;padding:14px;margin-bottom:12px}.tm-empty{text-align:center}.tm-name{font-size:22px;font-weight:800}.tm-sub{color:var(--text-muted);font-size:14px;margin-top:2px}" +
    ".tm-hist{background:#f6f7f9;border-radius:10px;padding:8px 10px;margin:6px 0 10px}" +
    ".tm-hh{font-weight:800;font-size:13px;color:#152535;cursor:pointer}" +
    ".tm-hr{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;font-size:12.5px;padding:6px 0;border-top:1px solid #e6e8ec}" +
    ".tm-hist .tm-hr:first-of-type{border-top:0}" +
    ".tm-hb{font-weight:800;border-radius:6px;padding:2px 6px;font-size:11.5px}.tm-hb.ok{background:#e3f4ea;color:#0b6b3a}.tm-hb.no{background:#fbe9e7;color:#a8321f}" +
    ".tm-ht{font-weight:700;color:#152535}.tm-ho{color:#4a5560}" +
    ".tm-flag{background:#fff4e0;color:#8a5a00;font-weight:800;border-radius:8px;padding:6px 10px;margin-bottom:8px;font-size:13px}" +
    ".tm-call{display:block;text-align:center;text-decoration:none;margin:12px 0 4px;padding:16px;border-radius:12px;background:#0b6b3a;color:#fff;font-weight:800;font-size:19px}.tm-call.off{background:#e9edf2;color:#6b7570;font-size:15px}" +
    ".tm-timer{text-align:center;font-weight:800;color:var(--text-muted);min-height:18px}.tm-lbl{font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:.4px;color:var(--text-muted);margin:12px 0 6px}" +
    ".tm-prod{display:flex;flex-wrap:wrap;gap:6px}.tm-prod button{padding:8px 12px;border-radius:999px;border:1px solid var(--border);background:#fff;font-weight:700;font-size:13px}.tm-prod button.on{background:var(--accent);color:#fff;border-color:var(--accent)}" +
    ".tm-script,.tm-rules{border:2px solid var(--accent);border-radius:12px;padding:0 12px;margin-top:12px;background:#fff}.tm-script summary,.tm-rules summary{padding:11px 0;font-weight:800;cursor:pointer}.tm-rules{border-color:var(--border)}.tm-rules li{margin:6px 0;font-size:14px}" +
    ".tm-s{border-top:1px solid var(--border);padding:9px 0}.tm-s b{font-size:13px}.tm-s p{margin:4px 0;font-size:15.5px;line-height:1.45}.tm-s i{display:block;font-size:12.5px;color:var(--text-muted)}.tm-obj summary{padding:9px 0;font-weight:800;font-size:14px;border-top:1px solid var(--border)}" +
    ".tm-out{display:grid;grid-template-columns:1fr 1fr;gap:6px}.tm-out button{padding:12px 6px;border-radius:10px;border:2px solid var(--c);background:#fff;color:var(--c);font-weight:800;font-size:14px}.tm-out button.big{grid-column:1/-1;background:var(--c);color:#fff;font-size:16px}" +
    ".tm-sub2{margin-top:10px;background:#f7f8f9;border-radius:12px;padding:10px}.tm-sub2 input,.tm-sub2 select,.tm-sub2 textarea,.tm-card>input,#tmPaste{width:100%;box-sizing:border-box;padding:11px;margin-bottom:6px;border:1px solid var(--border);border-radius:10px;font-size:16px;font-family:inherit}" +
    ".tm-row2{display:flex;gap:6px}.tm-quick{display:flex;gap:6px;margin-bottom:6px}.tm-quick button{flex:1;padding:9px 2px;border-radius:9px;border:1px solid var(--border);background:#fff;font-weight:700;font-size:12.5px}" +
    ".tm-go{display:block;width:100%;padding:13px;border:none;border-radius:10px;background:var(--brand);color:#fff;font-weight:800;font-size:15px;margin-top:4px}.tm-go.green{background:#0b6b3a}" +
    ".tm-skip{display:block;width:100%;margin-top:10px;padding:10px;border:none;background:none;color:var(--text-muted);font-weight:700}.tm-help{font-size:13px;color:var(--text-muted);margin:0 0 8px}" +
    ".tm-file{display:block;text-align:center;margin-top:8px;padding:12px;border-radius:10px;border:2px dashed var(--border);font-weight:800;color:var(--brand)}" +
    ".tm-sum{font-size:13px;font-weight:700;color:var(--text-muted);margin:0 2px 8px}.tm-row{display:flex;justify-content:space-between;gap:10px;align-items:center;background:#fff;border:1px solid var(--border);border-radius:12px;padding:10px 12px;margin-bottom:6px}" +
    ".tm-row span{display:block;font-size:12.5px;color:var(--text-muted)}.tm-row em{font-style:normal;font-size:12px;font-weight:800;text-align:right;flex:none}.tm-clear{width:100%;margin-top:8px;padding:12px;border-radius:10px;border:1px solid var(--border);background:#fff;font-weight:700}" +
    ".tm-rate{display:flex;align-items:center;gap:5px;margin-bottom:6px}.tm-rate span{width:70px;font-weight:700;font-size:13px}.tm-rate button{flex:1;padding:8px 0;border-radius:8px;border:1px solid var(--border);background:#fff;font-weight:800}.tm-rate button.on{background:var(--brand);color:#fff}" +
    ".tm-row2 input{flex:1;min-width:0}.tm-card .tm-row2 input{padding:10px;border:1px solid var(--border);border-radius:10px;font-size:15px;margin-bottom:6px}" +
    ".tm-campb{display:flex;justify-content:space-between;width:100%;padding:12px;margin-bottom:6px;border-radius:10px;border:1px solid var(--border);background:#fff;font-weight:700;font-size:14.5px;text-align:left}.tm-campb:disabled{opacity:.45}.tm-campb b{color:var(--brand)}" +
    ".tm-sub2 select{width:100%;padding:11px;margin-bottom:6px;border:1px solid var(--border);border-radius:10px;font-size:16px;background:#fff}" +
    ".tm-row2>*{flex:1 1 0!important;width:auto!important;min-width:0}" +
    ".tm-maps{display:flex;gap:6px;margin:8px 0 2px}.tm-maps a{flex:1;text-align:center;text-decoration:none;padding:9px 4px;border-radius:10px;border:1px solid var(--border);background:#f7f8f9;color:var(--text);font-weight:800;font-size:13.5px}" +
    ".tm-notes{background:#fffbea;border:1px solid #f1e2a8;border-radius:10px;padding:10px 12px;margin-top:10px;font-size:14.5px;line-height:1.45}.tm-notes p{margin:0 0 6px}.tm-notes b{font-weight:800}.tm-notes.empty{background:#f7f8f9;border-color:var(--border);color:var(--text-muted);font-size:13px}" +
    ".tm-bk{background:#eef7f1;border:2px solid #0b6b3a;border-radius:14px;padding:12px;margin-bottom:12px}.tm-bk b{display:block;font-size:16px;color:#0b6b3a}.tm-bk span{font-size:13.5px;color:var(--text-muted)}.tm-bk .tm-call{background:#6d28d9;margin-top:10px}" +
    ".tm-q{width:100%;box-sizing:border-box;padding:12px;margin-bottom:8px;border:1px solid var(--border);border-radius:10px;font-size:16px}" +
    ".tm-ov{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9998;display:flex;align-items:flex-end}.tm-sheet{background:#fff;width:100%;max-height:88vh;overflow:auto;border-radius:18px 18px 0 0;padding:16px 16px calc(16px + env(safe-area-inset-bottom,0px))}" +
    ".tm-rp{border:1px solid var(--border);border-radius:12px;padding:10px 12px;margin-bottom:8px}.tm-rp b{font-size:13px}.tm-rp p{margin:4px 0 8px;font-size:14.5px;line-height:1.4}.tm-rp a{display:inline-block;padding:8px 16px;border-radius:999px;background:var(--brand);color:#fff;font-weight:800;text-decoration:none;font-size:14px}" +
    ".tm-rpb{display:block;width:100%;margin-top:10px;padding:12px;border-radius:12px;border:2px solid var(--brand);background:#fff;color:var(--brand);font-weight:800;font-size:15px}" +
    ".tm-back{display:block;width:100%;margin-bottom:10px;padding:12px;border-radius:12px;border:2px dashed var(--brand);background:#fff;color:var(--brand);font-weight:800;font-size:15px;text-align:left}" +
    ".tm-toast{position:fixed;left:16px;right:16px;bottom:calc(20px + env(safe-area-inset-bottom,0px));background:#152535;color:#fff;padding:13px 14px;border-radius:12px;font-weight:700;z-index:9999;box-shadow:0 6px 20px rgba(0,0,0,.25)}";
  document.head.appendChild(css);
})();
