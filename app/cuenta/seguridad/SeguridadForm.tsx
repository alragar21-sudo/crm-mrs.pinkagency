"use client";

import { useEffect, useState } from "react";

type Setup = { secret: string; otpauth: string };

export default function SeguridadForm({ email }: { email: string }) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch("/api/auth/2fa/status")
      .then((r) => r.json())
      .then((d) => setEnabled(!!d.enabled))
      .catch(() => setEnabled(false));
  }, []);

  async function startSetup() {
    setError("");
    setMsg("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/2fa/setup", { method: "POST" });
      const data = await res.json();
      if (res.ok) setSetup(data);
      else setError(data.error || "No se ha podido generar el código.");
    } finally {
      setLoading(false);
    }
  }

  async function confirmEnable(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/2fa/enable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (res.ok) {
        setEnabled(true);
        setSetup(null);
        setCode("");
        setMsg("Verificación en dos pasos activada.");
      } else setError(data.error || "Código no válido.");
    } finally {
      setLoading(false);
    }
  }

  async function disable(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/2fa/disable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (res.ok) {
        setEnabled(false);
        setCode("");
        setMsg("Verificación en dos pasos desactivada.");
      } else setError(data.error || "Código no válido.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={s.page}>
      <div style={s.card}>
        <div style={s.wordmark}>Mrs. Pink</div>
        <h1 style={s.title}>Seguridad de tu cuenta</h1>
        <p style={s.muted}>{email}</p>

        {enabled === null ? (
          <p style={s.muted}>Cargando…</p>
        ) : enabled && !setup ? (
          <>
            <p>
              <b>Verificación en dos pasos activada.</b> Te pedimos un código de tu app de autenticación cada vez
              que entras.
            </p>
            <form onSubmit={disable} style={s.form}>
              <label style={s.label}>
                Código actual, para desactivarla
                <input
                  style={s.input}
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  placeholder="000000"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  required
                />
              </label>
              <button type="submit" disabled={loading} style={s.buttonDanger}>
                Desactivar
              </button>
            </form>
          </>
        ) : setup ? (
          <>
            <p>
              Escanea esto con tu app de autenticación (Google Authenticator, Authy…) o pega el secreto a mano:
            </p>
            <p style={s.secret}>{setup.secret}</p>
            <a href={setup.otpauth} style={s.link}>
              Abrir en la app de autenticación
            </a>
            <form onSubmit={confirmEnable} style={s.form}>
              <label style={s.label}>
                Código de 6 dígitos
                <input
                  style={s.input}
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  placeholder="000000"
                  autoFocus
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  required
                />
              </label>
              <button type="submit" disabled={loading} style={s.button}>
                Confirmar y activar
              </button>
            </form>
          </>
        ) : (
          <>
            <p>
              Añade un segundo paso al entrar en el CRM, además de la contraseña. Necesitas una app de
              autenticación en el móvil.
            </p>
            <button onClick={startSetup} disabled={loading} style={s.button}>
              Activar verificación en dos pasos
            </button>
          </>
        )}

        {msg ? <p style={s.ok}>{msg}</p> : null}
        {error ? <p style={s.error}>{error}</p> : null}
        <a href="/crm" style={s.back}>
          ← Volver al CRM
        </a>
      </div>
    </main>
  );
}

const s: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    display: "grid",
    placeItems: "center",
    background:
      "radial-gradient(120% 80% at 85% 0%, rgba(238,171,197,.28) 0%, rgba(238,171,197,0) 55%), linear-gradient(160deg, #6A1614 0%, #530F0E 45%, #3F0B0A 100%)",
    fontFamily: '"Plus Jakarta Sans", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
    padding: 24,
  },
  card: {
    width: "100%",
    maxWidth: 420,
    background: "#FBFAF4",
    color: "#30150E",
    borderRadius: 20,
    padding: "32px 28px",
    display: "flex",
    flexDirection: "column",
    gap: 12,
    boxShadow: "0 24px 60px rgba(0,0,0,.35)",
  },
  wordmark: { color: "#EEABC5", fontWeight: 700, letterSpacing: "-.035em", fontSize: 22 },
  title: { margin: "4px 0 2px", fontSize: 20, fontWeight: 600 },
  muted: { color: "#5c4a44", fontSize: 13, margin: 0 },
  form: { display: "flex", flexDirection: "column", gap: 12, marginTop: 4 },
  label: { display: "flex", flexDirection: "column", gap: 6, fontSize: 13, fontWeight: 500 },
  input: { font: "inherit", padding: "10px 12px", borderRadius: 12, border: "1px solid rgba(48,21,14,.22)", background: "#fff", color: "#30150E" },
  secret: { font: "600 15px ui-monospace, monospace", letterSpacing: "1px", background: "#F2EFE4", padding: "10px 12px", borderRadius: 10, wordBreak: "break-all" },
  link: { color: "#530F0E", fontSize: 13, textDecoration: "underline" },
  button: { font: "inherit", fontWeight: 600, cursor: "pointer", padding: "11px 14px", borderRadius: 12, border: "none", background: "linear-gradient(135deg, #F4C2D6 0%, #EEABC5 55%, #E592B3 100%)", color: "#530F0E" },
  buttonDanger: { font: "inherit", fontWeight: 600, cursor: "pointer", padding: "11px 14px", borderRadius: 12, border: "1px solid rgba(163,39,31,.4)", background: "#fff", color: "#A3271F" },
  ok: { color: "#2E7D32", fontSize: 13, margin: 0 },
  error: { color: "#A3271F", fontSize: 13, margin: 0 },
  back: { color: "#530F0E", fontSize: 13, textDecoration: "underline", marginTop: 4 },
};
