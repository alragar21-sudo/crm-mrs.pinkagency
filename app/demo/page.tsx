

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
      // Demo: mueve las fechas de ejemplo para que terminen esta semana (en semanas enteras).
      var S0=window.MP_SEED||{}, last=0;
      (S0.contactos||[]).forEach(function(c){ var t=Date.parse(c.creado||''); if(t>last) last=t; });
      var shift=last?Math.max(0,Math.floor((Date.now()-last)/(7*864e5)))*7:0, D=shift*864e5;
      var re=/^([0-9]{4}-[0-9]{2}-[0-9]{2})(T[0-9:.]+(Z|[+-][0-9]{2}:[0-9]{2})?)?$/;
      (function walk(o){ for(var k in o){ var v=o[k];
        if(typeof v==='string'){ var m=re.exec(v); if(m&&shift){ var d=new Date(Date.parse(m[2]?v:v+'T12:00:00Z')+D); o[k]=m[2]?d.toISOString():d.toISOString().slice(0,10); } }
        else if(v&&typeof v==='object') walk(v); } })(S0);
      // Dentro de la plataforma: ?sub=<subcuenta> abre el CRM de ese cliente; ?cliente=1 le quita el cambio de cuenta.
      var q=new URLSearchParams(location.search), sub=q.get('sub');
      if(sub==='s-nuc'){ S0.subcuentas=S0.subcuentas||[]; if(!S0.subcuentas.some(function(x){return x.id==='s-nuc';})) S0.subcuentas.push({id:'s-nuc',nombre:'NUC components',sector:'Vivienda industrializada',email:'',creada:new Date().toISOString(),ejemplo:true,etapas:['Nuevo lead','Tiene parcela','Llamada hecha','Estudio de viabilidad','Propuesta','Reserva','Perdido']}); }
      try{ if(sub) localStorage.setItem('mp-crm-nav',JSON.stringify({view:'sub',subId:sub,tab:'inicio',atab:'subcuentas'})); else if(q.get('vista')==='agencia') localStorage.setItem('mp-crm-nav',JSON.stringify({view:'agencia',subId:null,tab:'inicio',atab:'subcuentas'})); }catch(e){}
      if(q.get('cliente')) document.body.classList.add('mp-cliente');
      window.MP_DEMO=true; window.MP_LS_KEY='mp-crm-demo-'+shift+(sub?'-'+sub:'');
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

      <style>{`.mp-cliente .switch-btn{pointer-events:none}.mp-cliente .switch-btn>svg:last-child{display:none}`}</style>
      <script dangerouslySetInnerHTML={{ __html: bootstrap }} />
    </>
  );
}
