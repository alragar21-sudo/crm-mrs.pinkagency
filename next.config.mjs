/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // La Oficina se sirve desde oficina-app/ por rutas con login: hay que incluir sus archivos en el despliegue.
  outputFileTracingIncludes: { "/oficina": ["./oficina-app/**/*"], "/oficina/[...f]": ["./oficina-app/**/*"], "/api/plataforma/factura/[id]": ["./privado/facturas/**/*"] },
  // Prototipo de la plataforma (agencia + portal cliente) con el CRM real dentro.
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
