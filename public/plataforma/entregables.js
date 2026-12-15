/* Entregables de cada cliente. Lo usan la plataforma (/plataforma) y las páginas de revisión (/r/<id>). */
window.MP_REV = {
  nuc: {
    cli: "NUC components", short: "NUC",
    items: [
      { id: "nuc-video", g: "Para revisar", t: "Vídeo promocional · 40 s", k: "Vídeo", f: "dic", tabs: [{ n: "Versión 2", v: "video" }, { n: "Versión 1", v: "video1" }] },
      { id: "nuc-enero", g: "Para revisar", t: "Contenido de enero", k: "Redes", f: "dic", tabs: [{ n: "Instagram y Facebook", v: "rrss" }, { n: "LinkedIn", v: "linkedin" }] },
      { id: "nuc-estrategia", g: "Estrategia", t: "NUC · Estrategia de marketing 360 (2026-2027)", k: "Documento", f: "29 sep", url: "https://claude.ai/artifact/S9i17eWv5r6LChELJJyEWL" },
      { id: "nuc-manual", g: "Marca", t: "Manual de identidad corporativa", k: "Documento", f: "20 oct", url: "https://claude.ai/artifact/TxJRqCGfgYsCrUUo5jMMXC" },
      { id: "nuc-brandbook", g: "Marca", t: "NUC Brandbook", k: "Página", f: "14 nov", url: "https://claude.ai/artifact/Rudh4zP29KNKMfbdQPZoQc" },
      { id: "nuc-logo", g: "Marca", t: "Logo NUC components", k: "Página", f: "6 nov", url: "https://claude.ai/artifact/2M9YK1KezSZazhT8q4NFaa" },
      { id: "nuc-ds", g: "Marca", t: "Sistema de diseño NUC", k: "Design system", f: "6 oct", url: "https://claude.ai/artifact/CV7rPt14Hr2yLJ8K8tcr8t" },
      { id: "nuc-landing-vsl", g: "Web", t: "Landing VSL con vídeo de 1:53", k: "Landing", f: "9 dic", url: "https://claude.ai/artifact/1CHomEGNcovxYq3Lk1aSam", v: "web" },
      { id: "nuc-noche-v2", g: "Web", t: "Landing Noche V2", k: "Landing", f: "1 dic", url: "https://claude.ai/artifact/ReyuVSbbwvZ99xKa3ikJ3n", v: "web" },
      { id: "nuc-noche", g: "Web", t: "Landing Noche", k: "Landing", f: "23 nov", url: "https://claude.ai/artifact/1sXFqZxKA5jCUVmqePgNGS", v: "web" },
      { id: "nuc-editorial", g: "Web", t: "Landing editorial (manual V3/V4)", k: "Landing", f: "23 nov", url: "https://claude.ai/artifact/S5SckUwLMSnSKq6GQHQ7Uo", v: "web" },
      { id: "nuc-sensorial", g: "Web", t: "Landing opción B · Sensorial", k: "Landing", f: "23 nov", url: "https://claude.ai/artifact/KLj95a2RnWA8LG9dh2yWHo", v: "web" },
      { id: "nuc-oscura", g: "Web", t: "Landing opción C · fondos oscuros", k: "Landing", f: "23 nov", url: "https://claude.ai/artifact/QjgfvdwTmco7D4hig1t4VE", v: "web" },
      { id: "nuc-landing-b", g: "Web", t: "NUC Landing B", k: "Landing", f: "21 oct", url: "https://claude.ai/artifact/6mNigRTwwWj6XD67U2oh8V", v: "web" },
      { id: "nuc-landing", g: "Web", t: "NUC Landing", k: "Landing", f: "20 oct", url: "https://claude.ai/artifact/W9BdzWR2wWDDyFB8oTVG51", v: "web" },
      { id: "nuc-reunion", g: "Reunión", t: "Grabación de la última reunión", k: "Vídeo", f: "dic", url: "https://fathom.video/calls/925163120" }
    ]
  }
};
window.MP_REV_FIND = function (id) {
  for (var c in window.MP_REV) { var L = window.MP_REV[c].items; for (var i = 0; i < L.length; i++) if (L[i].id === id) return { c: window.MP_REV[c], it: L[i] }; }
  return null;
};
window.MP_REV_COMS = function (id) { try { return JSON.parse(localStorage.getItem("mp-rev:" + id) || "[]"); } catch (e) { return []; } };
