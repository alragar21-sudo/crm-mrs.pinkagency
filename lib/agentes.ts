// Equipo de agentes del panel: una por departamento.
export const AGENTES: Record<string, string> = {
  Estrategia: "Olivia",
  "Diseño": "Frida",
  CM: "Lola",
  Ads: "Vera",
  CRM: "Nora",
  Web: "Ada",
  "Reputación": "Greta",
  Contenidos: "Lola",
};

export const nombreAgente = (area: string) => AGENTES[area] ?? "Claude";
