
export async function POST(request) {
  try {
    const { messages } = await request.json();

    if (!Array.isArray(messages) || messages.length === 0) {
      return Response.json(
        { error: "Nessun messaggio ricevuto" },
        { status: 400 }
      );
    }

    const apiKey = process.env.OPENROUTER_API_KEY;

    if (!apiKey) {
      return Response.json(
        { error: "Chiave AI non configurata su Vercel" },
        { status: 500 }
      );
    }

    const response = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "X-Title": "AI Studio Private"
        },
        body: JSON.stringify({
          model: "openrouter/free",
          messages: [
            {
              role: "system",
              content: "Sei il motore AI di AI Studio Private, un assistente esperto nella creazione di siti web. Aiuta l'utente a progettare e generare codice HTML, CSS e JavaScript."
            },
            ...messages
          ]
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return Response.json(
        { error: data.error?.message || "Errore del servizio AI" },
        { status: response.status }
      );
    }

    return Response.json({
      reply: data.choices?.[0]?.message?.content || "Nessuna risposta AI"
    });

  } catch (error) {
    return Response.json(
      { error: "Errore durante la richiesta AI" },
      { status: 500 }
    );
  }
}
