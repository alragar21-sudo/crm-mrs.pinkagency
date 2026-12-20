"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [challenge, setChallenge] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function goAfterLogin(role: string) {
    const next = new URLSearchParams(window.location.search).get("next") || "";
    const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "";
    router.push(role === "cliente" ? "/plataforma" : safeNext || "/crm");
    router.refresh();
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.need2fa) {
        setChallenge(data.challenge);
      } else if (res.ok) {
        goAfterLogin(data.role);
      } else {
        setError(data.error || "No se ha podido iniciar sesión.");
      }
    } catch {
      setError("Error de conexión. Prueba otra vez.");
    } finally {
      setLoading(false);
    }
  }

  async function onVerify(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/2fa/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challenge, code }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) goAfterLogin(data.role);
      else setError(data.error || "Código no válido.");
    } catch {
      setError("Error de conexión. Prueba otra vez.");
    } finally {
      setLoading(false);
    }
  }

  if (challenge) {
    return (
      <main style={styles.page}>
        <form onSubmit={onVerify} style={styles.card}>
          <div style={styles.wordmark}>Mrs. Pink</div>
          <h1 style={styles.title}>Verificación en dos pasos</h1>
          <label style={styles.label}>
            Código de tu app de autenticación
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]{6}"
              autoComplete="one-time-code"
              placeholder="000000"
              required
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value)}
              style={styles.input}
            />
          </label>
          {error ? <p style={styles.error}>{error}</p> : null}
          <button type="submit" disabled={loading} style={styles.button}>
            {loading ? "Comprobando…" : "Entrar"}
          </button>
        </form>
      </main>
    );
  }

  return (
    <main style={styles.page}>
      <form onSubmit={onSubmit} style={styles.card}>
        <div style={styles.wordmark}>Mrs. Pink</div>
        <h1 style={styles.title}>Entra en el CRM</h1>
        <label style={styles.label}>
          Email
          <input
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            style={styles.input}
          />
        </label>
        <label style={styles.label}>
          Contraseña
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={styles.input}
          />
        </label>
        {error ? <p style={styles.error}>{error}</p> : null}
        <button type="submit" disabled={loading} style={styles.button}>
          {loading ? "Entrando…" : "Entrar"}
        </button>
      </form>
    </main>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    display: "grid",
    placeItems: "center",
    background:
      "radial-gradient(120% 80% at 85% 0%, rgba(238,171,197,.28) 0%, rgba(238,171,197,0) 55%), linear-gradient(160deg, #6A1614 0%, #530F0E 45%, #3F0B0A 100%)",
    fontFamily:
      '"Plus Jakarta Sans", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
    padding: 24,
  },
  card: {
    width: "100%",
    maxWidth: 360,
    background: "#FBFAF4",
    color: "#30150E",
    borderRadius: 20,
    padding: "32px 28px",
    display: "flex",
    flexDirection: "column",
    gap: 14,
    boxShadow: "0 24px 60px rgba(0,0,0,.35)",
  },
  wordmark: { color: "#EEABC5", fontWeight: 700, letterSpacing: "-.035em", fontSize: 22 },
  title: { margin: "4px 0 10px", fontSize: 20, fontWeight: 600 },
  label: { display: "flex", flexDirection: "column", gap: 6, fontSize: 13, fontWeight: 500 },
  input: {
    font: "inherit",
    padding: "10px 12px",
    borderRadius: 12,
    border: "1px solid rgba(48,21,14,.22)",
    background: "#fff",
    color: "#30150E",
  },
  error: { color: "#A3271F", fontSize: 13, margin: 0 },
  button: {
    marginTop: 6,
    font: "inherit",
    fontWeight: 600,
    cursor: "pointer",
    padding: "11px 14px",
    borderRadius: 12,
    border: "none",
    background: "linear-gradient(135deg, #F4C2D6 0%, #EEABC5 55%, #E592B3 100%)",
    boxShadow: "0 6px 18px rgba(238,171,197,.35)",
    color: "#530F0E",
  },
};
