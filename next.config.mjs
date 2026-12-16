/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Prototipo de la plataforma (agencia + portal cliente) con el CRM real dentro.
  async rewrites() {
    return [
      { source: "/plataforma", destination: "/plataforma/index.html" },
      // Páginas de revisión para clientes: /r/<entregable>
      { source: "/r/:id", destination: "/r/index.html" },
    ];
  },
};

export default nextConfig;
