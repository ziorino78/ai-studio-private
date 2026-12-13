
export const runtime = "nodejs";

export async function POST(request) {
  try {
    const apiKey = process.env.OPENROUTER_API_KEY;

    if (!apiKey) {
      return Response.json(
        { error: "Chiave OpenRouter mancante nelle variabili di Vercel." },
        { status: 500 }
      );
    }

    const body = await request.json();
    const messages = Array.isArray(body.messages) ? body.messages : [];

    const safeMessages = messages
      .filter(
        (m) =>
          m &&
          ["user", "assistant"].includes(m.role) &&
          typeof m.content === "string"
      )
      .map(({ role, content }) => ({ role, content }));

    if (!safeMessages.length) {
      return Response.json(
        { error: "Nessun messaggio valido." },
        { status: 400 }
      );
    }

    const response = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "X-Title": "AI Studio Private"
        },
        body: JSON.stringify({
          model: "openrouter/free",
          messages: [
            {
              role: "system",
              content:
                "Sei l'assistente di AI Studio Private. Rispondi in italiano e aiuta l'utente a creare siti web. Quando proponi codice, indica il file in cui inserirlo."
            },
            ...safeMessages
          ]
        })
      }
    );

    const result = await response.json();

    if (!response.ok) {
      return Response.json(
        { error: result?.error?.message || "Errore del servizio AI." },
        { status: response.status }
      );
    }

    const reply = result?.choices?.[0]?.message?.content;

    if (!reply) {
      return Response.json(
        { error: "L'intelligenza artificiale non ha restituito una risposta." },
        { status: 502 }
      );
    }

    return Response.json({ reply });
  } catch (error) {
    console.error(error);

    return Response.json(
      { error: "Errore interno del server." },
      { status: 500 }
    );
  }
}
