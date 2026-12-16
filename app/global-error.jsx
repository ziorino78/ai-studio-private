"use client";

import { useEffect } from "react";

export default function GlobalError({ error, reset }) {
  useEffect(() => {
    console.error("AI Studio root error:", error);
  }, [error]);

  return (
    <html lang="it">
      <body style={{ margin: 0, minHeight: "100vh", background: "#0b0c10", color: "#f4f2fb", fontFamily: "system-ui, sans-serif" }}>
        <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}>
          <section style={{ width: "min(520px, 100%)", padding: 28, border: "1px solid #393344", borderRadius: 18, background: "#15151e", boxShadow: "0 24px 80px #0008" }}>
            <div style={{ color: "#b49aff", fontSize: 12, fontWeight: 800, letterSpacing: 2 }}>AI STUDIO PRIVATE</div>
            <h1 style={{ margin: "14px 0 8px", fontSize: 25 }}>Caricamento non riuscito</h1>
            <p style={{ color: "#aaa8b8", lineHeight: 1.6 }}>Un errore ha impedito l'avvio dell'app. Riprova a caricare la schermata.</p>
            <button onClick={() => reset()} style={{ marginTop: 12, border: 0, borderRadius: 9, padding: "11px 17px", background: "#8b69f5", color: "white", fontWeight: 700, cursor: "pointer" }}>Riprova</button>
            {error?.digest ? <p style={{ marginTop: 18, color: "#777486", fontSize: 11 }}>Codice diagnostico: {error.digest}</p> : null}
          </section>
        </main>
      </body>
    </html>
  );
}
