import { AGENTES_MARKUP } from "@/lib/agentes-markup";

// Carga la interfaz del panel de agentes. En modo "live" lee y guarda en la base de datos.
export default function AgentesShell({ live }: { live: boolean }) {
  const bootstrap = `
(function(){
  window.MP_AG={live:${live ? "true" : "false"}};
  var s=document.createElement('script');s.src='/agentes/app.js';
  s.onerror=function(){console.error('No se pudo cargar el panel de agentes');};
  document.body.appendChild(s);
})();
`;
  return (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Cedarville+Cursive&family=Plus+Jakarta+Sans:wght@300;400;500;600;700&display=swap"
      />
      <link rel="stylesheet" href="/agentes/app.css" />
      <div dangerouslySetInnerHTML={{ __html: AGENTES_MARKUP }} />
      {live ? (
        <a href="/crm" className="mp-tocrm">
          Ir al CRM
        </a>
      ) : (
        <div className="mp-tocrm mp-demo">Demo con datos de ejemplo</div>
      )}
      <style>{`.mp-tocrm{position:fixed;right:18px;bottom:18px;z-index:40;font:600 12.5px 'Plus Jakarta Sans',system-ui,sans-serif;background:#530F0E;color:#F6F5EC;border-radius:999px;padding:8px 14px;text-decoration:none;box-shadow:0 4px 14px rgba(48,21,14,.18)}
.mp-tocrm:hover{background:#3F0B0A}.mp-demo{background:#EEABC5;color:#30150E}`}</style>
      <script dangerouslySetInnerHTML={{ __html: bootstrap }} />
    </>
  );
}
