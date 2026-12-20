import { redirect } from "next/navigation";
import { getTeamUser } from "@/lib/auth";
import { OFICINA_URL } from "@/lib/oficina";

export const dynamic = "force-dynamic";

export default async function CrmPage() {
  const user = await getTeamUser();
  if (!user) redirect("/");

  // Carga en orden garantizado: seed -> adaptador de datos -> app del prototipo.
  const bootstrap = `
(function(){
  function load(src){return new Promise(function(res,rej){var s=document.createElement('script');s.src=src;s.onload=res;s.onerror=rej;document.body.appendChild(s);});}
  (async function(){
    try{
      await load('/crm/seed.js');
      await load('/crm/crm-db-adapter.js');
      await load('/crm/app.js');
    }catch(e){ console.error('No se pudo cargar el CRM', e); }
  })();
})();
`;

  return (
    <>
      {/* Fuentes y estilos del prototipo, sin cambios */}
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Cedarville+Cursive&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
      />
      <link rel="stylesheet" href="/crm/app.css" />

      {/* Estructura original del body del prototipo */}
      <div className="app">
        <aside className="side" id="side"></aside>
        <main className="main">
          <div className="wrap" id="main"></div>
        </main>
      </div>
      <div id="drawer"></div>
      <div id="toast" className="toast" hidden></div>

      {/* Botón de salir (añadido; no estaba en el prototipo) */}
      {/* Toda la IA corre en la Oficina (artefacto de claude.ai): el CRM solo enlaza */}
      <a href={OFICINA_URL} target="_blank" rel="noopener noreferrer" className="mp-agentes">
        Ir a la Oficina
      </a>
      <a href="/cuenta/seguridad" className="mp-seguridad">
        Seguridad
      </a>
      <form action="/api/auth/logout" method="post" className="mp-logout">
        <button type="submit" title="Cerrar sesión" aria-label="Cerrar sesión">
          Salir
        </button>
      </form>
      <style>{`.mp-logout{position:fixed;left:30px;bottom:28px;z-index:50}
.mp-logout button{font:inherit;cursor:pointer;background:rgba(246,245,236,.14);color:var(--side-fg,#F6F5EC);border:1px solid rgba(246,245,236,.22);border-radius:999px;padding:6px 14px;font-size:12px;font-weight:600}
.mp-logout button:hover{background:rgba(246,245,236,.24)}
.mp-agentes,.mp-seguridad{position:fixed;right:18px;bottom:18px;z-index:50;font:600 12.5px inherit;font-family:inherit;background:var(--granate,#530F0E);color:#F6F5EC;border-radius:999px;padding:8px 14px;text-decoration:none;box-shadow:0 4px 14px rgba(48,21,14,.18)}
.mp-agentes:hover,.mp-seguridad:hover{background:#3F0B0A}
.mp-seguridad{right:auto;left:50%;transform:translateX(-50%);background:rgba(48,21,14,.5)}
@media (max-width:900px){.mp-agentes{right:auto;left:14px;bottom:14px}.mp-logout{left:auto;right:14px;bottom:14px}.mp-logout button{background:var(--granate,#530F0E)}.mp-seguridad{display:none}}`}</style>

      <script dangerouslySetInnerHTML={{ __html: bootstrap }} />
    </>
  );
}
