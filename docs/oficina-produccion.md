# Oficina en producción: CRM + Claude con tu suscripción

La IA (las agentes de la Oficina, las tareas programadas) corre dentro de Claude con tu suscripción.
El CRM no llama a ningún modelo: guarda los datos, recibe los leads y sirve el portal del cliente.
Los dos se hablan por un conector MCP.

## 1. Variables en Vercel (proyecto mrs-pink-crm → Settings → Environment Variables)

| Variable | Valor |
| --- | --- |
| `MCP_SECRET` | Una clave larga y aleatoria (mínimo 24 caracteres). Genérala con `openssl rand -hex 24`. |
| `WEBHOOK_SECRET` | Ya existe. Solo para envíos desde servidores o Zapier/Make. |
| `LEAD_ORIGINS` | `https://mrspinkagency.com,https://www.mrspinkagency.com` |
| `LEAD_SUB` | `s-mrspink` (subcuenta donde entran los leads de tus landings). |

`ANTHROPIC_API_KEY` ya no hace falta.

## 2. Conectar el CRM a Claude

En claude.ai → Ajustes → Conectores → Añadir conector personalizado:

- Nombre: **CRM Mrs. Pink** (exactamente así: la Oficina lo busca por este nombre)
- URL: `https://mrs-pink-crm.vercel.app/api/mcp/<MCP_SECRET>`

Herramientas: `get_leads`, `get_client_metrics`, `get_revisiones`, `save_revision`, `list_records`, `get_record`, `save_record`, `delete_record`.
`get_revisiones` trae los comentarios de clientes en sus entregables que todavía no se han respondido.
`save_revision` responde (o marca una nueva versión) en el entregable del portal.
La URL lleva la clave: no la compartas. Si se filtra, cambia `MCP_SECRET` en Vercel y vuelve a añadir el conector.

## Formularios instantáneos de Meta (Lead Ads)

Conexión directa con Meta, sin Make ni Zapier (`lib/meta-leads.ts`). Se activa en Oficina → Ajustes → Formularios de Meta → «Conectar formularios»:
apunta los avisos `leadgen` de la app de Meta a `/api/webhooks/meta-leads` e instala la app en la página.

- **Credenciales:** la app y el token de la conexión MCP de Meta de la agencia. Lo que falte se escribe ahí mismo: ID, clave secreta y un token
  con `leads_retrieval`, `pages_show_list`, `pages_read_engagement`, `pages_manage_metadata` y `pages_manage_ads`. No hacen falta variables en Vercel.
- **Cada lead** entra como contacto (fuente «Meta Ads», `campana` y `metaLead` con conjunto, anuncio y formulario), con su oportunidad en «Lead»
  y su tarjeta en Leads de la Oficina. Si el email ya existe, se actualiza ese contacto y conserva su fuente original.
- **Si algo falla,** el servidor responde 500 para que Meta reintente y se avisa en Leads y en Ajustes. «Traer los que falten» recupera los de los últimos 30 días.

## 3. Formularios de las landings

Al enviar el formulario de cualificación y elegir hora, la web hace:

```js
fetch("https://mrs-pink-crm.vercel.app/api/webhooks/lead", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    nombre, email, tel, empresa, web,
    landing: location.pathname,            // p. ej. /el-desayuno o /agencia-marketing-clinicas
    respuestas: { "¿Tienes ya un negocio o una marca personal?": r1, "…": r2, "…": r3 },
    cita: "2026-12-21T10:00",              // día y hora elegidos
    website: ""                            // campo trampa oculto: déjalo vacío
  })
});
```

No hace falta token desde las webs de `LEAD_ORIGINS`. El lead entra en la subcuenta de la agencia y,
si trae `cita`, se crea la oportunidad «El Desayuno reservado».
