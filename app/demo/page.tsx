

// Demo pública: mismo CRM con datos de ejemplo guardados solo en el navegador.
// No carga el adaptador de base de datos ni pide login, así que nunca toca datos reales.
export default function DemoPage() {

  // Carga en orden garantizado: seed -> adaptador de datos -> app del prototipo.
  const bootstrap = `
(function(){
  function load(src){return new Promise(function(res,rej){var s=document.createElement('script');s.src=src;s.onload=res;s.onerror=rej;document.body.appendChild(s);});}
  (async function(){
    try{
      await load('/crm/seed.js');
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

      <script dangerouslySetInnerHTML={{ __html: bootstrap }} />
    </>
  );
}
