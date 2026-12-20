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

Herramientas: `get_leads`, `get_client_metrics`, `get_presupuestos`, `save_presupuesto`, `get_revisiones`, `save_revision`, `aprobar_revision`, `list_records`, `get_record`, `save_record`, `delete_record`.
`get_revisiones` trae los comentarios de clientes en sus entregables que todavía no se han respondido, y los borradores de respuesta que ya están preparados pero sin aprobar.
`save_revision` prepara una respuesta (o marca una nueva versión) en el entregable del portal, pero la deja como borrador: el cliente no la ve hasta que uses `aprobar_revision`. Pide siempre el OK de Alba antes de aprobar.
`save_presupuesto` publica un presupuesto o propuesta en el portal (documento completo en D, formato DSCHEMA); `get_presupuestos` da su estado y comentarios.
La URL lleva la clave: no la compartas. Si se filtra, cambia `MCP_SECRET` en Vercel y vuelve a añadir el conector.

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
