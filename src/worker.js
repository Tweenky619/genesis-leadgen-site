// Serves the app's static files, plus a tiny anonymous usage counter for the shared copies.
// POST /api/ping  {app, device, event}  -> one row in D1 (no homeowner or lead details)
const ALLOWED = ["https://socal-contractor-exchange.pages.dev", "https://genesis-leadgen.goldenbeemalajjewelry.workers.dev", "https://hc.goldenbeemalaj.com", "https://goldback.goldenbeemalaj.com", "https://leadgen.goldenbeemalaj.com"];
const EVENTS = ["open", "lead_saved"];

function cors(origin) {
  const ok = ALLOWED.includes(origin) || /\.socal-contractor-exchange\.pages\.dev$/.test(new URL(origin || "https://x").hostname);
  return {
    "Access-Control-Allow-Origin": ok ? origin : ALLOWED[0],
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Goldback app: one-time import of customers from the old app. Private: needs the GB_INQ_KEY secret in x-gb-key.
    if (url.pathname === "/api/gb-oldcustomers") {
      const nh = { "Content-Type": "application/json", "Cache-Control": "no-store" };
      if (request.method !== "GET") return new Response("Method not allowed", { status: 405 });
      if (!env.GB_INQ_KEY || !env.LEADS_DB) return new Response(JSON.stringify({ error: "not_configured" }), { status: 503, headers: nh });
      const given = request.headers.get("x-gb-key") || "";
      let diff = given.length ^ env.GB_INQ_KEY.length;
      for (let i = 0; i < given.length && i < env.GB_INQ_KEY.length; i++) diff |= given.charCodeAt(i) ^ env.GB_INQ_KEY.charCodeAt(i);
      if (diff !== 0) return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: nh });
      const row = await env.LEADS_DB.prepare("SELECT v FROM gb_private WHERE k = 'old_customers'").first().catch(() => null);
      return new Response(row ? row.v : "[]", { headers: nh });
    }
    // Goldback app: pull website-form inquiries (read-only). Needs the GB_INQ_KEY secret in the x-gb-key header.
    if (url.pathname === "/api/gb-inquiries") {
      const nh = { "Content-Type": "application/json", "Cache-Control": "no-store" };
      if (request.method !== "GET") return new Response("Method not allowed", { status: 405 });
      if (!env.GB_INQ_KEY || !env.LEADS_DB) return new Response(JSON.stringify({ error: "not_configured" }), { status: 503, headers: nh });
      const given = request.headers.get("x-gb-key") || "";
      let diff = given.length ^ env.GB_INQ_KEY.length;
      for (let i = 0; i < given.length && i < env.GB_INQ_KEY.length; i++) diff |= given.charCodeAt(i) ^ env.GB_INQ_KEY.charCodeAt(i);
      if (diff !== 0) return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: nh });
      const since = parseInt(url.searchParams.get("since") || "0", 10) || 0;
      const r = await env.LEADS_DB.prepare("SELECT id, name, contact, interest, best_time, source_page, created_at FROM leads WHERE id > ?1 AND COALESCE(source_page,'') NOT LIKE 'canvassing%' ORDER BY id LIMIT 100").bind(since).all();
      const osince = parseInt(url.searchParams.get("osince") || "0", 10) || 0;
      let orders = [];
      try { orders = (await env.LEADS_DB.prepare("SELECT id, customer_name, customer_email, series, denomination, quantity, amount_cents, shipping_address, created_at FROM orders WHERE id > ?1 ORDER BY id LIMIT 100").bind(osince).all()).results || []; } catch (e) {}
      return new Response(JSON.stringify({ leads: r.results || [], orders }), { headers: nh });
    }
    // Goldback app -> website: the app sends what the website may show (rate, listed merchants, events). Needs GB_INQ_KEY.
    // The website reads it back from /api/gb-public (plus the newest YouTube videos, cached for an hour).
    // Sales tax rate for a California address, from CDTFA's official Tax Rate API (cached 30 days)
    if (url.pathname === "/api/gb-taxrate") {
      const J = (o, st) => new Response(JSON.stringify(o), { status: st || 200, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
      const address = (url.searchParams.get("address") || "").trim().slice(0, 120);
      const city = (url.searchParams.get("city") || "").trim().slice(0, 60);
      const zip = (url.searchParams.get("zip") || "").replace(/[^0-9]/g, "").slice(0, 5);
      const lat = parseFloat(url.searchParams.get("lat") || ""), lng = parseFloat(url.searchParams.get("lng") || "");
      const byGps = Number.isFinite(lat) && Number.isFinite(lng) && lat > 32 && lat < 42.1 && lng > -124.5 && lng < -114;
      if (!byGps && (!address || zip.length !== 5)) return J({ error: "need_address_and_zip" }, 400);
      const key = byGps ? "tax:gps:" + lat.toFixed(3) + "," + lng.toFixed(3) : "tax:" + (address + "|" + city + "|" + zip).toLowerCase();
      try {
        if (env.LEADS_DB) {
          await env.LEADS_DB.prepare("CREATE TABLE IF NOT EXISTS gb_public (k TEXT PRIMARY KEY, v TEXT NOT NULL, updated INTEGER NOT NULL)").run();
          const c = await env.LEADS_DB.prepare("SELECT v, updated FROM gb_public WHERE k = ?1").bind(key).first();
          if (c && Date.now() - c.updated < 30 * 864e5) return J(JSON.parse(c.v));
        }
        const r = await fetch(byGps
          ? "https://services.maps.cdtfa.ca.gov/api/taxrate/GetRateByLngLat?longitude=" + lng + "&latitude=" + lat
          : "https://services.maps.cdtfa.ca.gov/api/taxrate/GetRateByAddress?address=" + encodeURIComponent(address) + "&city=" + encodeURIComponent(city) + "&zip=" + zip);
        if (!r.ok) return J({ error: "lookup_failed" }, 502);
        const d = await r.json();
        const info = (d && d.taxRateInfo) || [];
        if (!info.length || !(info[0].rate > 0)) return J({ error: "not_found" }, 404);
        const out = { rate: Math.round(info[0].rate * 100000) / 1000, place: [info[0].city || info[0].jurisdiction, info[0].county].filter(Boolean).join(", ").replace(/\b(\w)(\w*)/g, (m, a, b) => a + b.toLowerCase()), multiple: info.length > 1, address: (d.geocodeInfo && d.geocodeInfo.formattedAddress) || "" };
        if (env.LEADS_DB) await env.LEADS_DB.prepare("INSERT INTO gb_public (k, v, updated) VALUES (?1, ?2, ?3) ON CONFLICT(k) DO UPDATE SET v = excluded.v, updated = excluded.updated").bind(key, JSON.stringify(out), Date.now()).run();
        return J(out);
      } catch (e) { return J({ error: "lookup_failed" }, 502); }
    }
    if (url.pathname === "/api/gb-publish" || url.pathname === "/api/gb-public") {
      const ch = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
      const J = (o, st, extra) => new Response(JSON.stringify(o), { status: st || 200, headers: Object.assign({ "Content-Type": "application/json" }, extra || {}) });
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: ch });
      if (!env.LEADS_DB) return J({ error: "not_configured" }, 503, ch);
      await env.LEADS_DB.prepare("CREATE TABLE IF NOT EXISTS gb_public (k TEXT PRIMARY KEY, v TEXT NOT NULL, updated INTEGER NOT NULL)").run();
      if (url.pathname === "/api/gb-publish") {
        if (request.method !== "POST") return J({ error: "method" }, 405);
        const given = request.headers.get("x-gb-key") || "";
        if (!env.GB_INQ_KEY) return J({ error: "not_configured" }, 503);
        let diff = given.length ^ env.GB_INQ_KEY.length;
        for (let i = 0; i < given.length && i < env.GB_INQ_KEY.length; i++) diff |= given.charCodeAt(i) ^ env.GB_INQ_KEY.charCodeAt(i);
        if (diff !== 0) return J({ error: "unauthorized" }, 401);
        let b = {};
        try { b = await request.json(); } catch (e) { return J({ error: "json" }, 400); }
        const str = (x, n) => String(x == null ? "" : x).slice(0, n);
        const out = {
          rate: b.rate && Number(b.rate.price) > 0 ? { price: Math.round(Number(b.rate.price) * 100) / 100, date: str(b.rate.date, 10) } : null,
          merchants: (Array.isArray(b.merchants) ? b.merchants : []).slice(0, 100).map((m) => ({ name: str(m.name, 80), kind: str(m.kind, 60), area: str(m.area, 60), address: str(m.address, 140), option: str(m.option, 40) })).filter((m) => m.name),
          events: (Array.isArray(b.events) ? b.events : []).slice(0, 30).map((e) => ({ id: str(e.id, 40), title: str(e.title, 100), date: str(e.date, 10), time: str(e.time, 30), place: str(e.place, 120), desc: str(e.desc, 300) })).filter((e) => e.title && /^\d{4}-\d\d-\d\d$/.test(e.date)),
          videos: !!b.videos, youtube: str(b.youtube, 60), review: /^https:\/\//.test(b.review || "") ? str(b.review, 200) : "",
          stock: (Array.isArray(b.stock) ? b.stock : []).slice(0, 60).map((x) => {
            const counts = {};
            Object.keys(x && x.counts || {}).slice(0, 12).forEach((d) => { counts[str(d, 4)] = Math.max(0, Math.min(999, parseInt(x.counts[d], 10) || 0)); });
            return { name: str(x && x.name, 60), min: Math.max(0, Math.min(99, parseInt(x && x.min, 10) || 0)), counts };
          }).filter((x) => x.name),
        };
        await env.LEADS_DB.prepare("INSERT INTO gb_public (k, v, updated) VALUES ('site', ?1, ?2) ON CONFLICT(k) DO UPDATE SET v = excluded.v, updated = excluded.updated").bind(JSON.stringify(out), Date.now()).run();
        return J({ ok: true });
      }
      if (request.method !== "GET") return J({ error: "method" }, 405, ch);
      const row = await env.LEADS_DB.prepare("SELECT v, updated FROM gb_public WHERE k = 'site'").first();
      const site = row ? JSON.parse(row.v) : { rate: null, merchants: [], events: [], videos: true, youtube: "@goldenbeemalajjewelry", review: "" };
      const handle = (url.searchParams.get("yt") || site.youtube || "@goldenbeemalajjewelry").trim();
      let videos = [];
      if (site.videos !== false || url.searchParams.get("yt")) {
        const vk = "yt:" + handle.toLowerCase();
        const vr = await env.LEADS_DB.prepare("SELECT v, updated FROM gb_public WHERE k = ?1").bind(vk).first();
        if (vr && Date.now() - vr.updated < 3600000) videos = JSON.parse(vr.v);
        else {
          try {
            let cid = /^UC[\w-]{22}$/.test(handle) ? handle : "";
            if (!cid) {
              const pg = await fetch("https://www.youtube.com/" + (handle.startsWith("@") ? handle : "@" + handle), { headers: { "User-Agent": "Mozilla/5.0", "Accept-Language": "en-US" } });
              const t = await pg.text();
              const m = t.match(/"externalId":"(UC[\w-]{22})"/) || t.match(/channel_id=(UC[\w-]{22})/) || t.match(/"channelId":"(UC[\w-]{22})"/);
              cid = m ? m[1] : "";
            }
            if (cid) {
              const feed = await (await fetch("https://www.youtube.com/feeds/videos.xml?channel_id=" + cid)).text();
              const ents = feed.split("<entry>").slice(1, 9);
              const dec = (x) => x.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
              videos = ents.map((e) => {
                const id = (e.match(/<yt:videoId>([\w-]{11})<\/yt:videoId>/) || [])[1];
                return id ? { id, title: dec((e.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || ""), published: (e.match(/<published>([^<]+)<\/published>/) || [])[1] || "", link: "https://youtu.be/" + id, thumb: "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg" } : null;
              }).filter(Boolean);
            }
          } catch (e) {}
          if (videos.length || !vr) await env.LEADS_DB.prepare("INSERT INTO gb_public (k, v, updated) VALUES (?1, ?2, ?3) ON CONFLICT(k) DO UPDATE SET v = excluded.v, updated = excluded.updated").bind(vk, JSON.stringify(videos), Date.now()).run();
          else videos = JSON.parse(vr.v);
        }
      }
      const today = new Date(Date.now() - 8 * 3600000).toISOString().slice(0, 10);
      // keep off-message videos out (Playbook: no collapse talk, never "currency", old Shopify store is closed)
      const SKIP_VID = /collapse|currency|shopify|call to action/i;
      videos = videos.filter((v) => !SKIP_VID.test(v.title || ""));
      // Goldback Inc.'s official daily rate (used as the app's price floor), cached 30 min
      let daily = null, lockUntil = 0;
      try {
        // Holds for the day on Goldback's schedule: 9 AM Pacific to 9 AM Pacific
        const pp = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
        const off = Date.now() - Date.UTC(+pp.year, +pp.month - 1, +pp.day, +pp.hour, +pp.minute, new Date().getUTCSeconds());
        let pStart = Date.UTC(+pp.year, +pp.month - 1, +pp.day, 9, 0) + off;
        if (+pp.hour * 60 + +pp.minute < 540) pStart -= 864e5;
        lockUntil = pStart + 864e5;
        const dkey = "daily:" + new Date(pStart - off).toISOString().slice(0, 10);
        const dr = await env.LEADS_DB.prepare("SELECT v, updated FROM gb_public WHERE k = ?1").bind(dkey).first();
        if (dr) daily = JSON.parse(dr.v);
        else {
          const rr = await fetch("https://www.goldback.com/gb-proxy.php", { headers: { "User-Agent": "Mozilla/5.0 (goldenbee-malaj)" } });
          const dj = rr.ok ? await rr.json() : null;
          const usd = Number(dj && dj.quotes && dj.quotes.USDUSD), dts = Number(dj && dj.timestamp) || 0;
          const freshD = dts ? dts * 1000 >= pStart - 120000 : Date.now() >= pStart + 15 * 60000;
          if (usd > 0 && !freshD) daily = Math.round(usd * 100) / 100;
          else if (usd > 0) { daily = Math.round(usd * 100) / 100; await env.LEADS_DB.prepare("INSERT OR IGNORE INTO gb_public (k, v, updated) VALUES (?1, ?2, ?3)").bind(dkey, JSON.stringify(daily), Date.now()).run(); }
        }
      } catch (e) {}
      return J({ rate: site.rate, daily, lockUntil, merchants: site.merchants || [], events: (site.events || []).filter((e) => e.date >= today), videos: site.videos === false ? [] : videos, youtube: handle, review: site.review || "", updated: row ? row.updated : 0 }, 200, Object.assign({ "Cache-Control": "public, max-age=120" }, ch));
    }
    // Sunrun mode bill scanner: reads SDG&E bill photos with Claude. Nothing is stored; only a daily count.
    // Needs the ANTHROPIC_API_KEY secret. Same-site only, capped per day so a leaked URL can't run up the bill.
    // Claude reply helper: writes Art's next text to a homeowner (Art copies and sends it himself)
    if (url.pathname === "/api/ai-reply") {
      const J = (o, st) => new Response(JSON.stringify(o), { status: st || 200, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
      if (request.method !== "POST") return J({ error: "method" }, 405);
      const origin = request.headers.get("Origin") || "";
      if (!/^https:\/\/(hc\.goldenbeemalaj\.com|leadgen\.goldenbeemalaj\.com|genesis-leadgen\.goldenbeemalajjewelry\.workers\.dev)$/.test(origin)) return J({ error: "origin" }, 403);
      if (!env.ANTHROPIC_API_KEY) return J({ error: "not_configured" }, 503);
      let b = {};
      try { b = await request.json(); } catch (e) { return J({ error: "json" }, 400); }
      const S = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f]+/g, " ").slice(0, n);
      const their = S(b.message, 1200), goal = S(b.goal, 40);
      if (!their && !goal && b.mode !== "qr_note" && b.mode !== "rep_note") return J({ error: "empty" }, 400);
      const day = new Date().toISOString().slice(0, 10), CAP = 300;
      try {
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS ai_reply_count (day TEXT PRIMARY KEY, n INTEGER NOT NULL)").run();
        const row = await env.DB.prepare("SELECT n FROM ai_reply_count WHERE day = ?1").bind(day).first();
        if (row && row.n >= CAP) return J({ error: "limit" }, 429);
        await env.DB.prepare("INSERT INTO ai_reply_count (day, n) VALUES (?1, 1) ON CONFLICT(day) DO UPDATE SET n = n + 1").bind(day).run();
      } catch (e) {}
      if (b.mode === "rep_note") {
        const RSYS = [
          "Write the lead notes Art adds for SoCal Contractor Exchange's office and the sales rep who will run the appointment. Art is the canvasser who met the homeowner at the door. His notes are what he saw plus what the homeowner told him.",
          ...(b.human3 ? [
            "If photos are attached, look closely for early signs of wear and damage, not just obvious failure: shingles starting to curl, cup or lift, granule loss, cracking, fading, rust, hairline cracks, peeling, soft or bare wood. Work what you see into a sentence in plain words.",
            "Never call damage minor, cosmetic or fine, and never say the photos look good, intact or show nothing. The lowest you go is: it will keep getting worse if it isn't treated. For example: \"shingles are starting to curl, that'll keep spreading if it's not taken care of\". If it is worse, say so plainly (\"pretty bad, needs attention soon\").",
            "No labels like \"Photos (...):\". Never address the rep directly (no \"Rep, ...\") and do not say who to talk to.",
            "Describe only what is visible; never invent causes, costs or hidden damage."
          ] : [
          "If photos are attached, add one or two lines on the damage they clearly show (for example: cracked stucco near the garage, peeling paint and bare wood on the fascia, curling shingles) and how concerning it looks: Minor (cosmetic), Moderate (worth fixing soon), or Concerning (wide cracks, rot, exposed or bare wood, missing pieces, water stains). Start that line with the level, like \"Photos (Concerning): ...\". Describe only what is clearly visible; never guess at hidden damage, causes or costs.",
          ]),
          ...(b.winv2 ? ["Windows are different: the company installs high-performance double-pane Anlin windows, so for window photos do NOT look for broken glass. Instead note what makes them good candidates for an upgrade, only if clearly visible: single-pane glass, old aluminum or metal frames, oxidized, faded or chalky frames, fogging or condensation between panes (failed seals), worn or missing weatherstripping and gaps, bent or missing screens, old sliders, large sun-facing glass that heats the home. "] : []),
          ...(b.winv2 && !b.human4 ? [" Write that line as \"Windows (good fit for an Anlin upgrade): ...\" instead of a damage level."] : []),
          ...(b.winv2 && b.hp ? ["IMPORTANT: Do not write the word Anlin anywhere in the note. Always write the full phrase High Performance Windows (never just High Performance), e.g. \"9 window units, old single pane aluminum, perfect for High Performance Windows\". Say it once."] : []),
          ...(b.winv2 && b.human4 && !b.hp ? ["For windows, never use a label or a colon like \"Windows (good fit for Anlin):\". Just say it in the sentence, e.g. \"9 window units, old single pane aluminum, perfect for Anlin\". Say Anlin once."] : []),
          ...(b.winv2 ? ["Mention one homeowner benefit when it fits (cooler home, lower energy bills, less outside noise)."] : []),
          ...(b.human ? [
            "VOICE: Write like a real canvasser jotting notes on his phone right after leaving the door. Casual shorthand, like texting a coworker. Short fragments are fine. Use everyday words and the homeowner's own words when given. Abbreviations like HO, appt, w/, bc, approx are fine.",
            "Do NOT sound like a report or AI: no labels like \"Motivation:\", \"Decision makers:\", \"Photos (Concerning):\" or \"Windows (good fit for an Anlin upgrade):\". No words like \"notably\", \"additionally\", \"expressed interest\", \"indicated\", \"ensure\", \"significant\". No perfect grammar needed.",
            "Work the photo observations in naturally, e.g. \"cracks by the garage are pretty wide, def worth fixing soon\", \"windows are old single pane aluminum, good fit for Anlin, said the house gets hot\". Still keep the seriousness clear in plain words (minor / should fix soon / bad).",
            "Example of the tone: \"Spoke to Maria. Stucco cracking on the front by the garage, been getting worse past year. Want it fixed before selling in a couple years. Husband is a vet. Small dog, side gate.\"",
            "Format: 2 to 5 short lines, plain text, no emojis.",
            ...(b.human2 ? [
              "STRICT: Never write the phrase \"good fit for an Anlin upgrade\" or any label ending in a colon. Say it plainly in the sentence, e.g. \"old single pane aluminum, perfect for Anlin\".",
              "Never mention what is missing or not given (no \"no pets or gate info\", \"no special pricing flags\", \"photos don't show cracks\"). Only write what is there.",
              "Never refer to Art, \"Art's note\", \"the sheet\", \"street view\", \"photos show\" or the source of a fact. Art is the one writing, so just state it.",
              "Say each fact once. Do not repeat the same detail (like single pane) twice.",
              "Never mention the address or house number at all, even if two numbers differ; the rep already has it.",
              "CONTENT: Build the note around Art's notes and additional notes: the size of the job and the reasons it needs to be replaced or fixed, in his words. For windows, give the number of window units (\"15 window units\") and then the reasons from his notes (e.g. single pane, house gets hot, drafty, noisy street, hard to open). Use photo details only to back up or add a reason his notes don't already cover, in a few words. Do not describe the frames, colors or doors unless it is a reason to replace.",
              "OPENING: Start with who Art spoke to and why, using the first homeowner name, e.g. \"Spoke to Julie about her windows, they're old and the house gets hot.\" or \"Spoke to Mike, wants the cracked driveway redone before the holidays.\" Do not mention the spouse or co-owner at all (the rep already has them), unless the spouse said something that matters for the project.",
              "Only talk about the person Art spoke to. Do not mention any other person (spouse, kids, family, neighbors, tenants) unless Art's notes or additional notes mention them.",
              "Do NOT write that the homeowners or decision makers will be home or present, and do not repeat the appointment date or time; the rep already has it."
            ] : [])
          ] : ["Format: 2 to 5 short lines, plain text, no emojis, no headers. Third person (\"Homeowner noticed...\", \"Wife wants...\")."]),
          "Cover, when the context has it: the project and the damage or concern; why they want it done (motivation); who the decision makers are and that both will be there; anything the rep should know (special pricing eligibility such as military, veteran, first responder or educator; pets; gate; best way in; timing).",
          "Use only facts from the context. Never invent damage, measurements, prices, budgets or timelines. Skip anything not given.",
          "Respond by calling the write_text tool once: text = the notes, alt = an even shorter 1 to 2 line version."
        ].join("\n");
        const rctx = [
          "Homeowner: " + (S(b.first, 40) || "unknown"), b.spouse ? "Spouse/co-owner: " + S(b.spouse, 40) : "",
          "Projects: " + (S(b.project, 200) || "unknown"), b.details ? "Project details: " + S(b.details, 800) : "",
          b.notes ? "Art's notes (what he saw and what the homeowner told him): " + S(b.notes, 800) : "", b.extra ? "Art's additional notes: " + S(b.extra, 800) : "", b.appt ? "Appointment: " + S(b.appt, 80) : "", b.status ? "Lead status: " + S(b.status, 40) : ""
        ].filter(Boolean).join("\n");
        let rr;
        try {
          rr = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
            body: JSON.stringify({ model: env.REPLY_MODEL || "claude-haiku-5-5", max_tokens: 400, system: RSYS,
              tools: [{ name: "write_text", description: "Return the notes.", input_schema: { type: "object", properties: { text: { type: "string" }, alt: { type: "string" } }, required: ["text"] } }],
              tool_choice: { type: "tool", name: "write_text" }, messages: [{ role: "user", content: (function(){
                const imgs = Array.isArray(b.images) ? b.images.slice(0, 4).map(x => String(x || "").replace(/^data:image\/\w+;base64,/, "")).filter(x => x.length > 100 && x.length < 900000) : [];
                if (!imgs.length) return rctx;
                return imgs.map(d => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: d } })).concat([{ type: "text", text: rctx + "\nPhotos attached: " + imgs.length }]);
              })() }] }) });
        } catch (e) { return J({ error: "upstream" }, 502); }
        if (!rr.ok) return J({ error: "upstream", status: rr.status }, 502);
        const ro = await rr.json().catch(() => null);
        const rt = ro && Array.isArray(ro.content) ? ro.content.find(x => x.type === "tool_use" && x.input) : null;
        if (!rt || !rt.input.text) return J({ error: "unreadable" }, 422);
        return J({ text: String(rt.input.text).slice(0, 1200), alt: String(rt.input.alt || "").slice(0, 800) });
      }
      if (b.mode === "qr_note") {
        const proj = S(b.project, 200), det = S(b.details, 600), notes = S(b.notes, 600), disc = S(b.discount, 80) || "Holiday discount", spouse = S(b.spouse, 40);
        const QSYS = [
          "Write what a homeowner types into box 6 of a home-improvement booking form: \"Tell us a little about your project!\". Write in the homeowner's own first-person voice, plain and natural, like a real person filling a form on their phone.",
          "Use only facts from the context: the project, what they said about it, who in the household cares about it, military or veteran status if mentioned. Never invent damage, sizes, prices or timelines.",
          "Always end with one sentence saying Art told them scanning the QR code would lock in the " + disc + ".",
          "text = 2 to 3 sentences. alt = a shorter 1 to 2 sentence version. No emojis, no names of the company, no phone numbers.",
          "Respond by calling the write_text tool once."
        ].join("\n");
        const who = S(b.writer, 20) === "spouse" ? "The person filling out the form is the spouse" + (spouse ? " (" + spouse + ")" : "") + " of the homeowner on the lead. If the details say the wife or husband raised the concern, that is the person writing, so write it as their own concern (\"I've noticed...\", \"I want...\")." : "The person filling out the form is the homeowner on the lead.";
        const qctx = [who, "Project: " + (proj || "home project"), det ? "What they said about it: " + det : "", notes ? "Art's notes: " + notes : "", spouse ? "Spouse: " + spouse : ""].filter(Boolean).join("\n");
        let qr;
        try {
          qr = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
            body: JSON.stringify({ model: env.REPLY_MODEL || "claude-haiku-5-5", max_tokens: 400, system: QSYS,
              tools: [{ name: "write_text", description: "Return the form text.", input_schema: { type: "object", properties: { text: { type: "string" }, alt: { type: "string" } }, required: ["text"] } }],
              tool_choice: { type: "tool", name: "write_text" }, messages: [{ role: "user", content: qctx }] }) });
        } catch (e) { return J({ error: "upstream" }, 502); }
        if (!qr.ok) return J({ error: "upstream", status: qr.status }, 502);
        const qo = await qr.json().catch(() => null);
        const qt = qo && Array.isArray(qo.content) ? qo.content.find(x => x.type === "tool_use" && x.input) : null;
        if (!qt || !qt.input.text) return J({ error: "unreadable" }, 422);
        return J({ text: String(qt.input.text).slice(0, 1200), alt: String(qt.input.alt || "").slice(0, 800) });
      }
      const SYSTEM = [
        "You write the next text message that Art sends to a homeowner. Art is a door-to-door canvasser with SoCal Contractor Exchange in San Diego County. He sets free in-home inspections and estimates for exterior projects (roof, paint/stucco, fascia/trim, windows, and other home projects).",
        "How the appointment works: a specialist meets with ALL owners of the home in person, inspects, and gives a written price. There is never an inspection, photo report or quote without that sit-down. A dispatcher from the office calls to confirm from (619) 393-5297.",
        "Style: sound like Art texting from his own phone. Friendly, casual, local, confident. 1 or 2 short sentences, under 300 characters. No emojis, no hashtags, no corporate words. Use the homeowner's first name when it fits. Ask only one question.",
        "Close: when it fits, end with an assumptive choice of two specific times, like \"Does Tuesday at 10 or 2 work better?\". Appointments are Monday to Saturday only, never Sunday, between 10 AM and 7 PM. Use real upcoming days based on today's date.",
        "Objections: 1) agree and empathize, 2) ask a short question or give one benefit (features tell, benefits sell), 3) tie down, 4) close with two times. If a spouse or co-owner is mentioned, make the time work for both of them.",
        "If they picked a time: confirm it warmly, say a dispatcher from the office will call to confirm from (619) 393-5297, and ask that every owner of the home be there.",
        "If they clearly say no, stop, or not interested a second time: write a short, polite, no-pressure close (for example, check back in a few months) with no question.",
        "Never: quote prices, financing, warranties, discounts or product details unless the context below gives them; invent facts; promise a no-meeting inspection or photo report; argue; mention that you are AI.",
        "Always respond by calling the write_text tool once: text = the best message, alt = a second, different way to say it."
      ].concat(b.warm ? [
        "Voice: write like a real person texting someone he met at their door, not a script. Plain, warm, a little casual, with contractions. Vary how each text starts; never reuse the same opener.",
        "Only say \"SoCal Contractor Exchange\" if there are no earlier texts in the history; otherwise just \"Art\" or no intro at all.",
        "Mention one specific, human detail when you have it (their project, the spouse by name, the holidays, the weather, something from the history) instead of generic lines.",
        "Avoid salesy phrases: \"free inspection\", \"I can still get you on the schedule\", \"just wanted to check in\", \"work around your schedules\", \"touching base\", \"following up\".",
        "For the time question, sound natural: \"Would Saturday morning or Monday afternoon be easier?\" is better than a formal offer. Exact times are fine but not required."
      ] : []).concat(b.short ? ["Length: at most 2 short sentences and under 200 characters total. Skip filler like \"just wanted to check in\". Get to the two-time question fast."] : []).join("\n");
      const ctx = [
        "Today: " + S(b.today, 60),
        "Homeowner first name: " + (S(b.first, 40) || "unknown"),
        b.spouse ? "Spouse/co-owner: " + S(b.spouse, 40) : "",
        "Project: " + (S(b.project, 160) || "home project"),
        "Lead status: " + (S(b.status, 40) || "unknown"),
        b.appt ? "Original appointment: " + S(b.appt, 80) : "",
        b.discount ? "Discount Art may mention: " + S(b.discount, 120) : "",
        b.history ? "Recent texts (oldest first):\n" + S(b.history, 2000) : "",
        goal ? "What Art wants: " + goal : "",
        their ? "The homeowner just texted: \"" + their + "\"" : "The homeowner hasn't replied. Write a follow-up text."
      ].filter(Boolean).join("\n");
      let r;
      try {
        r = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
          body: JSON.stringify({
            model: env.REPLY_MODEL || "claude-haiku-5-5", max_tokens: 400, system: SYSTEM,
            tools: [{ name: "write_text", description: "Return the text message for Art to send.", input_schema: { type: "object", properties: { text: { type: "string" }, alt: { type: "string" } }, required: ["text"] } }],
            tool_choice: { type: "tool", name: "write_text" },
            messages: [{ role: "user", content: ctx }]
          })
        });
      } catch (e) { return J({ error: "upstream" }, 502); }
      if (!r.ok) {
        let detail = ""; try { const ej = await r.json(); detail = (ej && ej.error && (ej.error.message || ej.error.type)) || ""; } catch (e) {}
        return J({ error: "upstream", status: r.status, detail: String(detail).slice(0, 240) }, 502);
      }
      const out = await r.json().catch(() => null);
      const tu = out && Array.isArray(out.content) ? out.content.find(x => x.type === "tool_use" && x.input) : null;
      if (!tu || !tu.input.text) return J({ error: "unreadable" }, 422);
      return J({ text: String(tu.input.text).slice(0, 600), alt: String(tu.input.alt || "").slice(0, 600) });
    }
    if (url.pathname === "/api/bill-scan") {
      const J = (o, st) => new Response(JSON.stringify(o), { status: st || 200, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
      if (request.method !== "POST") return J({ error: "method" }, 405);
      const origin = request.headers.get("Origin") || "";
      if (!/^https:\/\/(hc\.goldenbeemalaj\.com|genesis-leadgen\.goldenbeemalajjewelry\.workers\.dev)$/.test(origin)) return J({ error: "origin" }, 403);
      if (!env.ANTHROPIC_API_KEY) return J({ error: "not_configured" }, 503);
      let body = {};
      try { body = await request.json(); } catch (e) { return J({ error: "json" }, 400); }
      const imgs = Array.isArray(body.images) ? body.images.slice(0, 3).filter(x => typeof x === "string" && x.length < 3000000 && /^[A-Za-z0-9+/=]+$/.test(x)) : [];
      const pdf = typeof body.pdf === "string" && body.pdf.length < 21000000 && /^[A-Za-z0-9+/=]+$/.test(body.pdf) ? body.pdf : "";
      if (!imgs.length && !pdf) return J({ error: "no_image" }, 400);
      const day = new Date().toISOString().slice(0, 10), CAP = 80;
      try {
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS scan_count (day TEXT PRIMARY KEY, n INTEGER NOT NULL)").run();
        const row = await env.DB.prepare("SELECT n FROM scan_count WHERE day = ?1").bind(day).first();
        if (row && row.n >= CAP) return J({ error: "limit" }, 429);
        await env.DB.prepare("INSERT INTO scan_count (day, n) VALUES (?1, 1) ON CONFLICT(day) DO UPDATE SET n = n + 1").bind(day).run();
      } catch (e) {}
      const PROMPT = 'You read photos or PDFs of San Diego Gas & Electric (SDG&E) residential bills. Return ONLY a JSON object with these keys, using null when a value is not visible: '
        + 'kwh_this_month (number, the big "kWh used" figure), highest_month_kwh (number, tallest bar in Electric Usage History, estimated from the axis), highest_month (3-letter month), '
        + 'yoy_change_pct (number, from "Change in daily avg kWh from last year": positive if the arrow points up, negative if down), '
        + 'electric_charges_usd (number: Electric Delivery plus CCA or Electric Generation from Summary of Current Charges; exclude gas, past balances, payments and credits), '
        + 'care (boolean: the bill says the customer receives the CARE or FERA discount), medical_baseline (boolean: the bill shows a Medical Baseline allowance or Medical Baseline rate; false if not shown), ev_rate (boolean: the electric rate plan is an EV plan such as EV-TOU, EV-TOU-2, EV-TOU-5; false otherwise), likely_ac (boolean: summer months (Jun-Sep) in Electric Usage History are clearly higher than spring and winter months, about 40% or more; false if flat or no history), provider (one of "SDG&E only", "San Diego Community Power", "Clean Energy Alliance", or null), '
        + 'has_solar (boolean: true if usage bars go below zero or the bill shows a Net Metering / NEM summary), nem_true_up (date string or null), nem_ytd_balance_usd (number or null), '
        + 'on_peak_share ("Low", "Medium", "High" or null: share of the orange On-Peak segment in the bars; High if about a third or more), max_demand_kw (number, Max annual demand). '
        + 'Never include account numbers, names or addresses. Respond by calling the bill_fields tool exactly once; if you cannot call it, reply with only the JSON object.';
      const content = pdf
        ? [{ type: "document", source: { type: "base64", media_type: "application/pdf", data: pdf } }]
        : imgs.map(d => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: d } }));
      content.push({ type: "text", text: PROMPT });
      let r;
      try {
        r = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
          body: JSON.stringify({
            model: env.SCAN_MODEL || "claude-sonnet-5-5", max_tokens: 1500,
            tools: [{ name: "bill_fields", description: "Record the values read from the SDG&E bill. Use null for anything not visible.", input_schema: {
              type: "object",
              properties: {
                kwh_this_month: { type: ["number", "null"] }, highest_month_kwh: { type: ["number", "null"] }, highest_month: { type: ["string", "null"] },
                yoy_change_pct: { type: ["number", "null"] }, electric_charges_usd: { type: ["number", "null"] }, care: { type: ["boolean", "null"] },
                medical_baseline: { type: ["boolean", "null"] }, ev_rate: { type: ["boolean", "null"] }, likely_ac: { type: ["boolean", "null"] },
                provider: { type: ["string", "null"] }, has_solar: { type: ["boolean", "null"] }, nem_true_up: { type: ["string", "null"] },
                nem_ytd_balance_usd: { type: ["number", "null"] }, on_peak_share: { type: ["string", "null"] }, max_demand_kw: { type: ["number", "null"] }
              }
            } }],
            tool_choice: { type: "auto" },
            messages: [{ role: "user", content }]
          })
        });
      } catch (e) { return J({ error: "upstream" }, 502); }
      if (!r.ok) {
        let detail = ""; try { const ej = await r.json(); detail = (ej && ej.error && (ej.error.message || ej.error.type)) || ""; } catch (e) {}
        return J({ error: "upstream", status: r.status, detail: String(detail).slice(0, 240) }, 502);
      }
      const out = await r.json().catch(() => null);
      const blocks = out && Array.isArray(out.content) ? out.content : [];
      const tu = blocks.find(b => b.type === "tool_use" && b.input);
      let data = tu ? tu.input : null;
      if (!data) {
        const text = blocks.filter(b => b.type === "text").map(b => b.text).join("");
        const m = text.match(/\{[\s\S]*\}/);
        try { data = m ? JSON.parse(m[0]) : null; } catch (e) { data = null; }
        if (!data) return J({ error: "unreadable", detail: (text || (out && out.stop_reason) || "").slice(0, 160) }, 422);
      }
      const keep = ["ev_rate","likely_ac","medical_baseline","kwh_this_month","highest_month_kwh","highest_month","yoy_change_pct","electric_charges_usd","care","provider","has_solar","nem_true_up","nem_ytd_balance_usd","on_peak_share","max_demand_kw"];
      const clean = {}; keep.forEach(k => { if (k in data) clean[k] = data[k]; });
      return J(clean);
    }
    // Money Team invites: the app only opens with an invite Art made; Art can turn any invite off.
    // The Money Making Team copy was discontinued and deleted (Dec 2026)
    if (url.pathname === "/mmt" || url.pathname.startsWith("/mmt/") || url.pathname.startsWith("/api/mmt/") || url.pathname === "/mmt-invites.html" || url.pathname === "/manifest-mmt.webmanifest") {
      return new Response('<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Discontinued</title></head><body style="font-family:-apple-system,system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:90vh;margin:0;padding:24px;text-align:center;color:#14212B"><div><h1 style="font-size:22px">This app has been discontinued</h1><p style="color:#5b6670">It is no longer available.</p></div></body></html>', { status: 410, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
    }
    if (false && (url.pathname === "/api/mmt/check" || url.pathname === "/api/mmt/admin")) {
      const h = cors(request.headers.get("Origin") || ""); h["Content-Type"] = "application/json"; h["Cache-Control"] = "no-store";
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
      if (request.method !== "POST") return new Response("{}", { status: 405, headers: h });
      const J = (o, st) => new Response(JSON.stringify(o), { status: st || 200, headers: h });
      let body = {}; try { body = await request.json(); } catch (e) {}
      await env.DB.prepare("CREATE TABLE IF NOT EXISTS mmt_invites (code TEXT PRIMARY KEY, name TEXT NOT NULL, created TEXT NOT NULL, revoked INTEGER NOT NULL DEFAULT 0, device TEXT, claimed TEXT)").run();
      if (url.pathname === "/api/mmt/check") {
        const code = String(body.code || "").trim().slice(0, 40), device = String(body.device || "").slice(0, 40);
        if (!code || !device) return J({ ok: false, reason: "invalid" });
        const row = await env.DB.prepare("SELECT name, revoked, device FROM mmt_invites WHERE code = ?1").bind(code).first();
        if (!row) return J({ ok: false, reason: "invalid" });
        if (row.revoked) return J({ ok: false, reason: "off" });
        if (row.device && row.device !== device) return J({ ok: false, reason: "taken" });
        if (!row.device) await env.DB.prepare("UPDATE mmt_invites SET device = ?1, claimed = ?2 WHERE code = ?3 AND device IS NULL").bind(device, new Date().toISOString(), code).run();
        return J({ ok: true, name: row.name });
      }
      // admin: owner key checked against its SHA-256 stored in D1 (mmt_admin)
      await env.DB.prepare("CREATE TABLE IF NOT EXISTS mmt_admin (id INTEGER PRIMARY KEY CHECK (id = 1), key_hash TEXT NOT NULL)").run();
      const adm = await env.DB.prepare("SELECT key_hash FROM mmt_admin WHERE id = 1").first();
      const dig = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(body.key || ""))))).map(b => b.toString(16).padStart(2, "0")).join("");
      if (!adm || !body.key || dig.length !== adm.key_hash.length) return J({ ok: false, reason: "unauthorized" }, 401);
      let diff = 0; for (let i = 0; i < dig.length; i++) diff |= dig.charCodeAt(i) ^ adm.key_hash.charCodeAt(i);
      if (diff !== 0) return J({ ok: false, reason: "unauthorized" }, 401);
      const act = String(body.action || ""), code = String(body.code || "").slice(0, 40);
      if (act === "create") {
        const name = String(body.name || "").replace(/[<>]/g, "").trim().slice(0, 60);
        if (!name) return J({ ok: false, reason: "name" }, 400);
        const a = "abcdefghjkmnpqrstuvwxyz23456789", r = crypto.getRandomValues(new Uint8Array(10));
        const nc = Array.from(r).map(x => a[x % a.length]).join("");
        await env.DB.prepare("INSERT INTO mmt_invites (code, name, created) VALUES (?1, ?2, ?3)").bind(nc, name, new Date().toISOString()).run();
        return J({ ok: true, code: nc });
      }
      if (act === "off") await env.DB.prepare("UPDATE mmt_invites SET revoked = 1 WHERE code = ?1").bind(code).run();
      if (act === "on") await env.DB.prepare("UPDATE mmt_invites SET revoked = 0 WHERE code = ?1").bind(code).run();
      if (act === "reset") await env.DB.prepare("UPDATE mmt_invites SET device = NULL, claimed = NULL WHERE code = ?1").bind(code).run();
      if (act === "delete") await env.DB.prepare("DELETE FROM mmt_invites WHERE code = ?1").bind(code).run();
      const list = (await env.DB.prepare("SELECT code, name, created, revoked, claimed FROM mmt_invites ORDER BY created DESC").all()).results || [];
      return J({ ok: true, list });
    }
    if (url.pathname === "/api/ping") {
      const h = cors(request.headers.get("Origin") || "");
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
      if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers: h });
      let body = {};
      try { body = await request.json(); } catch (e) {}
      const app = String(body.app || "").slice(0, 32);
      const device = String(body.device || "").slice(0, 40);
      const event = String(body.event || "");
      if (!EVENTS.includes(event) || !device) return new Response("Bad request", { status: 400, headers: h });
      await env.DB.prepare("INSERT INTO events (app, device, event) VALUES (?1, ?2, ?3)").bind(app, device, event).run();
      return new Response(null, { status: 204, headers: h });
    }
    // Device sync (phone <-> iPad). Same origin only. Data arrives already encrypted on the device;
    // the server only sees an opaque space id (hash of the sync code) and ciphertext.
    if (url.pathname === "/sync/push" || url.pathname === "/sync/pull") {
      const J = (o, st) => new Response(JSON.stringify(o), { status: st || 200, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
      const space = url.pathname === "/sync/pull" ? url.searchParams.get("space") : null;
      if (url.pathname === "/sync/pull") {
        if (request.method !== "GET" || !/^[0-9a-f]{64}$/.test(space || "")) return J({ error: "bad" }, 400);
        const since = Math.max(0, parseInt(url.searchParams.get("since") || "0", 10) || 0);
        const now = Date.now();
        const r = await env.DB.prepare("SELECT k, v, mt, dev, updated FROM sync_items WHERE space = ?1 AND updated > ?2 ORDER BY updated LIMIT 30").bind(space, since).all();
        const items = r.results || [];
        const next = items.length ? items[items.length - 1].updated : since;
        return J({ now, next, more: items.length === 30, items });
      }
      if (request.method !== "POST") return J({ error: "method" }, 405);
      let body = {};
      try { body = await request.json(); } catch (e) { return J({ error: "json" }, 400); }
      if (!/^[0-9a-f]{64}$/.test(body.space || "") || !Array.isArray(body.items) || body.items.length > 40) return J({ error: "bad" }, 400);
      const dev = String(body.dev || "").slice(0, 40);
      const stmts = [];
      let t = Date.now();
      for (const it of body.items) {
        const k = String(it.k || ""), v = String(it.v || ""), mt = Number(it.mt) || 0;
        if (!k || k.length > 120 || !v || v.length > 1900000) return J({ error: "item" }, 413);
        stmts.push(env.DB.prepare("INSERT INTO sync_items (space, k, v, mt, dev, updated) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT(space, k) DO UPDATE SET v = excluded.v, mt = excluded.mt, dev = excluded.dev, updated = excluded.updated WHERE excluded.mt >= sync_items.mt")
          .bind(body.space, k, v, mt, dev, t++));
      }
      if (stmts.length) await env.DB.batch(stmts);
      return J({ ok: true, n: stmts.length });
    }
    // Rep copy lives at /rep — same files, served from the root
    // Villa Pacifica owners link is discontinued along with Canvassing Arena
    if (url.pathname === "/owners/art" || url.pathname.startsWith("/owners/art/")) {
      return new Response('<!DOCTYPE html><meta name="viewport" content="width=device-width,initial-scale=1"><title>No longer available</title><body style="font-family:-apple-system,system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;text-align:center;margin:0;color:#152535"><div><h2>This app is no longer available</h2></div></body>', { status: 410, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
    }
    if (false) {
      const rest = url.pathname.slice(11) || "/";
      const target = new URL("/owners" + (rest === "/" ? "/" : rest), url);
      return env.ASSETS.fetch(new Request(target.toString(), request));
    }
    // goldenbeemalaj.com/hc and /goldback send people to the apps' own addresses (the rest of goldenbeemalaj.com is the website)
    if (url.hostname === "goldenbeemalaj.com" || url.hostname === "www.goldenbeemalaj.com") {
      const gm = url.pathname.match(/^\/(hc|goldback)(\/|$)/);
      if (gm) return Response.redirect("https://" + gm[1] + ".goldenbeemalaj.com/" + url.search, 301);
      return fetch(request);
    }
    // hc.goldenbeemalaj.com = Home Connector, goldback.goldenbeemalaj.com = Goldback app
    const hostKind = /^hc\./.test(url.hostname) ? "app" : /^goldback\./.test(url.hostname) ? "goldback" : /^leadgen\./.test(url.hostname) ? "custom" : "";
    // Goldback community app (Members, Merchants, Exchanges, Inventory, Community) has its own page
    if ((hostKind === "goldback" && (url.pathname === "/" || url.pathname === "/index.html")) || /^\/goldback\/?$/.test(url.pathname)) {
      const res = await env.ASSETS.fetch(new Request(new URL("/gb-app", url).toString(), request));
      const h = new Headers(res.headers); h.set("Cache-Control", "no-cache");
      return new Response(res.body, { status: res.status, headers: h });
    }
    let repM = url.pathname.match(/^\/(rep|ruben|app|custom|goldback|mmt)(\/.*)?$/);
    if (hostKind && (url.pathname === "/" || url.pathname === "/index.html")) repM = [url.pathname, hostKind, "/"];
    if (repM) {
      const rest = repM[2] || "/";
      const target = new URL(rest === "/" ? "/" : rest, url);
      target.search = url.search;
      const res = await env.ASSETS.fetch(new Request(target.toString(), request));
      // home-screen apps: give /app and /custom their own name, icon and start page so "Add to Home Screen" doesn't open the SoCal app
      const kind = repM[1];
      if ((kind === "app" || kind === "custom" || kind === "goldback" || kind === "mmt") && (res.headers.get("content-type") || "").includes("text/html")) {
        let html = await res.text();
        const mine = kind === "app";
        if (kind === "custom") html = html.replace(/<title>[^<]*<\/title>/, "<title>LeadGen \u2014 Powered by Goldenbee MALAJ</title>");
        if (kind === "mmt") html = html.replace(/<title>[^<]*<\/title>/, "<title>The Money \ud83d\udcb0 Making Team</title>");
        html = html.replace('<link rel="manifest" href="/manifest.webmanifest">', '<link rel="manifest" href="/manifest-' + kind + (hostKind && kind !== "mmt" ? "-host" : "") + '.webmanifest">')
          .replace('<meta name="apple-mobile-web-app-title" content="SoCal Leads">', '<meta name="apple-mobile-web-app-title" content="' + (kind === "goldback" ? "Goldbacks" : mine ? "Home Connector" : (kind === "mmt" ? "Money Team" : "LeadGen")) + '">')
          .replace(/<link rel="apple-touch-icon" href="[^"]*">/, '<link rel="apple-touch-icon" href="' + (kind === "goldback" ? "/goldenbee-gb-icon.png" : mine ? "/goldenbee-hc-icon-burg2.png" : kind === "mmt" ? "/socal-icon-180.png" : "/goldenbee-leadgen-icon-180.png") + '">');
        if (kind === "mmt") html = html.replace("<head>", '<head>\n<meta name="robots" content="noindex, nofollow">');
        const h = new Headers(res.headers); h.set("Cache-Control", "no-cache"); h.delete("content-length");
        if (kind === "mmt") h.set("X-Robots-Tag", "noindex, nofollow");
        return new Response(html, { status: res.status, headers: h });
      }
      return res;
    }
    return env.ASSETS.fetch(request);
  },
};
