/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // La Oficina se sirve desde oficina-app/ por rutas con login: hay que incluir sus archivos en el despliegue.
  outputFileTracingIncludes: { "/oficina": ["./oficina-app/**/*"], "/oficina/[...f]": ["./oficina-app/**/*"], "/api/plataforma/factura/[id]": ["./privado/facturas/**/*"] },
  // Prototipo de la plataforma (agencia + portal cliente) con el CRM real dentro.
  // Cada cosa en su dominio: el CRM en crm.mrspinkagency.com; la Oficina, el portal y las revisiones en portal.mrspinkagency.com.
  // Solo para páginas que se abren enteras (sec-fetch-dest: document): el CRM metido en el portal (iframe) sigue funcionando.
  async redirects() {
    const doc = { type: "header", key: "sec-fetch-dest", value: "document" };
    return [
      { source: "/crm", has: [{ type: "host", value: "portal.mrspinkagency.com" }, doc], destination: "https://crm.mrspinkagency.com/crm", permanent: false },
      { source: "/crm/:path*", has: [{ type: "host", value: "portal.mrspinkagency.com" }, doc], destination: "https://crm.mrspinkagency.com/crm/:path*", permanent: false },
      ...["/oficina", "/oficina/:path*", "/plataforma", "/r/:id", "/previas/:path*"].map((source) => ({
        source, has: [{ type: "host", value: "crm.mrspinkagency.com" }, doc], destination: "https://portal.mrspinkagency.com" + source, permanent: false,
      })),
    ];
  },
  async rewrites() {
    return [
      { source: "/plataforma", destination: "/plataforma/index.html" },
      // Páginas de revisión para clientes: /r/<entregable>
      { source: "/r/:id", destination: "/r/index.html" },
    ];
  },
  async headers() {
    return [
      // Webs de clientes en revisión: solo se ven desde su portal, nunca en buscadores.
      { source: "/previas/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      {
        source: "/:path*",
        headers: [
          // SAMEORIGIN (no DENY): "Vuestro CRM" del portal mete /crm en un <iframe> del propio dominio.
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
    ];
  },
};

export default nextConfig;
