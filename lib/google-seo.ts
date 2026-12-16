const TOKEN_URL = "https://oauth2.googleapis.com/token";

let cachedToken: { token: string; exp: number } | null = null;

async function getAccessToken(): Promise<string> {
  if (cachedToken && cachedToken.exp > Date.now() + 30_000) return cachedToken.token;
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!,
      client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET!,
      refresh_token: process.env.GOOGLE_OAUTH_REFRESH_TOKEN!,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) throw new Error("No se pudo renovar el acceso a Google (" + res.status + ").");
  const json = await res.json();
  cachedToken = { token: json.access_token, exp: Date.now() + json.expires_in * 1000 };
  return cachedToken.token;
}

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

type GscRow = { keys?: string[]; clicks: number; impressions: number; ctr: number; position: number };

async function gscQuery(token: string, siteUrl: string, body: Record<string, unknown>): Promise<{ rows?: GscRow[] }> {
  const res = await fetch(
    `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  if (!res.ok) throw new Error("Search Console: " + (await res.text()));
  return res.json();
}

type Ga4Report = { rows?: { dimensionValues?: { value: string }[]; metricValues: { value: string }[] }[] };

async function ga4Query(token: string, propertyId: string, body: Record<string, unknown>): Promise<Ga4Report> {
  const res = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${propertyId}:runReport`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error("Analytics: " + (await res.text()));
  return res.json();
}

export async function fetchSeoData() {
  const token = await getAccessToken();
  const siteUrl = process.env.GSC_SITE_URL!;
  const propertyId = process.env.GA4_PROPERTY_ID!;

  // Search Console tarda ~2-3 días en consolidar los datos más recientes.
  const end = new Date();
  end.setDate(end.getDate() - 3);
  const start = new Date(end);
  start.setDate(start.getDate() - 27);
  const prevEnd = new Date(start);
  prevEnd.setDate(prevEnd.getDate() - 1);
  const prevStart = new Date(prevEnd);
  prevStart.setDate(prevStart.getDate() - 27);

  const range = { startDate: ymd(start), endDate: ymd(end) };
  const prevRange = { startDate: ymd(prevStart), endDate: ymd(prevEnd) };

  // GA4 es prácticamente en tiempo real (a diferencia de Search Console, que
  // tarda ~2-3 días en consolidar), así que su ventana no lleva ese retraso.
  const ga4End = new Date();
  const ga4Start = new Date(ga4End);
  ga4Start.setDate(ga4Start.getDate() - 27);
  const ga4PrevEnd = new Date(ga4Start);
  ga4PrevEnd.setDate(ga4PrevEnd.getDate() - 1);
  const ga4PrevStart = new Date(ga4PrevEnd);
  ga4PrevStart.setDate(ga4PrevStart.getDate() - 27);

  const ga4Range = { startDate: ymd(ga4Start), endDate: ymd(ga4End) };
  const ga4PrevRange = { startDate: ymd(ga4PrevStart), endDate: ymd(ga4PrevEnd) };

  const [totals, totalsPrev, byQuery, byPage, byDate, ga4Cur, ga4Prev, ga4Channels, ga4Landing, ga4ByDate] =
    await Promise.all([
      gscQuery(token, siteUrl, range),
      gscQuery(token, siteUrl, prevRange),
      gscQuery(token, siteUrl, { ...range, dimensions: ["query"], rowLimit: 10 }),
      gscQuery(token, siteUrl, { ...range, dimensions: ["page"], rowLimit: 10 }),
      gscQuery(token, siteUrl, { ...range, dimensions: ["date"], rowLimit: 100 }),
      ga4Query(token, propertyId, {
        dateRanges: [ga4Range],
        metrics: [{ name: "sessions" }, { name: "activeUsers" }, { name: "conversions" }],
      }),
      ga4Query(token, propertyId, {
        dateRanges: [ga4PrevRange],
        metrics: [{ name: "sessions" }, { name: "activeUsers" }, { name: "conversions" }],
      }),
      ga4Query(token, propertyId, {
        dateRanges: [ga4Range],
        dimensions: [{ name: "sessionDefaultChannelGroup" }],
        metrics: [{ name: "sessions" }],
        orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
      }),
      ga4Query(token, propertyId, {
        dateRanges: [ga4Range],
        dimensions: [{ name: "landingPagePlusQueryString" }],
        metrics: [{ name: "sessions" }],
        dimensionFilter: {
          filter: { fieldName: "sessionDefaultChannelGroup", stringFilter: { value: "Organic Search" } },
        },
        orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
        limit: 10,
      }),
      ga4Query(token, propertyId, {
        dateRanges: [ga4Range],
        dimensions: [{ name: "date" }],
        metrics: [{ name: "sessions" }],
        orderBys: [{ dimension: { dimensionName: "date" } }],
      }),
    ]);

  const row0 = (j: { rows?: GscRow[] }): GscRow =>
    (j.rows && j.rows[0]) || { clicks: 0, impressions: 0, ctr: 0, position: 0 };
  const cur = row0(totals);
  const prev = row0(totalsPrev);

  const dateRows = (byDate.rows || []).slice().sort((a, b) => (a.keys?.[0] || "").localeCompare(b.keys?.[0] || ""));
  const dailyClicks = dateRows.map((r) => r.clicks);
  const dailyImpressions = dateRows.map((r) => r.impressions);
  const ga4DateRows = (ga4ByDate.rows || [])
    .slice()
    .sort((a, b) => (a.dimensionValues?.[0]?.value || "").localeCompare(b.dimensionValues?.[0]?.value || ""));
  const dailySessions = ga4DateRows.map((r) => +(r.metricValues[0]?.value || 0));

  const ga4Metrics = (r: Ga4Report) => {
    const v = r.rows && r.rows[0] ? r.rows[0].metricValues : [];
    return {
      sessions: +(v[0]?.value || 0),
      users: +(v[1]?.value || 0),
      conversions: +(v[2]?.value || 0),
    };
  };
  const curGa4 = ga4Metrics(ga4Cur);
  const prevGa4 = ga4Metrics(ga4Prev);
  const channels = (ga4Channels.rows || []).map((r) => ({
    channel: r.dimensionValues?.[0]?.value || "Sin canal",
    sessions: +(r.metricValues[0]?.value || 0),
  }));
  const organicSessions = channels.find((c) => c.channel === "Organic Search")?.sessions || 0;

  return {
    period: { start: range.startDate, end: range.endDate },
    gsc: {
      clicks: cur.clicks,
      clicksPrev: prev.clicks,
      impressions: cur.impressions,
      impressionsPrev: prev.impressions,
      ctr: cur.ctr,
      ctrPrev: prev.ctr,
      position: cur.position,
      positionPrev: prev.position,
      dailyClicks,
      dailyImpressions,
      topQueries: (byQuery.rows || []).map((r) => ({
        query: r.keys?.[0] || "",
        clicks: r.clicks,
        impressions: r.impressions,
        ctr: r.ctr,
        position: r.position,
      })),
      topPages: (byPage.rows || []).map((r) => ({
        page: r.keys?.[0] || "",
        clicks: r.clicks,
        impressions: r.impressions,
        ctr: r.ctr,
        position: r.position,
      })),
    },
    ga4: {
      sessions: curGa4.sessions,
      sessionsPrev: prevGa4.sessions,
      users: curGa4.users,
      usersPrev: prevGa4.users,
      conversions: curGa4.conversions,
      conversionsPrev: prevGa4.conversions,
      organicSessions,
      dailySessions,
      channels,
      topLandingPages: (ga4Landing.rows || []).map((r) => ({
        page: r.dimensionValues?.[0]?.value || "",
        sessions: +(r.metricValues[0]?.value || 0),
      })),
    },
  };
}
