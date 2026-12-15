import AgentesShell from "../AgentesShell";

// Demo pública: datos de ejemplo que viven solo en el navegador. Nunca lee ni escribe la base de datos.
export const metadata = { title: "Panel de agentes · Demo · Mrs. Pink" };

export default function AgentesDemoPage() {
  return <AgentesShell live={false} />;
}
