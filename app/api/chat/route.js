
export const runtime = "nodejs";

export async function POST(request) {
  try {
    const apiKey = process.env.OPENROUTER_API_KEY;

    if (!apiKey) {
      return Response.json(
        { error: "Chiave OpenRouter mancante nelle variabili Vercel." },
        { status: 500 }
      );
    }

    const body = await request.json();
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const currentHtml =
      typeof body.currentHtml === "string" ? body.currentHtml : "";

    const safeMessages = messages
      .filter(
        (m) =>
          m &&
          ["user", "assistant"].includes(m.role) &&
          typeof m.content === "string"
      )
      .map(({ role, content }) => ({
        role,
        content: content.slice(0, 20000)
      }));

    if (!safeMessages.length) {
      return Response.json(
        { error: "Nessun messaggio valido." },
        { status: 400 }
      );
    }

    const systemPrompt = `
Sei il motore di AI Studio Private, un generatore professionale di siti web.

OBIETTIVO:
Creare siti web completi, moderni, belli e responsive.

REGOLE:
- Rispondi sempre in italiano.
- Quando l'utente chiede di creare un sito, genera un documento HTML COMPLETO.
- Includi CSS e JavaScript direttamente nello stesso documento.
- Usa un design moderno, professionale e curato.
- Il sito deve funzionare su computer, tablet e smartphone.
- Non usare React, Next.js o librerie che richiedono installazione.
- Puoi usare immagini pubbliche tramite URL HTTPS.
- Crea menu, pulsanti e interazioni funzionanti.
- Non restituire spiegazioni al posto del codice.
- Restituisci il codice dentro un unico blocco \`\`\`html.
- Quando l'utente chiede una modifica, modifica il sito esistente senza ricominciare da zero.
- Conserva tutte le funzionalità già presenti, salvo richiesta diversa.
- Se viene fornito un sito esistente, restituisci sempre il documento HTML completo aggiornato.

${currentHtml ? `
CODICE HTML ATTUALE DA MODIFICARE:
${currentHtml}
` : "Non esiste ancora un sito. Creane uno nuovo."}
`;

    const response = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "X-Title": "AI Studio Private"
        },
        signal: AbortSignal.timeout(285000),
        body: JSON.stringify({
          model: "openrouter/free",
          provider: { sort: "latency" },
          messages: [
            { role: "system", content: systemPrompt },
            ...safeMessages
          ]
        })
      }
    );

    const rawResult = await response.text();
    let result;
    try {
      result = JSON.parse(rawResult);
    } catch {
      return Response.json(
        { error: "Il servizio AI ha restituito una risposta non valida. Riprova tra poco." },
        { status: 502 }
      );
    }

    if (!response.ok) {
      return Response.json(
        {
          error:
            result?.error?.message ||
            "Errore durante la generazione AI."
        },
        { status: response.status }
      );
    }

    const reply = result?.choices?.[0]?.message?.content;

    if (!reply) {
      return Response.json(
        { error: "L'AI non ha restituito una risposta." },
        { status: 502 }
      );
    }

    const match = reply.match(/```(?:html)?\s*([\s\S]*?)```/i);
    const html = match ? match[1].trim() : "";

    return Response.json({
      reply,
      html
    });
  } catch (error) {
    console.error("AI Studio error:", error);

    if (error?.name === "TimeoutError" || error?.name === "AbortError") {
      return Response.json(
        { error: "Il modello AI sta impiegando troppo tempo. Riprova: stiamo selezionando i modelli più veloci disponibili." },
        { status: 504 }
      );
    }

    return Response.json(
      { error: "Errore interno del server." },
      { status: 500 }
    );
  }
}
