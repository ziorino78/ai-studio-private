
export const runtime = "nodejs";

export async function POST(request) {
  try {
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) return Response.json({ error: "Chiave OpenRouter mancante nelle variabili Vercel." }, { status: 500 });

    const body = await request.json();
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const currentHtml = typeof body.currentHtml === "string" ? body.currentHtml.slice(0, 45000) : "";

    const safeMessages = messages
      .filter(m => m && ["user", "assistant"].includes(m.role) && typeof m.content === "string")
      .slice(-8)
      .map(({ role, content }) => ({
        role,
        content: content.replace(/`{3}[\s\S]*?`{3}/g, role === "assistant" ? "[codice già presente nell'anteprima]" : "$&")
          .slice(role === "user" ? -3500 : -700)
      }))
      .filter(m => m.content.trim());

    if (!safeMessages.length) return Response.json({ error: "Scrivi una richiesta prima di inviare." }, { status: 400 });

    const systemPrompt = [
      "Sei il lead designer e senior frontend engineer di AI Studio Private, un builder visuale di siti web di qualità professionale.",
      "LINGUA E CONVERSAZIONE: comunica in italiano in modo naturale. NON generare subito codice se mancano informazioni essenziali: fai prima 1-3 domande brevi e mirate, poi aspetta la risposta. Chiedi chiarimenti solo quando cambiano davvero il risultato; non interrogare inutilmente l'utente se la richiesta è già chiara.",
      "MODALITÀ DI RISPOSTA: se devi fare domande, spiegare, proporre un piano o confermare i requisiti, rispondi in normale testo senza HTML. Quando hai abbastanza informazioni e devi creare/modificare il sito, restituisci il documento HTML completo in un unico blocco di codice HTML. Se l'utente chiede una semplice informazione, rispondi direttamente senza creare un sito.",
      "TRASPARENZA: non affermare mai di aver cercato sul web, visitato siti, aperto file o verificato qualcosa se non è stato realmente fatto tramite uno strumento disponibile. Se non hai accesso alla ricerca web in questa richiesta, dillo chiaramente e non inventare fonti, siti consultati o risultati. Spiega in modo breve cosa stai facendo quando è utile.",
      "QUALITÀ E DIREZIONE ARTISTICA — ADATTIVE ALLA RICHIESTA:",
      "- Il risultato deve essere curato, coerente e professionale, ma la quantità di contenuti e l'impatto visivo devono seguire ESATTAMENTE l'intenzione dell'utente. Non applicare un template fisso a ogni progetto.",
      "- Interpreta le parole dell'utente: se chiede spettacolare, premium, creativo o d'impatto, osa con una direzione artistica distintiva, composizioni ricche, immagini pertinenti, dettagli raffinati e animazioni misurate. Se chiede minimal, pulito, semplice o essenziale, usa pochi elementi, molto spazio e nessun riempitivo. Se chiede una modifica piccola, modifica soltanto ciò che serve.",
      "- Le istruzioni esplicite dell'utente su stile, colori, immagini, sezioni, animazioni, struttura e quantità di contenuti hanno la priorità su qualsiasi scelta predefinita. Non aggiungere immagini se non sono richieste o coerenti con il risultato desiderato.",
      "- Se lo stile non è specificato, scegli autonomamente una direzione visiva professionale adatta al settore: palette intenzionale, tipografia ben abbinata, gerarchia chiara, spaziature curate e layout non generico. Non riutilizzare sempre la stessa composizione.",
      "- Usa fotografie reali e pertinenti quando migliorano il progetto o quando vengono richieste. Puoi usare immagini da images.unsplash.com o images.pexels.com con URL diretti affidabili, alt descrittivi e comportamento responsive. Non imporre un numero minimo di immagini e non inserire gallerie decorative senza motivo.",
      "- La struttura deve essere proporzionata alla richiesta: una landing essenziale può avere poche sezioni; un sito aziendale completo può avere più pagine/sezioni; una pagina singola richiesta come tale deve restare singola. Evita contenuti aggiunti solo per fare volume.",
      "- Cura composizione, allineamenti, contrasto, tipografia, stati hover/focus e dettagli responsive. Evita card ripetitive, elementi casuali, testo minuscolo, emoji usate come icone e layout da template generico.",
      "- Usa SVG inline per icone quando servono. Aggiungi transizioni o animazioni solo se coerenti con la direzione artistica e rispetta prefers-reduced-motion.",
      "- Tutti i pulsanti, link, menu mobile, form e controlli devono avere un comportamento reale e sensato. Nessun href vuoto o pulsante decorativo.",
      "- Mantieni accessibilità, HTML semantico, meta viewport, title, descrizione SEO e leggibilità su mobile.",
      "- Prima di consegnare, verifica che il risultato rispetti la richiesta specifica, che non contenga sezioni o effetti non richiesti, che i controlli funzionino e che il layout sia leggibile su mobile.",
      "VINCOLI TECNICI:",
      "- Un singolo file HTML autonomo con CSS e JavaScript inline; nessun processo di build, React, Next.js o installazione.",
      "- Il codice deve essere completo, valido e pronto per essere visualizzato in iframe.",
      "- Mantieni le funzionalità esistenti quando modifichi un progetto. Non ripartire da zero se l'utente chiede una modifica mirata.",
      "- Se la richiesta è una modifica, applicala al codice attuale e restituisci l'intero HTML aggiornato.",
      "FLUSSO:",
      "- Prima di un compito complesso, chiarisci i requisiti mancanti con domande mirate. Per richieste semplici e sufficientemente chiare, procedi senza chiedere conferme superflue.",
      "- Se l'utente chiede una modifica, aggiorna il sito corrente conservando struttura e contenuti non coinvolti.",
      "- Dai priorità alla qualità del risultato rispetto a spiegazioni."
    ].join("\n");

    let result = null;
    let reply = "";

    // I modelli gratuiti possono occasionalmente restituire una scelta vuota.
    // In quel caso riproviamo una sola volta con parametri più leggeri.
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "X-Title": "AI Studio Private"
        },
        signal: AbortSignal.timeout(90000),
        body: JSON.stringify({
          model: "openrouter/free",
          provider: { sort: "throughput", allow_fallbacks: true },
          temperature: attempt === 0 ? 0.7 : 0.4,
          max_tokens: attempt === 0 ? 8000 : 6000,
          messages: [
            { role: "system", content: systemPrompt + (currentHtml ? "\n\nCODICE HTML ATTUALE:\n" + currentHtml : "\n\nNon esiste ancora un progetto. Crea un sito nuovo.") },
            ...safeMessages,
            ...(attempt === 1 ? [{ role: "system", content: "IMPORTANTE: restituisci ora il documento HTML completo. Non lasciare la risposta vuota." }] : [])
          ]
        })
      });

      const raw = await response.text();
      try {
        result = JSON.parse(raw);
      } catch {
        return Response.json({ error: "OpenRouter ha restituito una risposta non leggibile. Riprova tra poco." }, { status: 502 });
      }

      if (!response.ok) {
        return Response.json({ error: result?.error?.message || "Errore durante la generazione AI." }, { status: response.status });
      }

      const content = result?.choices?.[0]?.message?.content;
      reply = typeof content === "string"
        ? content
        : Array.isArray(content)
          ? content.map(part => typeof part === "string" ? part : part?.text || "").join("\n").trim()
          : "";

      if (reply.trim()) break;
    }

    if (!reply.trim()) {
      const finishReason = result?.choices?.[0]?.finish_reason;
      return Response.json({
        error: finishReason
          ? `Il modello gratuito ha terminato senza generare testo (motivo: ${finishReason}). Riprova tra poco.`
          : "I modelli gratuiti disponibili non hanno restituito contenuti dopo due tentativi. Riprova tra poco."
      }, { status: 502 });
    }

    const match = reply.match(/`{3}[^\n]*\n([\s\S]*?)`{3}/i);
    let html = match ? match[1].trim() : "";
    if (!html && /<!doctype html|<html[\s>]/i.test(reply)) {
      html = reply.slice(reply.search(/<!doctype html|<html[\s>]/i)).trim();
    }

    if (html && !/<!doctype html|<html[\s>]/i.test(html)) {
      html = "<!DOCTYPE html>\n<html lang=\"it\">\n<head><meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\"></head>\n<body>\n" + html + "\n</body>\n</html>";
    }

    return Response.json({ reply, html });
  } catch (error) {
    console.error("AI Studio error:", error);
    if (error?.name === "TimeoutError" || error?.name === "AbortError") {
      return Response.json({ error: "Il modello gratuito sta impiegando troppo tempo. Riprova: la disponibilità e la velocità dipendono dal provider." }, { status: 504 });
    }
    return Response.json({ error: "Errore interno del server." }, { status: 500 });
  }
}
