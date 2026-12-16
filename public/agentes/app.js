/* Mrs. Pink · Panel de agentes. Interfaz del prototipo; en modo conectado (window.MP_AG.live) lee y guarda en /api/data. */

{
const LIVE=!!(window.MP_AG&&window.MP_AG.live);
const TODAY=LIVE?(()=>{const d=new Date();d.setHours(0,0,0,0);return d})():new Date(2026,11,11);
const days=(y,m,d)=>Math.round((new Date(y,m,d)-TODAY)/864e5);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const eur=n=>n.toLocaleString('es-ES',{maximumFractionDigits:0})+' €';
const fmt=n=>n.toLocaleString('es-ES',{maximumFractionDigits:n<10?1:0});
const $=id=>document.getElementById(id);
const toast=t=>{const e=$('toast');e.textContent=t;e.hidden=false;clearTimeout(toast.h);toast.h=setTimeout(()=>e.hidden=true,2200)};
let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
const SC={pendiente:'light-dark(#C9BFB0,#5A4339)',curso:'#E492B4',aprobar:'light-dark(#C98A1E,#E2B566)',hecha:'light-dark(#530F0E,#F6DCE6)'};
function spark(a,col){const mx=Math.max(...a),mn=Math.min(...a),n=a.length,W=120,H=40;const p=a.map((v,i)=>[i*W/(n-1),H-3-(v-mn)/((mx-mn)||1)*(H-8)]);
 return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><polygon points="0,${H} ${p.map(q=>q.join(',')).join(' ')} ${W},${H}" fill="${col||'var(--serie)'}" opacity=".1"/><polyline points="${p.map(q=>q.join(',')).join(' ')}" fill="none" stroke="${col||'var(--serie)'}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`}
function ring(pct,size,col,txt){const r=size/2-6,c=2*Math.PI*r,v=Math.max(0,Math.min(100,pct));
 return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${Math.round(v)} %"><circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="var(--surface2)" stroke-width="8"/><circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="${col||'#E492B4'}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${c*v/100} ${c}" opacity="${v>0?1:0}" transform="rotate(-90 ${size/2} ${size/2})"/><text x="50%" y="50%" text-anchor="middle" dominant-baseline="central">${txt??Math.round(v)+'%'}</text></svg>`}
function stack(parts,big){const tot=parts.reduce((a,p)=>a+p[1],0)||1;return `<div class="stk ${big?'big':''}" role="img" aria-label="${parts.map(p=>p[0]+': '+p[1]).join(', ')}">${parts.filter(p=>p[1]).map(p=>`<i style="width:${p[1]/tot*100}%;background:${p[2]}" title="${esc(p[0])}: ${p[1]}"></i>`).join('')}</div>`}
function legend(parts){return `<div class="lg">${parts.map(p=>`<span><i style="background:${p[2]}"></i>${esc(p[0])} · ${p[1]}</span>`).join('')}</div>`}
function timeline(H){const t0=new Date(2026,11,1),t1=new Date(2027,4,31),span=t1-t0,pos=d=>Math.max(0,Math.min(100,(new Date(...d)-t0)/span*100)),now=(TODAY-t0)/span*100;
 return `<div class="tl" role="img" aria-label="Línea de tiempo de hitos"><div class="ln"></div><div class="dn" style="width:${now}%"></div>${H.map((h,j)=>`<span class="pt" style="left:${pos(h[2])}%"></span><span class="lb ${j%2?'up2':'dn2'}" style="left:${pos(h[2])}%"><b>${esc(h[0])}</b>${esc(h[3]||'')}</span>`).join('')}<span class="now" style="left:${now}%"></span>${H.length>1?'':''}</div>`}
function series(n,base,amp,trend){return Array.from({length:n},(_,i)=>Math.max(1,Math.round(base*(1+trend*i/n)+(rnd()-.5)*amp)))}

/* ---------- Clientes ---------- */
const C=[
{id:'nuc',name:'NUC components',short:'NUC',bg:'#224E55',fg:'#F1EFE9',sector:'Vivienda industrializada · Alicante y Valencia',
 lema:['Tu casa, pieza a','pieza'],
 ficha:[['Qué hace','Diseña y fabrica viviendas por componentes'],['Prueba real','8 viviendas en el Camping Fonts de l\'Algar'],['Ticket orientativo','120.000 a 180.000 € sin parcela (a confirmar)'],['Oferta','Estudio de viabilidad gratuito de tu parcela'],['Fase actual','Diciembre: montaje técnico y prueba'],['Contacto','Por completar']],
 serv:['Estrategia 360','Identidad y brandbook','Landings y VSL','Redes sociales','Meta Ads','CRM y WhatsApp','Email'],
 brain:[
  ['Posicionamiento',[['La forma controlada de construir tu casa, no una casa prefabricada. Se compra certeza: precio cerrado, plazo previsible, calidad de fábrica.','Estrategia 360'],['Concepto de campaña: "Tu casa, pieza a pieza".','Estrategia 360']]],
  ['Mensajes, por orden',[['Sabes cuánto cuesta y cuándo entras a vivir · se construye en fábrica · es tu casa, no un catálogo · puede crecer · eficiencia de serie · 8 viviendas ya funcionando.','Estrategia 360']]],
  ['Objeciones',[['¿Es prefabricada, dura menos? ¿Me dan hipoteca? ¿Necesito licencia? ¿En qué suelo? ¿Y si la empresa desaparece?','Cada una con contenido, email y respuesta de WhatsApp']]],
  ['Públicos',[['A1 familia con parcela (aquí están las 5 ventas) · A2 buscando parcela · B segunda residencia y extranjeros · C pequeño inversor · D y E B2B.','La pregunta que más filtra: "¿tienes parcela?"']]],
  ['Marca y tono',[['Claro, técnico sin jerga, tranquilo. Frases cortas con datos, nunca promesas vagas.','Estrategia 360'],['Papel #F1EFE9, noche #192328, azul petróleo #224E55. Fotos reales; renders siempre etiquetados.','Brandbook']]],
  ['Reglas',[['WhatsApp firmado por una persona real, nunca más de un mensaje sin respuesta seguido. Leads calientes: llamada en menos de 1 hora.','Regla de cliente'],['Pendiente de NUC: precio por m², zona de montaje, quién atiende los leads, presupuesto total ("propuesta de 295 €" en la estrategia).','Preguntas abiertas']]]
 ],
 obj:[['Todo el circuito probado','15 dic 2026',[2026,11,15],'Formularios conectados a GHL, creatividades, prueba de 500 € y plantilla del estudio.',null],['Lanzamiento en Meta','7 ene 2027',[2027,0,7],'VSL, formularios de mayor intención y remarketing (30 / 55 / 15 %).',null],['150 leads y 35 cualificados','31 ene 2027',[2027,0,31],'Coste por lead cualificado por debajo de 100 €.',null],['20 estudios y 10 reuniones','28 feb 2027',[2027,1,28],'300 leads acumulados.',null],['5 viviendas entre reservas y contratos','31 may 2027',[2027,4,31],'650 leads, 35 reuniones, 18 propuestas.',null]],
 integ:[['GHL','GoHighLevel','CRM: pipeline, puntuación de leads, WhatsApp y emails','por','Cuenta de NUC por conectar'],['Meta','Meta Ads y formularios','Campañas, formularios instantáneos y API de conversiones','por','Arranca el 7 de enero'],['WA','WhatsApp Business API','Contacto en minutos y recordatorios de cita','por','A través de GHL'],['MC','Metricool','Programar publicaciones y leer métricas de Instagram, Facebook, YouTube y LinkedIn','por','Disponible en tu cuenta'],['GD','Google Drive','Brandbook, fotos de Fonts de l\'Algar y vídeos','por','Disponible en tu cuenta'],['GTM','Google Tag Manager y Analytics','Eventos de la VSL al 25, 50 y 75 % y conversiones de las landings','por','Pendiente de las landings']],
 rep:null},
{id:'sonrisa',name:'Clínica Sonrisa',short:'CS',bg:'#F6DCE6',fg:'#530F0E',sector:'Clínica dental · Valencia',ejemplo:true,lema:['Más primeras','visitas'],
 ficha:[['Qué hace','Implantes, ortodoncia invisible y revisiones'],['Objetivo del año','60 primeras visitas al mes'],['Contacto','Dra. Marta Llopis']],
 serv:['Meta Ads','Google Ads','Reputación','CRM'],
 brain:[['Reglas',[['Nunca prometer resultados médicos; hablar de "valoración gratuita".','Regla de cliente'],['Los lunes llegan el doble de leads: reforzar recepción.','Aprendido de los datos']]]],
 obj:[['60 primeras visitas al mes','31 dic 2026',[2026,11,31],'Ahora 47 al mes',78],['Coste por lead por debajo de 18 €','31 dic 2026',[2026,11,31],'Ahora 19,40 €',64],['Reseñas en Google a 4,8','31 mar 2027',[2027,2,31],'Ahora 4,6',50]],
 integ:[['GHL','GoHighLevel','CRM y recordatorios de cita','ok','Sincronizado hace 12 min'],['Meta','Meta Ads','Campaña de implantes','ok','Sincronizado hace 1 h'],['GA','Google Ads','Ortodoncia invisible, búsqueda','ok','Sincronizado hace 1 h'],['GB','Google Business','Reseñas y respuestas','err','Hay que volver a iniciar sesión']],
 rep:{camps:[['Implantes – leads','Meta Ads',.58],['Ortodoncia invisible – búsqueda','Google Ads',.42]],base:52,cpl:19}},
{id:'brasa',name:'Taller Brasa',short:'TB',bg:'#EEABC5',fg:'#30150E',sector:'Restaurante · Valencia',ejemplo:true,lema:['Reservas todas las','noches'],
 ficha:[['Qué hace','Cocina a la brasa y eventos de empresa'],['Objetivo del año','Llenar jueves y domingos'],['Contacto','Sergio Pons']],
 serv:['Redes sociales','Meta Ads','Email'],
 brain:[['Reglas',[['Cierran los lunes: no publicar ese día.','Dato operativo'],['Las fotos de brasa en directo funcionan 3 veces mejor que los platos emplatados.','Aprendido de métricas']]]],
 obj:[['80 % de ocupación los jueves','31 dic 2026',[2026,11,31],'Ahora 64 %',80],['20 eventos de empresa en el trimestre','31 dic 2026',[2026,11,31],'Llevan 12',60]],
 integ:[['MC','Metricool','Programación y métricas de Instagram','ok','Sincronizado hace 30 min'],['Meta','Meta Ads','Menú de otoño – reservas','ok','Sincronizado hace 2 h'],['CF','CoverManager','Reservas de mesa','no','Sin conectar']],
 rep:{camps:[['Menú de otoño – reservas','Meta Ads',1]],base:31,cpl:9}},
{id:'lumen',name:'Lumen Estudio',short:'LE',bg:'#30150E',fg:'#F6F5EC',sector:'Arquitectura e interiorismo · Alicante',ejemplo:true,lema:['Proyectos que','encajan'],
 ficha:[['Qué hace','Reformas integrales e interiorismo'],['Objetivo del año','12 proyectos firmados'],['Contacto','Silvia Mora']],
 serv:['Google Ads','Web','Contenidos'],
 brain:[['Reglas',[['Solo proyectos desde 40.000 €; filtrar en el formulario.','Regla de cliente']]]],
 obj:[['12 proyectos firmados en 2026','31 dic 2026',[2026,11,31],'Llevan 9',75],['Portfolio con 6 casos nuevos','31 ene 2027',[2027,0,31],'Hay 2',33]],
 integ:[['GA','Google Ads','Reforma integral – búsqueda','ok','Sincronizado hace 3 h'],['GD','Google Drive','Fotos de obra','ok','Carpeta compartida']],
 rep:{camps:[['Reforma integral – búsqueda','Google Ads',1]],base:14,cpl:38}}
];
const CBY=Object.fromEntries(C.map(c=>[c.id,c]));
C.forEach(c=>{if(!c.rep)return;const r=c.rep;r.leads=series(24,r.base,r.base*.5,.35);r.spend=r.leads.map(l=>Math.round(l*r.cpl*(.85+rnd()*.3)));r.clients=r.leads.map(l=>Math.round(l*(.1+rnd()*.06)))});

const HOOKS=`Cinco vídeos de 15 s para el banco de creatividades. Tono NUC: frases cortas, datos, nada de promesas vagas.

1 · "¿Cuánto cuesta de verdad construir tu casa en 2027?"
0–3 s  A cámara, delante de una casa de Fonts de l'Algar.
3–11 s  "En la obra tradicional lo descubres al final. En NUC el precio se cierra antes de fabricar."
11–15 s  "Dinos dónde está tu parcela y te hacemos el estudio de viabilidad gratis."

2 · "Esta casa se montó en X días"
0–3 s  Timelapse 9:16: llegan las piezas en camión.
3–12 s  Componentes encajando. Rótulo en el nodo: "X días en parcela" (dato a confirmar con NUC).
12–15 s  "Se fabrica en taller. En tu parcela, solo se conecta."

3 · "No es una casa prefabricada"
0–3 s  Texto en pantalla tachando "prefabricada".
3–12 s  "No eliges un modelo cerrado. Configuras tu casa a partir de un sistema de componentes, con control de calidad de fábrica."
12–15 s  "Ven a ver las 8 viviendas de Fonts de l'Algar."

4 · "Tengo parcela, ¿y ahora?"
0–3 s  Plano cenital de una parcela vacía.
3–12 s  "Te decimos qué se puede construir, cuánto costaría y en qué plazo. Sin compromiso."
12–15 s  "Pide tu estudio de viabilidad gratuito."

5 · "Tu casa puede crecer"
0–3 s  Animación de la retícula: entra una pieza nueva y se une en el nodo.
3–12 s  "¿Llega un hijo, un estudio, un taller? Añades un componente cuando lo necesitas."
12–15 s  "Tu casa, pieza a pieza."`;
const WA=`Plantillas de WhatsApp para GoHighLevel. Firmadas por una persona real; nunca más de un mensaje sin respuesta seguido.

Minuto 0 a 5 · lead nuevo
"Hola, {{contact.first_name}}, soy {{user.first_name}} de NUC. Hemos recibido tu solicitud para {{contact.city}}. ¿Te va bien una llamada de 15 minutos para preparar tu estudio de viabilidad? Elige la hora que mejor te venga: {{calendar.link}}"

24 h sin respuesta · solo una vez
Audio de 20 s de la persona comercial y, debajo:
"{{contact.first_name}}, te dejo un vídeo de 1 minuto con cómo construimos. Si te encaja, aquí tienes la agenda: {{calendar.link}}"

Tras la llamada
"Gracias por tu tiempo, {{contact.first_name}}. Para preparar tu estudio necesitamos: 1) la referencia catastral de la parcela y 2) unas fotos del terreno y del acceso. En cuanto lo tengamos, nos ponemos con él."

Estudio entregado
"Aquí tienes tu estudio de viabilidad. ¿Te gustaría ver una casa NUC terminada en Fonts de l'Algar o prefieres una videollamada para revisarlo juntos?"

24 h antes de la cita
"Te recuerdo que mañana a las {{appointment.start_time}} nos vemos. {{appointment.location}}. Si te surge algo, contéstame por aquí."`;
function objs(list){if(list.every(o=>o[4]==null))return timeline(list.map(o=>[o[1].replace(/ 20\d\d/,''),'',o[2],o[0]]))+objsList(list);
 return `<div class="rings">${list.map(o=>`<div class="rg">${ring(o[4],60,o[4]>=70?'var(--ok)':o[4]>=45?'#E492B4':'light-dark(#C98A1E,#E2B566)')}<div><b style="font-weight:600">${esc(o[0])}</b><small>${esc(o[3])} · ${esc(o[1])}</small></div></div>`).join('')}</div>`}
function objsList(list){return list.map(o=>`<div class="ob"><b>${esc(o[0])}</b><time>${esc(o[1])}</time><small>${esc(o[3])} · faltan ${days(...o[2])} días${o[4]!=null?' · '+o[4]+' %':''}</small>${o[4]!=null?`<div class="track"><i style="width:${o[4]}%"></i></div>`:''}</div>`).join('')}

/* ---------- Vista: Informes ---------- */
function vInformes(){const c=CBY[S.rcli];
 const head=`<div class="head"><div><div class="eb">Informes por cliente</div><h1>Toda la <span class="m">data</span> de ${esc(c.name)}</h1></div>
 <div class="bar-f"><select class="sel" id="rcli" aria-label="Cliente">${C.map(x=>`<option value="${x.id}" ${x.id===c.id?'selected':''}>${esc(x.name)}${x.ejemplo?' (ejemplo)':''}</option>`).join('')}</select>${c.rep?`<div class="seg" role="group" aria-label="Periodo">${[4,8,12].map(n=>`<button data-rng="${n}" aria-pressed="${S.rng===n}">${n} semanas</button>`).join('')}</div>`:''}</div></div>`;
 if(!c.rep)return head+nucPlan(c);
 const r=c.rep,n=S.rng,sl=a=>a.slice(24-n),pv=a=>a.slice(24-2*n,24-n),sum=a=>a.reduce((x,y)=>x+y,0);
 const L=sum(sl(r.leads)),Lp=sum(pv(r.leads)),G=sum(sl(r.spend)),Gp=sum(pv(r.spend)),K=sum(sl(r.clients)),Kp=sum(pv(r.clients));
 const d=(a,b,inv)=>{const v=Math.round((a/b-1)*100);const good=inv?v<=0:v>=0;return `<span class="${good?'up':'down'}">${v>0?'+':''}${v} %</span> frente a las ${n} semanas anteriores`};
 const fun=[['Leads',L],['Contactados',Math.round(L*.82)],['Cita o reunión',Math.round(L*.38)],['Clientes',K]];
 return head+`<div class="banner"><b>Datos de ejemplo.</b> En la app real salen de las integraciones conectadas de este cliente.</div>
 ${(()=>{const dd=(a,b,inv)=>{const v=Math.round((a/b-1)*100);const good=inv?v<=0:v>=0;return `<span class="dl ${good?'up':'down'}">${v>0?'+':''}${v} %</span>`};const cpl=sl(r.spend).map((g,i)=>g/sl(r.leads)[i]);
  return `<div class="vk"><div class="vc hot"><small>Leads</small><div class="row"><b class="num">${fmt(L)}</b>${dd(L,Lp)}</div>${spark(sl(r.leads),'#EEABC5')}</div>
  <div class="vc"><small>Inversión</small><div class="row"><b class="num">${eur(G)}</b>${dd(G,Gp)}</div>${spark(sl(r.spend))}</div>
  <div class="vc"><small>Coste por lead</small><div class="row"><b class="num">${fmt(G/L)} €</b>${dd(G/L,Gp/Lp,1)}</div>${spark(cpl,'#E492B4')}</div>
  <div class="vc"><small>Clientes nuevos</small><div class="row"><b class="num">${fmt(K)}</b>${dd(K,Kp)}</div>${spark(sl(r.clients))}</div></div><p class="note">Variación frente a las ${n} semanas anteriores.</p>`})()}
 <div class="g2"><section class="panel"><div class="ph"><h2>Leads por semana</h2><span>Últimas ${n} semanas</span></div><div class="fig" id="fig"></div></section>
 <section class="panel"><div class="ph"><h2>Embudo</h2><span>${fmt(K/L*100)} % de leads acaban en cliente</span></div><div class="fun">${fun.map((f,j)=>`<div class="fr"><span>${f[0]}</span><div class="tk"><i style="width:${f[1]/fun[0][1]*100}%"></i></div><span class="n">${fmt(f[1])}</span>${j?`<small>${fmt(f[1]/fun[j-1][1]*100)} % del paso anterior</small>`:''}</div>`).join('')}</div></section></div>
 <section class="panel"><div class="ph"><h2>Campañas</h2><span>Mismo periodo</span></div><div class="cbars" style="gap:16px">${r.camps.map(([nm,ch,w],j)=>{const ls=r.camps.length>1?(j?.36:.64):1;const g=Math.round(G*w),l=Math.round(L*ls),k=Math.round(K*ls);return `<div class="crow"><div><b style="font-weight:600">${esc(nm)}</b><div class="note">${esc(ch)} · ${eur(g)}</div><div class="stk" style="height:8px;margin-top:8px"><i style="width:${w*100}%;background:var(--serie)"></i></div></div><div><small class="note">Leads</small><div style="font-size:22px;font-weight:300;letter-spacing:-.03em">${fmt(l)}</div></div><div><small class="note">Coste por lead</small><div style="font-size:22px;font-weight:300;letter-spacing:-.03em">${fmt(g/l)} €</div></div><div><small class="note">Clientes</small><div style="font-size:22px;font-weight:300;letter-spacing:-.03em">${fmt(k)}</div></div></div>`}).join('')}</div></section>
 <section class="panel"><div class="ph"><h2>Objetivos</h2><span>Avance</span></div>${objs(c.obj)}</section>`}
function nucPlan(c){const fun=[['Leads',650],['Cualificados',160],['Reuniones o visitas',35],['Propuestas',18],['Viviendas',5]];
 const H=[['31 ene','150 leads, 35 cualificados, coste por lead cualificado estable',[2027,0,31]],['28 feb','300 leads, 20 estudios de viabilidad, 10 reuniones',[2027,1,28]],['31 mar','30 estudios, 20 reuniones, 8 propuestas, 1 o 2 reservas',[2027,2,31]],['30 abr','12 propuestas, 3 o 4 reservas, primer contrato',[2027,3,30]],['31 may','650 leads, 35 reuniones, 18 propuestas, 5 viviendas',[2027,4,31]]];
 const KT=[['Coste por lead (Meta)','12 a 25 €','Semanal'],['Leads cualificados','25 % o más','Semanal'],['Coste por lead cualificado','Menos de 100 €','Semanal'],['Primer contacto a calientes','Menos de 1 hora','Diario'],['VSL vista al 50 %','25 % de quien la empieza','Semanal'],['Propuestas a reserva','35 a 40 %','Mensual'],['Coste por vivienda','5.000 a 10.000 €','Al cierre']];
 return `<div class="banner"><b>La campaña arranca el 7 de enero (faltan ${days(2027,0,7)} días).</b> Hasta entonces este informe muestra el plan de la estrategia 360. Cuando conectes GHL y Meta Ads, cada cifra tendrá al lado su dato real.</div>
 <div class="vk"><div class="vc hot"><small>Hasta el lanzamiento</small><div class="row"><b class="num">${days(2027,0,7)} días</b>${ring(100-days(2027,0,7)/37*100,64,'#EEABC5','7 ene')}</div><span class="sub">Circuito probado el 15 de diciembre</span></div>
 <div class="vc"><small>Leads objetivo</small><div class="row"><b class="num">650</b>${ring(0,64,'var(--serie)','0')}</div><span class="sub">Enero a mayo · real: sin datos aún</span></div>
 <div class="vc"><small>Inversión prevista</small><div class="row"><b class="num">25–49 k€</b></div>${stack([['Producción',13750,'#EEABC5'],['Medios y operación',23000,'var(--serie)']])}${legend([['Producción','9–18,5 k€','#EEABC5'],['Medios','15,5–30,5 k€','var(--serie)']])}</div>
 <div class="vc"><small>Viviendas</small><div class="row"><b class="num">0 / 5</b></div><div style="display:flex;gap:6px;margin-top:auto">${[1,2,3,4,5].map(()=>`<svg width="34" height="30" viewBox="0 0 34 30" aria-hidden="true"><path d="M3 14 17 3l14 11v14H3z" fill="none" stroke="var(--line2)" stroke-width="2" stroke-linejoin="round"/></svg>`).join('')}</div><span class="sub">Reservas con señal y contratos a 31 de mayo</span></div></div>
 <div class="g2"><section class="panel"><div class="ph"><h2>Embudo objetivo hasta el 31 de mayo</h2><span>La mayor caída está entre lead y cualificado</span></div><div class="fun">${fun.map((f,j)=>`<div class="fr"><span>${f[0]}</span><div class="tk"><i style="width:${Math.max(f[1]/650*100,1.5)}%"></i></div><span class="n">${fmt(f[1])}</span>${j?`<small>${fmt(f[1]/fun[j-1][1]*100)} % del paso anterior · real: sin datos aún</small>`:'<small>Real: sin datos aún</small>'}</div>`).join('')}</div></section>
 <section class="panel"><div class="ph"><h2>Hitos del contrato</h2><span>Acumulados</span></div><div class="hitos">${H.map(h=>`<div class="hi"><time>${h[0]}</time><span>${esc(h[1])}</span><span class="pill">en ${days(...h[2])} días</span></div>`).join('')}</div></section></div>
 <section class="panel"><div class="ph"><h2>KPIs que se vigilarán</h2><span>De la estrategia 360</span></div><div class="tw"><table><thead><tr><th>KPI</th><th>Objetivo</th><th>Se revisa</th><th class="r">Real</th></tr></thead><tbody>${KT.map(k=>`<tr><td>${k[0]}</td><td>${k[1]}</td><td>${k[2]}</td><td class="r" style="color:var(--muted)">Desde el 7 ene</td></tr>`).join('')}</tbody></table></div></section>`}
function drawChart(){const el=$('fig');if(!el)return;const r=CBY[S.rcli].rep,n=S.rng,v=r.leads.slice(24-n);
 const W=el.clientWidth,H=el.clientHeight,ml=36,mr=16,mt=16,mb=28,iw=W-ml-mr,ih=H-mt-mb;
 const mx=Math.ceil(Math.max(...v)*1.15/10)*10,x=i=>ml+(n<2?0:i*iw/(n-1)),y=val=>mt+ih-val/mx*ih;
 const ticks=[0,mx/2,mx],end=new Date(TODAY);const lab=i=>{const d=new Date(end);d.setDate(d.getDate()-7*(n-1-i));return d.getDate()+'/'+(d.getMonth()+1)};
 const step=W<520?Math.ceil(n/4):Math.ceil(n/8);
 const pts=v.map((val,i)=>x(i)+','+y(val)).join(' ');
 el.innerHTML=`<svg role="img" aria-label="Leads por semana"><g>${ticks.map(t=>`<line x1="${ml}" x2="${W-mr}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line)"/><text x="${ml-8}" y="${y(t)+4}" text-anchor="end">${t}</text>`).join('')}</g>
 <polygon points="${ml},${y(0)} ${pts} ${x(n-1)},${y(0)}" fill="var(--serie)" opacity=".08"/><polyline points="${pts}" fill="none" stroke="var(--serie)" stroke-width="2" stroke-linejoin="round"/>
 ${v.map((val,i)=>i%step===0||i===n-1?`<text x="${x(i)}" y="${H-6}" text-anchor="middle">${lab(i)}</text>`:'').join('')}
 <circle cx="${x(n-1)}" cy="${y(v[n-1])}" r="4.5" fill="var(--serie)" stroke="var(--surface)" stroke-width="2"/>
 <line id="cx" y1="${mt}" y2="${mt+ih}" stroke="var(--line2)" stroke-dasharray="3 3" visibility="hidden"/><circle id="cd" r="5" fill="var(--serie)" stroke="var(--surface)" stroke-width="2" visibility="hidden"/>
 <rect x="${ml}" y="${mt}" width="${iw}" height="${ih}" fill="transparent" id="hit"/></svg><div class="tip" id="tip" hidden></div>`;
 const hit=$('hit'),tip=$('tip'),cx=$('cx'),cd=$('cd');
 const mv=e=>{const b=el.getBoundingClientRect();const px=(e.touches?e.touches[0].clientX:e.clientX)-b.left;const i=Math.max(0,Math.min(n-1,Math.round((px-ml)/(iw/(n-1||1)))));
  cx.setAttribute('x1',x(i));cx.setAttribute('x2',x(i));cx.setAttribute('visibility','visible');cd.setAttribute('cx',x(i));cd.setAttribute('cy',y(v[i]));cd.setAttribute('visibility','visible');
  tip.hidden=false;tip.innerHTML=`Semana del ${lab(i)}<br><b>${v[i]} leads</b> · ${fmt(r.spend[24-n+i]/v[i])} € por lead`;const tl=Math.min(Math.max(x(i)-tip.offsetWidth/2,0),W-tip.offsetWidth);tip.style.left=tl+'px';tip.style.top=Math.max(y(v[i])-58,0)+'px'};
 const out=()=>{tip.hidden=true;cx.setAttribute('visibility','hidden');cd.setAttribute('visibility','hidden')};
 hit.addEventListener('mousemove',mv);hit.addEventListener('touchstart',mv,{passive:true});hit.addEventListener('mouseleave',out)}

/* ---------- Extra de clientes: modelo Expiey ---------- */
const EXTRA={
 nuc:{meet:null,mem:[['Contacto','Por completar: persona de NUC y canal (WhatsApp, email).'],['Riesgo','El ciclo de compra (3 a 9 meses) puede superar el contrato de enero a mayo: defender con hitos intermedios.'],['Evitar','Decir "prefabricada". Renders sin etiquetar. Más de un WhatsApp sin respuesta seguido.']],
  autom:[['Informe semanal de Meta y GHL','Ads','Cada lunes desde el 12 de enero','rev'],['Calendario orgánico de la semana','CM','Cada viernes','rev'],['Responder dudas frecuentes en WhatsApp','CRM','Cuando entra un lead','rev']],
  min:[],madre:[['Estrategia',['Guion de llamada y plantilla del estudio','Resumen de preguntas abiertas para NUC']],['Ads',['Formularios de Meta conectados a GHL','Prueba de 500 €']],['CRM',['Plantillas de WhatsApp','Secuencia de email de 21 días']],['CM',['Calendario orgánico','Programar en Metricool','Guiones de los 5 ganchos']]]},
 sonrisa:{meet:'Martes 15 dic · 10:00 · Meet',mem:[['Contacto','Dra. Marta Llopis por email; decide ella. Recepción confirma citas.'],['Riesgo','El coste por lead sube en diciembre; no bajar calidad para compensar.'],['Evitar','Prometer resultados médicos. Fotos de antes y después sin consentimiento.']],
  autom:[['Informe semanal de campañas','Ads','Cada lunes','auto'],['Respuestas a reseñas de 4 y 5 estrellas','Reputación','A diario','rev']],
  min:[['3 dic','Revisión mensual','Mover presupuesto a implantes si el coste por lead baja de 18 €.']],madre:[['Ads',['Informe semanal','Mover 15 % a Implantes']],['Reputación',['Responder 6 reseñas']]]},
 brasa:{meet:'Jueves 17 dic · 12:30 · en el restaurante',mem:[['Contacto','Sergio por WhatsApp; aprueba contenidos los martes.'],['Riesgo','Si los jueves no suben antes de enero, quiere bajar el presupuesto.'],['Evitar','Publicar los lunes (cierran).']],
  autom:[['Parrilla mensual de posts','CM','Cada mes','rev']],min:[['26 nov','Reunión de Navidad','Campaña de cenas de empresa a partir del 1 de diciembre.']],madre:[['CM',['Calendario de diciembre']],['CRM',['Email cenas de Navidad']]]},
 lumen:{meet:null,mem:[['Contacto','Silvia Mora por email.'],['Riesgo','Leads de reformas pequeñas que no encajan.'],['Evitar','Mostrar precios cerrados.']],
  autom:[['Palabras clave negativas','Ads','Cada semana','rev']],min:[],madre:[['Ads',['Palabras clave negativas']],['Contenidos',['Casos de portfolio']]]}
};
C.forEach(c=>Object.assign(c,EXTRA[c.id]));

/* ---------- Tareas (modelo Expiey) ---------- */
const AREAS=['Estrategia','Diseño','CM','Copywriting','Ads','CRM','Web','Reputación'];
const AG={Estrategia:['Olivia','#530F0E','#F6DCE6'],'Diseño':['Frida','#EEABC5','#30150E'],CM:['Lola','#E492B4','#30150E'],Copywriting:['Clara','#B83A78','#F6F5EC'],Ads:['Vera','#C98A1E','#30150E'],CRM:['Nora','#7A5A52','#F6F5EC'],Web:['Ada','#30150E','#F6F5EC'],'Reputación':['Greta','#F6DCE6','#530F0E'],Contenidos:['Clara','#B83A78','#F6F5EC']};
const ag=a=>AG[a]||['Claude','#EEABC5','#30150E'];
const LOOK={Olivia:{sk:'#F2C9A8',h:'#9A5530',st:'bun',top:'#EEABC5'},Frida:{sk:'#D9A47E',h:'#1E0F0B',st:'curly',top:'#530F0E'},Lola:{sk:'#F5D2B8',h:'#B5562E',st:'long',top:'#F6F5EC'},Vera:{sk:'#E8B48F',h:'#E3B55A',st:'pony',top:'#530F0E'},Nora:{sk:'#B97A55',h:'#2A1510',st:'bob',top:'#EEABC5'},Ada:{sk:'#F3CDB2',h:'#E492B4',st:'pixie',top:'#EEABC5',gl:1},Greta:{sk:'#8E5A3C',h:'#150A08',st:'wavy',top:'#530F0E',ear:1},Clara:{sk:'#EBC0A0',h:'#5A2E1E',st:'long',top:'#B83A78',gl:1},Claude:{sk:'#F2C9A8',h:'#530F0E',st:'bob',top:'#EEABC5'}};
const avsvg=(n,bg)=>{const L=LOOK[n]||LOOK.Claude,h=L.h,sk=L.sk;let back='',front='';
 if(L.st==='long'){back=`<path d="M9 23Q8.5 8 20 8Q31.5 8 31 23L32.5 40H7.5Z" fill="${h}"/>`;front=`<path d="M11.3 20Q11.5 10 20 10Q28.5 10 28.7 20Q25 13.5 17 14Q13.5 15 11.3 20Z" fill="${h}"/>`}
 if(L.st==='wavy'){back=`<path d="M9 22Q8 8 20 8Q32 8 31 22Q33 26 31 30Q33 34 31 40H9Q7 34 9 30Q7 26 9 22Z" fill="${h}"/>`;front=`<path d="M11.3 20Q11 10 20 10Q29 10 28.7 20Q27 14.5 23 13.5Q19 17 11.3 20Z" fill="${h}"/>`}
 if(L.st==='bob'){back=`<path d="M9.5 28Q7.5 9 20 9Q32.5 9 30.5 28Z" fill="${h}"/>`;front=`<path d="M11.2 18.5Q11.5 10 20 10Q28.5 10 28.8 18.5L28.8 17Q20 15.5 11.2 17Z" fill="${h}"/>`}
 if(L.st==='bun'){back=`<circle cx="20" cy="7.5" r="4.6" fill="${h}"/>`;front=`<path d="M11.4 21Q10.8 10.5 20 10.5Q29.2 10.5 28.6 21Q27 14.5 20 14Q13 14.5 11.4 21Z" fill="${h}"/>`}
 if(L.st==='pony'){back=`<path d="M27 12Q35 13 33 26Q32 31 29 33Q31 25 27.5 18Z" fill="${h}"/>`;front=`<path d="M11.4 20.5Q11 10.5 20 10.5Q29 10.5 28.6 20.5Q26 14 18 14.5Q14 15.5 11.4 20.5Z" fill="${h}"/>`}
 if(L.st==='pixie'){front=`<path d="M11 21Q10 9.5 20 9.5Q29.5 9.5 29 19Q27.5 13 22 13.5Q16 14 12.5 18Z" fill="${h}"/>`}
 if(L.st==='curly'){back=[[11,12],[15,9],[20,8],[25,9],[29,12],[31,17],[30.5,23],[9.5,17],[9.5,23],[10.5,28],[29.5,28]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="4.2" fill="${h}"/>`).join('');front=`<path d="M11.4 19Q12 11.5 20 11.5Q28 11.5 28.6 19Q25 14.5 20 15Q15 14.5 11.4 19Z" fill="${h}"/>`}
 const gl=L.gl?`<g fill="none" stroke="#30150E" stroke-width=".9"><circle cx="16.4" cy="21.8" r="2.6"/><circle cx="23.6" cy="21.8" r="2.6"/><path d="M19 21.6h2"/></g>`:'';
 const ear=L.ear?`<circle cx="11.6" cy="25.5" r="1.1" fill="#E3B55A"/><circle cx="28.4" cy="25.5" r="1.1" fill="#E3B55A"/>`:'';
 return `<svg viewBox="0 0 40 40" aria-hidden="true" style="width:100%;height:100%;display:block"><rect width="40" height="40" fill="${bg}"/>${back}<path d="M7 40Q8 31 20 31Q32 31 33 40Z" fill="${L.top}"/><rect x="17.5" y="27" width="5" height="5" fill="${sk}"/><ellipse cx="20" cy="21" rx="8.6" ry="9.6" fill="${sk}"/>${front}<circle cx="16.4" cy="22" r="1.05" fill="#30150E"/><circle cx="23.6" cy="22" r="1.05" fill="#30150E"/><circle cx="14.6" cy="25" r="1.5" fill="#E492B4" opacity=".55"/><circle cx="25.4" cy="25" r="1.5" fill="#E492B4" opacity=".55"/><path d="M17.8 26.3Q20 28.2 22.2 26.3" fill="none" stroke="#530F0E" stroke-width=".9" stroke-linecap="round"/>${gl}${ear}</svg>`};
const agav=(a,cls)=>{const g=ag(a);return `<span class="av ${cls||'sm'}" title="${g[0]}" style="background:${g[1]};border-radius:50%;overflow:hidden;padding:0">${avsvg(g[0],g[1])}</span>`};
const ST={toca:'Te toca',aprobar:'Para aprobar',curso:'Agente trabajando',pendiente:'Pendiente',hecha:'Hecha'};
const STORD=['toca','aprobar','curso','pendiente','hecha'];
const dd=(n)=>{const d=new Date(TODAY);d.setDate(d.getDate()+n);return d};
const PREG=`Preguntas que solo puede responder NUC, sacadas de la estrategia 360:

1. Precio por vivienda o por m² y qué incluye.
2. Zona en la que se puede transportar y montar.
3. ¿El objetivo de 5 casas es para 2026 o para la campaña de 2027?
4. Quién atiende los leads y el WhatsApp cada día.
5. ¿Se pueden visitar y grabar las viviendas de Fonts de l'Algar?
6. Presupuesto total: en la estrategia pone "propuesta de 295 €". Confirmar a qué se refiere.
7. Cuántos días tarda el montaje en parcela (lo necesita el gancho "se montó en X días").`;
const SUMS={
 wa:['Plantillas para el embudo de WhatsApp de la estrategia: primer contacto, 24 h sin respuesta, tras la llamada, estudio entregado y recordatorio.','5 plantillas escritas con los campos de GHL.','Que las apruebes antes de activarlas en GHL.','Enseñártelas antes de activar nada'],
 hooks:['Banco de creatividades para el lanzamiento del 7 de enero.','5 guiones de 15 s con el tono de NUC.','Grabar. El gancho 2 necesita el dato de días de montaje.','Pasarlos a quien grabe'],
 forms:['Formulario de mayor intención con 6 preguntas y conexión a GHL.','Preguntas redactadas según la estrategia.','Necesito acceso de administrador al Business Manager de NUC.','Te toca: dar acceso a Meta Business']
};
// c, t, area, st, día (desde hoy), pasos hechos, permiso, nueva, sum, out
const T=[
 ['nuc','Plantillas de WhatsApp para GHL','CRM','aprobar',0,2,'apr',0,'wa',WA],
 ['nuc','Crear los formularios de Meta y conectarlos a GHL','Ads','toca',0,0,'apr',0,'forms',''],
 ['nuc','Guiones de los 5 ganchos de 15 s','CM','hecha',-1,3,'auto',0,'hooks',HOOKS],
 ['nuc','Resumen de preguntas abiertas para NUC','Estrategia','hecha',-1,3,'auto',0,null,PREG],
 ['nuc','Secuencia de email de 21 días (7 correos)','CRM','curso',3,1,'auto',0,null,''],
 ['nuc','Guion de llamada y plantilla del estudio de viabilidad','Estrategia','curso',3,1,'auto',0,null,''],
 ['nuc','Calendario orgánico: 4 publicaciones y 2 reels','CM','pendiente',4,0,'auto',1,null,''],
 ['nuc','Programar las publicaciones en Metricool','CM','pendiente',4,0,'apr',1,null,''],
 ['nuc','Prueba de 500 €: un lead recorre todo el circuito','Ads','pendiente',3,0,'apr',1,null,''],
 ['nuc','Carrusel "Obra tradicional frente a NUC"','Diseño','pendiente',5,0,'auto',1,null,''],
 ['sonrisa','Mover 15 % del presupuesto a Implantes','Ads','aprobar',-2,2,'apr',0,null,'Cambia el gasto en Meta Ads y Google Ads. Propuesta de Claude: hacerlo hoy y revisar el coste por lead el lunes.'],
 ['sonrisa','Responder 6 reseñas nuevas de Google','Reputación','aprobar',-1,2,'apr',0,null,'6 borradores listos. Revisa la reseña de 2 estrellas antes de publicar.'],
 ['sonrisa','Informe semanal de campañas','Ads','hecha',-4,3,'auto',0,null,'Coste por lead 19,40 € (−6 %). Implantes rinde mejor que ortodoncia.'],
 ['brasa','Calendario de diciembre con foco en jueves','CM','curso',0,1,'auto',0,null,''],
 ['brasa','Email a empresas: cenas de Navidad','CRM','pendiente',3,0,'apr',1,null,''],
 ['lumen','Ideas para 4 casos de portfolio','Diseño','hecha',-3,3,'auto',0,null,'4 casos propuestos con antes y después, plano y presupuesto orientativo.'],
 ['lumen','Nuevas palabras clave negativas en Google Ads','Ads','pendiente',5,0,'apr',1,null,'']
].map((r,i)=>({i,c:r[0],t:r[1],a:r[2],s:r[3],d:dd(r[4]),p:r[5],k:r[6],nueva:!!r[7],sum:r[8],out:r[9],reg:[[r[7]?'Propuesta por Olivia, agente de Estrategia, desde los objetivos':'Creada por Olivia, agente de Estrategia','hace '+(2+i%3)+' días']]}));
const dayN=t=>Math.round((t.d-TODAY)/864e5);
const late=t=>dayN(t)<0&&t.s!=='hecha';
const needs=t=>t.s==='aprobar'||t.s==='toca';
const DN=['dom','lun','mar','mié','jue','vie','sáb'],MN=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const dlabel=d=>{const n=Math.round((d-TODAY)/864e5);return n===0?'Hoy':n===1?'Mañana':DN[d.getDay()][0].toUpperCase()+DN[d.getDay()].slice(1)+' '+d.getDate()};
const S={cmp:true,view:'tablero',cli:null,day:'todos',grp:'area',only:false,q:'',rcli:'nuc',rng:12,panel:null};

function dayChips(list){const wd=[];for(let n=1;wd.length<5;n++){const d=dd(n);if(d.getDay()%6)wd.push(n)}
 const cnt=f=>list.filter(f).length;
 const chips=[['ret','Retrasadas',cnt(late),'late'],['hoy','Hoy · '+DN[TODAY.getDay()]+' '+TODAY.getDate(),cnt(t=>dayN(t)===0)],...wd.map(n=>{const d=dd(n);return ['d'+n,DN[d.getDay()][0].toUpperCase()+DN[d.getDay()].slice(1)+' '+d.getDate()+' '+MN[d.getMonth()],cnt(t=>dayN(t)===n)]}),['despues','Después',cnt(t=>dayN(t)>wd[wd.length-1])],['todos','Todos los días',list.length]];
 return `<div class="days" role="group" aria-label="Día">${chips.map(c=>`<button data-day="${c[0]}" aria-pressed="${S.day===c[0]}" class="${c[3]||''}">${c[1]}<em>${c[2]}</em></button>`).join('')}</div>`}
function inDay(t){const n=dayN(t),last=(()=>{let k=0,n2=0;while(k<5){n2++;if(dd(n2).getDay()%6)k++}return n2})();
 return S.day==='todos'||(S.day==='ret'&&late(t))||(S.day==='hoy'&&n===0)||(S.day==='despues'&&n>last)||(S.day==='d'+n)}
function tcard(t,showC){const c=CBY[t.c],n=dayN(t);
 return `<div class="tk2 ${t.s}" data-t="${t.i}" tabindex="0" role="button"><div class="top"><span class="st ${t.s}">${ST[t.s]}</span><span class="dchip ${late(t)?'late':''}">📅 ${late(t)?'Retrasada · '+t.d.getDate()+' '+MN[t.d.getMonth()]:dlabel(t.d)}</span></div>
 <b>${esc(t.t)}</b>${t.nueva?'<span class="tg">Nueva · propuesta por Claude</span>':''}
 <div class="ft"><span style="display:inline-flex;align-items:center;gap:6px">${agav(t.a)}${ag(t.a)[0]}${showC?' · '+esc(c.name):''}<span class="ftx"> · ${t.p}/3 pasos</span></span><span class="bt">${t.s==='aprobar'?`<button class="mini" data-no="${t.i}">No aprobar</button><button class="mini pri" data-ok="${t.i}">Aprobar</button>`:''}${t.s==='toca'?`<button class="mini" data-t="${t.i}">Ver qué hacer</button>`:''}${t.s!=='hecha'?`<button class="chk" data-done="${t.i}" aria-label="Marcar como hecha" title="Marcar como hecha">✓</button>`:''}</span></div></div>`}
function boardHTML(list,showC){const vis=list.filter(t=>inDay(t)&&(!S.only||needs(t))&&(!S.q||t.t.toLowerCase().includes(S.q.toLowerCase())));
 const cols=S.grp==='area'?AREAS.filter(a=>list.some(t=>t.a===a)).map(a=>[a,vis.filter(t=>t.a===a)]):STORD.map(s=>[ST[s],vis.filter(t=>t.s===s)]);
 return `<div class="bw ${S.cmp?'compact':''}"><div class="board area" style="--n:${cols.length}">${cols.map(([h,ts])=>`<div class="col"><div class="colh"><b style="display:flex;align-items:center;gap:8px">${S.grp==='area'?agav(h)+esc(h)+' · '+ag(h)[0]:esc(h)}</b><span>${ts.length}</span></div>${ts.length?ts.sort((a,b)=>STORD.indexOf(a.s)-STORD.indexOf(b.s)).map(t=>tcard(t,showC)).join(''):'<div class="empty">Nada este día</div>'}</div>`).join('')}</div></div>`}
function controls(list){const n=list.length,m=list.filter(needs).length;
 return `<div class="topr"><div class="tools"><span class="note">Agrupar por</span><div class="seg" role="group" aria-label="Agrupar"><button data-grp="area" aria-pressed="${S.grp==='area'}">Área</button><button data-grp="estado" aria-pressed="${S.grp==='estado'}">Estado</button></div><div class="seg" role="group" aria-label="Detalle de las tarjetas"><button data-cmp="1" aria-pressed="${S.cmp}">Resumida</button><button data-cmp="0" aria-pressed="${!S.cmp}">Detallada</button></div></div>
 <div class="seg" role="group" aria-label="Qué ver"><button data-only="0" aria-pressed="${!S.only}">Todo · ${n}</button><button data-only="1" aria-pressed="${S.only}">Solo lo que me necesita · ${m}</button></div></div>`}
function banners(list){const L=list.filter(late),N=list.filter(t=>t.nueva);let h='';
 if(L.length)h+=`<div class="bn late"><span><b>${L.length} retrasada${L.length>1?'s':''}</b> · Claude tiene una propuesta para cada una</span><span class="acts"><button class="btn sec sm" data-day="ret">Ver</button><button class="btn sm" data-latefix="1">Aprobar todo</button></span></div>`;
 if(N.length)h+=`<div class="bn new"><span><b>Nuevas tareas · ${N.length} por aprobar</b> · Claude las ha propuesto desde los objetivos; lo que encaja en una tarea abierta lo suma ahí</span><span class="acts"><button class="btn sec sm" data-shownew="1">Ver</button><button class="btn sm" data-newok="1">Aprobar todo</button></span></div>`;
 return h}
const fdate=d=>['domingo','lunes','martes','miércoles','jueves','viernes','sábado'][d.getDay()]+', '+d.getDate()+' de '+['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'][d.getMonth()];
const F1={nuc:'Montando el circuito antes del lanzamiento en Meta del 7 de enero. Falta conectar GHL y Meta.',sonrisa:'Los leads de implantes van bien; diciembre encarece el lead. Mover presupuesto si baja de 18 €.',brasa:'Campaña de cenas de empresa en marcha; los jueves aún no remontan.',lumen:'Llegan leads de reformas pequeñas: filtrando con palabras negativas.'};
function health(c){const ts=T.filter(t=>t.c===c.id);if(ts.some(late))return['r','Atención'];if(ts.some(needs)||c.integ.some(i=>i[3]!=='ok'))return['a','Te necesita'];return['v','En marcha']}
function nextHito(c){const o=c.obj.find(o=>days(...o[2])>=0)||c.obj[c.obj.length-1];const d=days(...o[2]);return [o,d,Math.max(4,Math.min(100,100-d/60*100))]}
function glance(){return `<section style="display:flex;flex-direction:column;gap:10px"><div class="ph"><h2 style="font-size:17px">De un <span class="m">vistazo</span></h2><span class="note">Un cliente por tarjeta · pulsa para entrar</span></div><div class="glance">${C.map(c=>{const ts=T.filter(t=>t.c===c.id),h=health(c),[o,d,pc]=nextHito(c),n=ts.filter(needs).length,ags=[...new Set(ts.filter(t=>t.s==='curso').map(t=>t.a))];
 return `<a class="gl" href="#c-${c.id}"><div class="gh"><span class="av" style="background:${c.bg};color:${c.fg}">${esc(c.short)}</span><b>${esc(c.name)}</b><span class="sem ${h[0]}"><i></i>${h[1]}</span></div>
 <p class="f1">${esc(F1[c.id]||'')}</p>
 <div><div class="hm"><span>Próximo hito · <b style="color:var(--fg)">${esc(o[0])}</b></span><span>${d>=0?d+' días':'pasado'}</span></div><div class="hb" role="img" aria-label="${d} días para ${esc(o[0])}"><i style="width:${pc}%"></i></div></div>
 <div class="gf"><span class="nd ${n?'':'z'}">${n}</span>te necesita${n===1?'':'n'}<span class="ags" title="Agentes trabajando">${ags.map(a=>agav(a)).join('')||'<span class="note">nadie trabajando</span>'}</span></div></a>`}).join('')}</div></section>`}
function vTablero(){
 const parts=STORD.map(s=>[ST[s],T.filter(t=>t.s===s).length,{toca:'light-dark(#A3271F,#F29386)',aprobar:SC.aprobar,curso:SC.curso,pendiente:SC.pendiente,hecha:SC.hecha}[s]]);
 return `<div><div class="upd">Actualizado a las 8:00 · se reordena solo cada día</div><div class="head" style="margin-top:6px"><h1>Hoy · <span class="m">${fdate(TODAY)}</span></h1></div></div>
 ${glance()}
 ${controls(T)}
 <div class="tools"><button class="btn" data-madres="all">Tareas madre</button><button class="btn sec" id="plan">+ Claude</button><span class="live">Conectada con Claude</span><input class="srch" id="q" type="search" placeholder="Buscar tareas" value="${esc(S.q)}" aria-label="Buscar tareas"></div>
 ${banners(T)}
 <section class="panel" style="gap:10px;padding:14px 18px"><div class="ph"><h2 style="font-size:15px">Estado de hoy</h2><span>${T.length} tareas · ${T.filter(needs).length} te necesitan</span></div>${stack(parts,1)}${legend(parts)}</section>
 ${dayChips(T)}<p class="note">Para cambiar la fecha de una tarea, ábrela y elige otro día.</p>
 ${boardHTML(T,true)}`}
function vCliente(){const c=CBY[S.cli],ts=T.filter(t=>t.c===c.id),ok=c.integ.filter(i=>i[3]==='ok').length;
 const pr=c.obj.filter(o=>o[4]!=null),avg=pr.length?pr.reduce((a,o)=>a+o[4],0)/pr.length:null,nx=c.obj[0];
 const tp=STORD.map(s=>[ST[s],ts.filter(t=>t.s===s).length,{toca:'light-dark(#A3271F,#F29386)',aprobar:SC.aprobar,curso:SC.curso,pendiente:SC.pendiente,hecha:SC.hecha}[s]]);
 return `<div><div class="upd">Actualizado a las 8:00 · se reordena solo cada día</div>
 <div class="ctop" style="margin-top:8px"><span class="av lg" style="background:${c.bg};color:${c.fg}">${esc(c.short)}</span><div><h1>${esc(c.name)}</h1><div class="note" style="font-size:14px">Manager: Alba · ${esc(c.sector)}${c.ejemplo?' · cliente de ejemplo':''}</div></div></div>
 <div class="oneline"><span class="sem ${health(c)[0]}" style="margin:0"><i></i>${health(c)[1]}</span><span>${esc(F1[c.id]||'')}</span></div><div style="margin-top:12px"><span class="meet ${c.meet?'':'none'}">${c.meet?'Próxima reunión · '+esc(c.meet):'Sin reunión programada'}</span></div></div>
 <div class="btnrow"><button class="btn" data-madres="${c.id}">Tareas madre</button><button class="btn sec" id="plan">+ Claude</button><button class="btn sec" data-pn="ctx">Contexto inicial</button><button class="btn sec" data-pn="min">Minutas</button><button class="btn sec" data-pn="mem">Memoria</button><button class="btn sec" data-pn="conex">Conexiones</button><button class="btn sec" data-pn="estado">Estado del cliente</button><a class="btn sec" href="#informes" data-r="${c.id}">Informe ↗</a></div>
 <div class="vk"><div class="vc hot"><small>${avg!=null?'Avance medio de objetivos':'Próximo hito'}</small><div class="row"><b class="num">${avg!=null?Math.round(avg)+' %':days(...nx[2])+' días'}</b>${avg!=null?ring(avg,64,'#EEABC5'):ring(Math.max(5,100-days(...nx[2])/30*100),64,'#EEABC5',nx[1].split(' ').slice(0,2).join(' '))}</div><span class="sub">${avg!=null?pr.length+' objetivos medidos':esc(nx[0])}</span></div>
 <div class="vc"><small>Tareas</small><div class="row"><b class="num">${ts.length}</b><span class="dl ${ts.some(needs)?'down':'up'}">${ts.filter(needs).length} te necesitan</span></div>${stack(tp)}${legend(tp.filter(p=>p[1]))}</div>
 <div class="vc"><small>Conexiones</small><div class="row"><b class="num">${ok}/${c.integ.length}</b>${ring(ok/c.integ.length*100,64,'var(--ok)')}</div><span class="sub">${c.integ.some(i=>i[3]==='err')?'Hay una con error':ok===c.integ.length?'Todo sincronizado':'Faltan '+(c.integ.length-ok)+' por conectar'}</span></div>
 <div class="vc"><small>Memoria</small><div class="row"><b class="num">${c.mem.length+c.brain.reduce((a,g)=>a+g[1].length,0)}</b><span class="dl up">${c.autom.length} automatizables</span></div><span class="sub">Lo que Claude lee antes de cada tarea de ${esc(c.name)}</span></div></div>
 ${controls(ts)}${banners(ts)}${dayChips(ts)}${boardHTML(ts,false)}`}

/* ---------- Paneles laterales ---------- */
function side(title,body,foot){$('dr').innerHTML=`<div class="scrim" data-x="1"></div><div class="drawer" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="dh"><div><h2>${title}</h2></div><button class="x" data-x="1" aria-label="Cerrar">×</button></div><div class="db">${body}</div>${foot?`<div class="df">${foot}</div>`:''}</div>`}
function close(){$('dr').innerHTML=''}
function openT(i){const t=T[i],c=CBY[t.c],sm=t.sum?(Array.isArray(t.sum)?t.sum:SUMS[t.sum]):null;const con=c.integ.slice(0,3);
 const steps=['Leer la memoria del cliente','Hacer el trabajo',t.k==='apr'?'Enseñártelo antes de aplicar nada':'Guardarlo y avisarte'];
 const body=`<div class="note">Tarea madre: ${esc(c.name)} · ${esc(t.a)} ›</div>
 <div class="tools"><span class="st ${t.s}">${ST[t.s]}</span><span class="dchip ${late(t)?'late':''}">${dlabel(t.d)} · ${t.d.getDate()} ${MN[t.d.getMonth()]}</span>${t.nueva?'<span class="tg">Nueva · propuesta por Claude</span>':''}</div>
 <div class="sec">ASIGNADA A</div><div class="ppl"><span class="${t.s==='toca'?'on':''}">Alba</span><span class="${t.s!=='toca'?'on':''}" style="display:inline-flex;align-items:center;gap:6px">${agav(t.a)}${ag(t.a)[0]} · agente de ${esc(t.a)}</span><span>+ Añadir</span></div>
 <div class="sec">FECHA</div><div class="tools"><input class="sel" type="date" id="tdate" value="${t.d.getFullYear()}-${String(t.d.getMonth()+1).padStart(2,'0')}-${String(t.d.getDate()).padStart(2,'0')}" aria-label="Fecha"><span class="note">Los fines de semana pasan al lunes</span></div>
 <div class="sec">DÓNDE SE TRABAJA</div><div class="where">${con.map(g=>`<div><b>${esc(g[1])}</b><span class="pill ${{ok:'ok',por:'warn',err:'bad',no:''}[g[3]]}">${{ok:'Conectado',por:'Por conectar',err:'Error',no:'Sin conectar'}[g[3]]}</span><small>${esc(g[2])}</small></div>`).join('')}</div>
 <div class="sum"><div class="sec" style="margin:0">EN QUÉ ESTAMOS</div>${sm?`<div><b>Contexto:</b> ${esc(sm[0])}</div><div><b>Hecho:</b> ${esc(sm[1])}</div><div><b>Queda:</b> ${esc(sm[2])}</div><div><b>Siguiente:</b> ${esc(sm[3])}</div>`:`<div>${t.s==='hecha'?'Terminada.':t.s==='curso'?'Claude está con ello: ya ha leído la memoria del cliente.':'Aún sin empezar. Entra en la ronda de mañana a las 8:00, o ahora si la lanzas.'}</div>`}<small>Resumen de Claude · hoy</small></div>
 <div class="sec">DE DÓNDE SALE</div><div style="font-size:14.5px">${esc(t.reg[0][0])} · objetivo de ${esc(c.obj[0][0].toLowerCase())}</div>
 <div class="sec">PASOS · ${t.p}/3</div><ul class="steps">${steps.map((s,j)=>`<li class="${j<t.p?'ok':''}"><i>${j<t.p?'✓':''}</i><span>${s}</span></li>`).join('')}</ul>
 <div class="sec">PERMISO</div><div style="font-size:14.5px">${t.k==='apr'?'Pide tu aprobación antes de aplicar':'Se hace sola: es trabajo interno'}</div>
 ${t.out?`<div class="sec">RESULTADO</div><div class="out">${esc(t.out)}</div>`:''}
 <div class="sec">REGISTRO</div><div class="reg">${t.reg.map(r=>`<div>${esc(r[0])}<small>${esc(r[1])}</small></div>`).join('')}</div>
 <div class="sec">COMENTARIOS Y AVANCES</div><div class="cmt"><div class="seg" role="group" aria-label="Tipo de comentario" style="align-self:flex-start"><button data-ck="ind" aria-pressed="true">Indicación para Claude</button><button data-ck="av" aria-pressed="false">Comentar avance</button></div><textarea id="cmt" placeholder="Dile a Claude qué hacer: «sube el presupuesto solo en Meta»" aria-label="Comentario"></textarea><button class="btn sm" data-send="${t.i}" style="align-self:flex-start">Enviar</button></div>`;
 let foot='';if(t.s==='aprobar')foot=`<button class="btn" data-ok="${t.i}">Aprobar</button><button class="btn sec" data-no="${t.i}">No aprobar</button>`;
 if(t.s==='pendiente')foot=`<button class="btn" data-run="${t.i}">Lanzar ahora</button>`;
 if(t.s!=='hecha')foot+=`<button class="btn sec" data-done="${t.i}">✓ Finalizar · pasa a archivadas</button>`;
 side(esc(t.t),body,foot);
 $('tdate').addEventListener('change',e=>{const [y,m,d]=e.target.value.split('-').map(Number);if(!y)return;t.d=new Date(y,m-1,d);t.reg.push(['Fecha cambiada a '+d+' '+MN[m-1],'ahora']);render();toast('Fecha cambiada')})}
function openPanel(k,cid){const c=CBY[cid];let b='',ti='';
 if(k==='mem'){ti='Memoria';b=`<div>${c.mem.map(m=>`<div class="kv2"><span>${esc(m[0].toUpperCase())}</span><div>${esc(m[1])}</div></div>`).join('')}</div>
  <div class="sec">CEREBRO</div>${c.brain.map(g=>`<div><div class="note" style="font-weight:600">${esc(g[0])}</div><ul class="mem" style="margin-top:6px">${g[1].map(m=>`<li>${esc(m[0])}<small>${esc(m[1])}</small></li>`).join('')}</ul></div>`).join('')}
  <form class="addmem" id="memf"><input id="memi" placeholder="Añade algo que Claude deba recordar" aria-label="Nuevo recuerdo"><button class="btn sm">Guardar</button></form>
  <section class="est"><div class="sec" style="margin:0;color:var(--ok)">SE PUEDE AUTOMATIZAR</div><p class="note">Lo que se repite empieza en «Lo revisas tú». Cuando veas que sale bien, pásalo a automático y Claude lo hace, lo archiva y deja el historial.</p>${c.autom.map((a,j)=>`<div class="auto"><div><b style="font-weight:600">${esc(a[0])}</b><br><small>${esc(a[1])} · ${esc(a[2])}</small></div><button class="mini ${a[3]==='auto'?'pri':''}" data-aut="${j}">${a[3]==='auto'?'Automático':'Lo revisas tú'}</button></div>`).join('')}</section>`}
 if(k==='conex'){ti='Conexiones';const ok=c.integ.filter(i=>i[3]==='ok').length;b=`<p class="note">${ok} conectadas · ${c.integ.length-ok} por conectar. Claude solo usa las de las áreas contratadas.</p><div class="cg">${c.integ.map(g=>`<div class="cc ${g[3]}"><b>${esc(g[1])}</b><span class="pill ${{ok:'ok',por:'warn',err:'bad',no:''}[g[3]]}">${{ok:'Conectado',por:'Por conectar',err:'Error',no:'Sin conectar'}[g[3]]}</span><small>${esc(g[2])} · ${esc(g[4])}</small></div>`).join('')}</div>`}
 if(k==='estado'){ti=esc(c.name)+' · en qué estamos';const ts=T.filter(t=>t.c===c.id),g=s=>ts.filter(t=>s.includes(t.s));const grp=(h,col,list)=>`<section class="est"><h3 style="color:${col}">${h} · ${list.length}</h3>${list.length?list.map(t=>`<div class="r"><b>${esc(t.a)}</b><span>${esc(t.t)}</span></div>`).join(''):'<div class="note">Nada</div>'}</section>`;
  b=`<p style="margin:0;font-size:14.5px">${ts.length} tareas con ${esc(c.name)}: ${g(['curso']).length} en marcha, ${g(['pendiente','aprobar','toca']).length} pendientes (${g(['aprobar','toca']).length} te necesitan) y ${g(['hecha']).length} hechas.${c.meet?' Próxima reunión: '+esc(c.meet)+'.':''}</p>${grp('En qué estamos ahora','light-dark(#B83A78,#EEABC5)',g(['curso']))}${grp('Qué nos queda','var(--warn)',g(['pendiente','aprobar','toca']))}${grp('Hecho','var(--ok)',g(['hecha']))}`}
 if(k==='ctx'){ti='Contexto inicial';b=`<dl>${c.ficha.map(f=>`<dt>${esc(f[0])}</dt><dd>${esc(f[1])}</dd>`).join('')}<dt>Servicios</dt><dd><div class="tags">${c.serv.map(s=>`<span class="pill rosa">${esc(s)}</span>`).join('')}</div></dd></dl><div class="sec">OBJETIVOS</div>${objsList(c.obj)}`}
 if(k==='min'){ti='Minutas';b=c.min.length?c.min.map(m=>`<section class="est"><h3>${esc(m[1])} · ${esc(m[0])}</h3><div style="font-size:14px">${esc(m[2])}</div></section>`).join(''):`<div class="empty" style="padding:30px">Aún no hay reuniones con ${esc(c.name)}. Cuando conectes el calendario, Claude guardará aquí el resumen de cada una y creará las tareas que salgan.</div>`}
 side(ti,b,'');
 const f=$('memf');if(f)f.addEventListener('submit',e=>{e.preventDefault();const v=$('memi').value.trim();if(!v)return;c.brain[c.brain.length-1][1].unshift([v,'Añadido por ti · hoy']);toast('Guardado en la memoria de '+c.name);openPanel('mem',cid)});
 $('dr').querySelectorAll('[data-aut]').forEach(b2=>b2.addEventListener('click',()=>{const a=c.autom[+b2.dataset.aut];a[3]=a[3]==='auto'?'rev':'auto';toast(a[3]==='auto'?'Pasa a automático: Claude lo hará solo':'Vuelve a pasar por ti');openPanel('mem',cid)}))}
function openMadres(cid){const list=cid==='all'?C:[CBY[cid]];
 side('Tareas madre',`<p class="note">Las tareas madre de cada cliente por área, con sus subtareas dentro. Toca una subtarea para abrirla.</p>${list.map(c=>{const ts=T.filter(t=>t.c===c.id);const pct=ts.length?Math.round(ts.filter(t=>t.s==='hecha').length/ts.length*100):0;
  return `<section class="madre"><div class="hd"><div><b style="font-size:17px;font-weight:600;letter-spacing:0">${esc(c.name)}</b><div class="note">${c.meet?'Próxima reunión: '+esc(c.meet):'Sin reunión programada'}</div></div><b>${pct}%</b></div><div class="stk" style="height:6px"><i style="width:${pct}%;background:var(--serie)"></i></div>
  ${AREAS.filter(a=>ts.some(t=>t.a===a)).map(a=>{const sub=ts.filter(t=>t.a===a),dn=sub.filter(t=>t.s==='hecha').length;return `<div class="mrow"><b>${esc(a)} · ${dn}/${sub.length}</b><span class="note">${sub.some(needs)?'<span class="pill warn">Te necesita</span>':''}</span>${sub.map(t=>`<small style="cursor:pointer" data-t="${t.i}">• ${esc(t.t)} · ${dlabel(t.d)}</small>`).join('')}</div>`}).join('')}</section>`}).join('')}`,'')}

/* ---------- Render y eventos ---------- */
function render(){const v=$('view');if(LIVE)setTimeout(MPAG.sync,0);
 document.querySelectorAll('.nav a').forEach(a=>a.setAttribute('aria-current',a.dataset.v===S.view?'page':'false'));
 $('bd-ok').textContent=T.filter(needs).length;
 $('team').innerHTML=AREAS.map(a=>{const n=T.filter(t=>t.a===a&&t.s==='curso').length;return `<div class="tm">${agav(a,'md')}<span><b>${ag(a)[0]}</b> · ${esc(a)}</span>${n?'<i>trabajando</i>':''}</div>`}).join('');
 $('clist').innerHTML=C.map(c=>{const n=T.filter(t=>t.c===c.id&&needs(t)).length;return `<a href="#c-${c.id}" aria-current="${S.view==='cliente'&&S.cli===c.id?'page':'false'}"><span class="av sm" style="background:${c.bg};color:${c.fg}">${esc(c.short)}</span>${esc(c.name)}${n?`<span class="n">${n}</span>`:''}</a>`}).join('');
 v.innerHTML=S.view==='tablero'?vTablero():S.view==='cliente'?vCliente():vInformes();
 if(S.view==='informes')drawChart();
 const q=$('q');if(q)q.addEventListener('input',e=>{S.q=e.target.value;const pos=e.target.selectionStart;render();const q2=$('q');q2.focus();q2.setSelectionRange(pos,pos)})}
const ro=new ResizeObserver(()=>{if(S.view==='informes')drawChart()});ro.observe(document.querySelector('main'));
function route(){const h=location.hash.slice(1);close();
 if(h.startsWith('c-')&&CBY[h.slice(2)]){S.view='cliente';if(S.cli!==h.slice(2))S.day='todos';S.cli=h.slice(2)}
 else S.view=h==='informes'?'informes':'tablero';render();window.scrollTo(0,0)}
window.addEventListener('hashchange',route);
function act(b){const d=b.dataset;
 if(d.x){close();return true}
 if(d.ok){const t=T[+d.ok];t.s='hecha';t.p=3;t.nueva=false;t.reg.push(['Aprobada por Alba','ahora']);toast('Aprobada: '+t.t);close();render();return true}
 if(d.no){const t=T[+d.no];t.s='curso';t.p=1;t.reg.push(['No aprobada: '+ag(t.a)[0]+' la rehace','ahora']);toast(ag(t.a)[0]+' la rehace con tus cambios');close();render();return true}
 if(d.done){const t=T[+d.done];t.s='hecha';t.p=3;t.reg.push(['Finalizada','ahora']);toast('Hecha: '+t.t);close();render();return true}
 if(d.run&&LIVE){const t=T[+d.run];t.s='curso';t.p=1;t.nueva=false;t.reg.push(['Lanzada a mano','ahora']);toast(ag(t.a)[0]+' ha empezado');close();render();MPAG.run(t);return true}
 if(d.run){const t=T[+d.run];t.s='curso';t.p=1;t.nueva=false;t.reg.push(['Lanzada a mano','ahora']);toast(ag(t.a)[0]+' ha empezado');close();render();setTimeout(()=>{t.s=t.k==='auto'?'hecha':'aprobar';t.p=t.k==='auto'?3:2;t.out=t.out||'Borrador simulado en este prototipo. En la app real aquí aparece lo que escribe '+ag(t.a)[0]+' con la memoria de '+CBY[t.c].name+'.';t.reg.push([ag(t.a)[0]+' terminó el borrador','ahora']);render()},1800);return true}
 if(d.send){const t=T[+d.send],v=$('cmt').value.trim();if(!v)return true;const ind=$('dr').querySelector('[data-ck=ind]').getAttribute('aria-pressed')==='true';t.reg.push([(ind?'Indicación para Claude: ':'Avance: ')+v,'ahora']);if(ind&&t.s!=='hecha'){t.s='curso'}toast(ind?'Claude lo tendrá en cuenta':'Avance guardado');render();openT(t.i);return true}
 if(d.ck){$('dr').querySelectorAll('[data-ck]').forEach(x=>x.setAttribute('aria-pressed',x===b));$('cmt').placeholder=d.ck==='ind'?'Dile a Claude qué hacer: «sube el presupuesto solo en Meta»':'Cuenta qué has avanzado tú';return true}
 if(d.t){openT(+d.t);return true}
 if(d.madres){openMadres(d.madres);return true}
 if(d.pn){openPanel(d.pn,S.cli);return true}
 return false}
document.getElementById('dr').addEventListener('click',e=>{const b=e.target.closest('[data-x],[data-ok],[data-no],[data-done],[data-run],[data-send],[data-ck],[data-t]');if(b)act(b)});
const V=$('view');
V.addEventListener('click',e=>{const b=e.target.closest('button,a,.tk2');if(!b)return;const d=b.dataset;
 if(b.tagName==='BUTTON'&&b.closest('.tk2')&&!d.t){e.stopPropagation();act(b);return}
 if(act(b))return;
 if(d.day){S.day=d.day;render()}
 else if(d.grp){S.grp=d.grp;render()}
 else if(d.cmp){S.cmp=d.cmp==='1';render()}
 else if(d.only){S.only=d.only==='1';render()}
 else if(d.rng){S.rng=+d.rng;render()}
 else if(d.r){S.rcli=d.r}
 else if(d.latefix){const list=(S.view==='cliente'?T.filter(t=>t.c===S.cli):T).filter(late);list.forEach(t=>{t.d=new Date(TODAY);t.reg.push(['Aceptada la propuesta de Claude: pasa a hoy','ahora'])});toast(list.length+' retrasadas pasan a hoy con la propuesta de Claude');render()}
 else if(d.shownew){S.day='todos';S.only=false;render();toast('Las nuevas llevan la etiqueta «Nueva · propuesta por Claude»')}
 else if(d.newok){const list=(S.view==='cliente'?T.filter(t=>t.c===S.cli):T).filter(t=>t.nueva);list.forEach(t=>{t.nueva=false;t.reg.push(['Aprobada para el tablero','ahora'])});toast(list.length+' tareas nuevas aprobadas');render()}
 else if(b.id==='plan'){const cid=S.view==='cliente'?S.cli:'nuc';T.push({i:T.length,c:cid,t:cid==='nuc'?'Carrusel de preguntas frecuentes con las 5 objeciones':'Ideas para el objetivo más atrasado',a:cid==='nuc'?'Diseño':'Estrategia',s:'pendiente',d:dd(4),p:0,k:'auto',nueva:true,sum:null,out:'',reg:[['Propuesta por Claude al pulsar + Claude','ahora']]});toast('Claude ha propuesto una tarea nueva');render()}});
V.addEventListener('keydown',e=>{const c=e.target.closest('.tk2');if(c&&e.target===c&&(e.key==='Enter'||e.key===' ')){e.preventDefault();openT(+c.dataset.t)}});
V.addEventListener('change',e=>{if(e.target.id==='rcli'){S.rcli=e.target.value;render()}});
document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});

/* ---------- Datos reales (modo conectado al CRM) ---------- */
const MPAG={saved:{},csaved:{},
 ser(t){const o={...t,d:t.d instanceof Date?t.d.toISOString():t.d};delete o.i;return JSON.stringify(o)},
 async api(m,u,b){const r=await fetch(u,{method:m,credentials:'same-origin',headers:{'Content-Type':'application/json',Accept:'application/json'},body:b?JSON.stringify(b):undefined});
  if(r.status===401){location.href='/login';throw new Error('Sesión caducada')}
  const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||('Error '+r.status));return j},
 newId(){return 'ag-'+Date.now().toString(36)+Math.random().toString(36).slice(2,8)},
 async boot(){if(!LIVE){route();return}
  $('view').innerHTML='<p class="note">Cargando tu panel…</p>';
  try{const d=await MPAG.api('GET','/api/data');const cs=d.memorias||[],ts=d.agtareas||[];
   if(!cs.length){MPAG.empty();return}
   C.length=0;cs.forEach(c=>C.push(c));Object.keys(CBY).forEach(k=>delete CBY[k]);C.forEach(c=>{CBY[c.id]=c});
   T.length=0;ts.filter(t=>CBY[t.c]).sort((x,y)=>String(x.creado||'').localeCompare(String(y.creado||''))).forEach(t=>{t.d=new Date(t.d);t.reg=t.reg||[];T.push(t)});
   T.forEach((t,i)=>{t.i=i;MPAG.saved[t.id]=MPAG.ser(t)});C.forEach(c=>{MPAG.csaved[c.id]=JSON.stringify(c)});
   S.rcli=C[0].id;route();
  }catch(e){$('view').innerHTML='<section class="panel"><h2>No se han podido cargar los datos</h2><p class="note">'+esc(e.message)+'. Recarga la página en un momento.</p></section>'}},
 sync(){T.forEach((t,i)=>{t.i=i;if(!t.id)t.id=MPAG.newId();if(!t.creado)t.creado=new Date().toISOString();const s=MPAG.ser(t);
   if(MPAG.saved[t.id]!==s){MPAG.saved[t.id]=s;MPAG.api('PUT','/api/data/agtareas/'+encodeURIComponent(t.id),JSON.parse(s)).catch(()=>toast('No se ha podido guardar. Revisa la conexión.'))}});
  C.forEach(c=>{const s=JSON.stringify(c);if(MPAG.csaved[c.id]!==s){MPAG.csaved[c.id]=s;MPAG.api('PUT','/api/data/memorias/'+encodeURIComponent(c.id),c).catch(()=>toast('No se ha podido guardar la memoria.'))}})},
 empty(){$('view').innerHTML='<section class="panel" style="max-width:560px;margin:40px auto;gap:14px"><h1>Tu panel está <span class="m">vacío</span></h1><p>Carga NUC con su estrategia, su memoria y sus primeras tareas para empezar a trabajar con las agentes.</p><div><button class="btn" id="seed">Cargar NUC</button></div></section>';
  $('seed').addEventListener('click',MPAG.seed)},
 async seed(){const b=$('seed');b.disabled=true;b.textContent='Cargando…';
  try{const c=CBY.nuc;await MPAG.api('PUT','/api/data/memorias/nuc',JSON.parse(JSON.stringify(c)));
   const now=Date.now();
   for(const [n,t] of T.filter(t=>t.c==='nuc').entries()){const o=JSON.parse(MPAG.ser({...t,sum:t.sum&&!Array.isArray(t.sum)?SUMS[t.sum]:t.sum,id:MPAG.newId(),creado:new Date(now+n).toISOString()}));
    await MPAG.api('PUT','/api/data/agtareas/'+encodeURIComponent(o.id),o)}
   location.reload()}catch(e){b.disabled=false;b.textContent='Cargar NUC';toast('No se ha podido cargar: '+e.message)}},
 async run(t){try{if(!t.id)t.id=MPAG.newId();if(!t.creado)t.creado=new Date().toISOString();const s=MPAG.ser(t);MPAG.saved[t.id]=s;
   await MPAG.api('PUT','/api/data/agtareas/'+encodeURIComponent(t.id),JSON.parse(s));
   const r=await MPAG.api('POST','/api/agentes/run',{id:t.id});const i=t.i;Object.assign(t,r.tarea,{d:new Date(r.tarea.d),i});MPAG.saved[t.id]=MPAG.ser(t);
   const nv=(r.nuevas||[]).filter(n=>!T.some(x=>x.id===n.id));nv.forEach(n=>{n.d=new Date(n.d);n.reg=n.reg||[];n.i=T.length;T.push(n);MPAG.saved[n.id]=MPAG.ser(n)});
   toast(ag(t.a)[0]+' ha terminado: '+t.t+(nv.length?' · ha pedido '+nv.length+' tarea'+(nv.length>1?'s':'')+' a '+[...new Set(nv.map(n=>ag(n.a)[0]))].join(', '):''));render()}
  catch(e){t.s='toca';t.p=0;t.reg.push(['No se pudo ejecutar: '+e.message,'ahora']);render();toast('No se ha podido ejecutar la tarea')}}
};
MPAG.boot();

}
