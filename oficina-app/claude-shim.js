/* La Oficina dentro del software de Mrs. Pink.
   El código de la Oficina se escribió para un artefacto de claude.ai y pide sus servicios
   con window.claude.use(nombre). Aquí cada servicio lo da el propio servidor del CRM:
   - db        → /api/oficina/db (Neon, colecciones of_*)
   - sample    → /api/oficina/ia (API de Claude por lib/ia.ts, con límites de gasto)
   - mcp       → /api/oficina/mcp (herramientas del CRM, Gmail y conexiones MCP de cada cliente)
   - downloads → descarga normal del navegador
   - assets y dictation no están (la Oficina ya funciona sin ellos). */
(function () {
  "use strict";
  var POLL = 20000;
  function err(code, message) { var e = new Error(message || code); e.code = code; return e; }
  async function api(url, opts) {
    var r;
    try { r = await fetch(url, Object.assign({ credentials: "same-origin", headers: { "Content-Type": "application/json", Accept: "application/json" } }, opts || {})); }
    catch (e) { throw err("network", "Sin conexión"); }
    if (r.status === 401) { location.href = "/login?next=/oficina"; throw err("unauthorized"); }
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) throw err(j.code || (r.status === 429 ? "limit_reached" : "upstream_error"), j.error || ("Error " + r.status));
    return j;
  }

  /* ---------- db ---------- */
  var listeners = {}; // col -> [{cb, err, id}]
  async function refresh(col) {
    var L = listeners[col]; if (!L || !L.length) return;
    try {
      var j = await api("/api/oficina/db?col=" + encodeURIComponent(col));
      var docs = (j.docs || []).map(function (d) { return { id: d.id, exists: true, data: function () { return d.data; } }; });
      L.slice().forEach(function (l) {
        if (l.id) { var d = docs.find(function (x) { return x.id === l.id; }); l.cb(d || { id: l.id, exists: false, data: function () { return undefined; } }); }
        else l.cb({ docs: docs, empty: !docs.length, size: docs.length });
      });
    } catch (e) { L.slice().forEach(function (l) { if (l.err) l.err(e); }); }
  }
  function listen(col, l) {
    (listeners[col] = listeners[col] || []).push(l);
    refresh(col);
    var t = setInterval(function () { if (!document.hidden) refresh(col); }, POLL);
    return function () { clearInterval(t); listeners[col] = (listeners[col] || []).filter(function (x) { return x !== l; }); };
  }
  function split(path) { var p = String(path).split("/"); return { col: p[0], id: p.slice(1).join("/") }; }
  var db = {
    collection: function (col) {
      return {
        onSnapshot: function (cb, e) { return listen(col, { cb: cb, err: e }); },
        get: async function () { var j = await api("/api/oficina/db?col=" + encodeURIComponent(col)); var docs = (j.docs || []).map(function (d) { return { id: d.id, exists: true, data: function () { return d.data; } }; }); return { docs: docs, empty: !docs.length, size: docs.length }; },
        doc: function (id) { return db.doc(col + "/" + id); },
      };
    },
    doc: function (path) {
      var p = split(path);
      return {
        id: p.id,
        set: async function (data) { await api("/api/oficina/db", { method: "POST", body: JSON.stringify({ col: p.col, id: p.id, data: data }) }); refresh(p.col); },
        delete: async function (o) { await api("/api/oficina/db?col=" + encodeURIComponent(p.col) + "&id=" + encodeURIComponent(p.id) + (o && o.purge ? "&purge=1" : ""), { method: "DELETE" }); refresh(p.col); },
        get: async function () { var j = await api("/api/oficina/db?col=" + encodeURIComponent(p.col) + "&id=" + encodeURIComponent(p.id)); return { id: p.id, exists: !!j.doc, data: function () { return j.doc || undefined; } }; },
        onSnapshot: function (cb, e) { return listen(p.col, { cb: cb, err: e, id: p.id }); },
      };
    },
  };

  /* ---------- sample (Claude) ---------- */
  async function ask(prompt, opts, json) {
    var o = opts || {};
    var j = await api("/api/oficina/ia", { method: "POST", body: JSON.stringify({ prompt: String(prompt), tier: o.modelTier || "default", json: !!json, cli: o.cli || undefined, drive: o.drive || undefined, max: o.maxTokens || undefined, imgs: o.imgs || undefined }) });
    return j.text || "";
  }
  function parseJSON(t) {
    var s = String(t || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
    var a = s.search(/[\[{]/); if (a < 0) throw err("bad_output", "Respuesta sin JSON");
    var open = s[a], close = open === "{" ? "}" : "]", b = s.lastIndexOf(close);
    return JSON.parse(s.slice(a, b + 1));
  }
  var sample = async function (prompt, opts) { return { text: await ask(prompt, opts, false) }; };
  sample.json = async function (prompt, opts) { return parseJSON(await ask(prompt, opts, true)); };
  sample.limits = async function () { return { webSearch: true, images: false }; };

  /* ---------- mcp ---------- */
  var mcp = {
    callTool: async function (server, tool, input) {
      var j = await api("/api/oficina/mcp", { method: "POST", body: JSON.stringify({ server: server, tool: tool, input: input || {} }) });
      return { payload: j.payload, content: [{ type: "text", text: JSON.stringify(j.payload) }] };
    },
    describeTool: async function () { return { inputSchema: { type: "object", properties: {} } }; },
    listTools: async function () { return []; },
  };

  /* ---------- downloads ---------- */
  var downloads = {
    save: async function (o) {
      var blob = o.data instanceof Blob ? o.data : new Blob([o.data]);
      var url = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = url; a.download = o.filename || "archivo"; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      return { status: "saved" };
    },
  };

  var SVC = { db: db, sample: sample, mcp: mcp, downloads: downloads };
  window.claude = { use: function (name) { return Promise.resolve(SVC[name] || null); } };
  // Algunas partes de la Oficina (leads, presupuestos, cerebros) llaman a «sample» directamente.
  window.sample = sample;
})();
