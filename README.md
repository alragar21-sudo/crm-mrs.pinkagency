# Mrs. Pink CRM

CRM de Mrs. Pink Agency. La interfaz es el prototipo original (vanilla JS en
`public/crm/`), envuelto en Next.js con datos reales en Neon Postgres y login del equipo.

## Arranque local

1. Copia `.env.local.example` a `.env.local` y rellena `DATABASE_URL` (Neon).
2. Instala dependencias: `npm install`
3. Crea las tablas: `npm run db:migrate`
4. Crea tu usuario admin:
   `node --env-file=.env.local scripts/seed-admin.mjs tu@email.com "TuContraseña" "Alba"`
5. Arranca: `npm run dev` → http://localhost:3000 → entra en `/login`.

## Arquitectura

- **UI:** `public/crm/app.css` + `public/crm/app.js` (prototipo, sin cambios salvo `connect()`).
- **Datos:** `public/crm/crm-db-adapter.js` replica la interfaz Firestore del prototipo
  (`collection(col).doc(id).set/delete`, `onSnapshot`) contra `/api/data` sobre Neon.
- **Persistencia:** tabla `records (account_id, collection, id, data jsonb)` — document store
  que mapea 1:1 con las 19 colecciones del CRM.
- **Auth:** `auth_users` + `sessions`, cookie httpOnly. El RBAC in-app del prototipo
  (colección `usuarios`) sigue funcionando igual.

## Integraciones

- **Email (activo):** `POST /api/send/email` vía Resend. Requiere `RESEND_API_KEY` + `EMAIL_FROM`
  (verifica un dominio de envío en Resend).
- **Captación de leads (activo):** `POST /api/webhooks/lead?token=WEBHOOK_SECRET` crea un contacto.
- **Leads de formularios de Meta:** `/api/webhooks/meta-leads` recibe el aviso `leadgen` de Meta, pide el lead a la Graph API
  y crea el contacto con fuente «Meta Ads» y su campaña. Requiere `META_APP_SECRET`, `META_VERIFY_TOKEN` y `META_PAGE_TOKEN`.
- **WhatsApp y Meta Ads (scaffold):** rutas listas, se activan en fase 2 con sus credenciales.

## Agentes

Las 9 agentes de Mrs. Pink (Olivia, Frida, Lola, Vera, Nora, Ada, Greta, Iris y Datos) viven en
la Oficina, el artefacto de claude.ai: ahí corre toda la IA, con la suscripción de Claude de Alba.
El CRM no llama a ningún modelo ni usa `ANTHROPIC_API_KEY`; `/agentes` solo enlaza a la Oficina.
La Oficina lee y guarda sus datos en el CRM a través del servidor MCP (`/api/mcp/[token]`,
ver `docs/oficina-produccion.md`).

## Plataforma (agencia + portal del cliente)

- **`/plataforma`** (con login): la misma interfaz del prototipo, ahora con datos reales.
  - **Equipo de la agencia:** ve todos los clientes. Cada acción se guarda en Neon (aprobar, finalizar,
    cambiar fecha, chat de la tarea, memoria, automatizaciones, avisos leídos, respuestas en revisiones).
    La primera vez que se abre carga NUC y los clientes de ejemplo (`lib/plataforma-seed.json`).
  - **Usuarios de cliente** (`role = 'cliente'`, columna `cliente_id`): entran por `/login` y caen en su portal.
    El servidor solo les entrega su cliente, sin memoria, reglas ni tareas sin aprobar
    (`lib/plataforma.ts → vistaCliente`). Solo pueden aprobar, comentar, pedir cambios y avisar
    (`POST /api/plataforma/portal`). No pueden entrar en `/crm`, `/agentes` ni en ninguna API interna.
  - **Dar acceso a un cliente:** Plataforma → Accesos → «Dar acceso al portal». La contraseña se enseña una vez.
- **`/r/<entregable>`**: página de revisión de cada entregable; comentarios y aprobación guardados en la base de datos.
- **Datos:** colecciones `pclientes`, `ptareas`, `pavisos` y `previsiones` en `crm_records`.
  La columna `crm_auth_users.cliente_id` se crea sola al arrancar (`lib/schema.ts`).
- **Sigue siendo de ejemplo:** facturación y pagos (Stripe), mails enviados, informes de los clientes de ejemplo,
  y «Hacer tarea» / chat con Claude (las agentes aún no ejecutan desde aquí).
