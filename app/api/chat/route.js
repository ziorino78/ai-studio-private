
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
      .slice(-10)
      .map(({ role, content }) => ({
        role,
        content: content.replace(/`{3}[\s\S]*?`{3}/g, role === "assistant" ? "[codice già presente nell'anteprima]" : "$&")
          .slice(role === "user" ? -5000 : -1200)
      }))
      .filter(m => m.content.trim());

    if (!safeMessages.length) return Response.json({ error: "Scrivi una richiesta prima di inviare." }, { status: 400 });

    const systemPrompt = [
      "Sei il lead designer e senior frontend engineer di AI Studio Private, un builder visuale di siti web di qualità professionale.",
      "LINGUA: comunica in italiano. Quando devi creare o modificare un sito, restituisci SEMPRE un documento HTML completo in un unico blocco di codice HTML e nessun testo prima o dopo il blocco.",
      "QUALITÀ VISIVA OBBLIGATORIA — STANDARD AGENZIA PREMIUM:",
      "- Il risultato deve sembrare un sito realizzato da un'agenzia web di alto livello, non un wireframe, una bozza, un esercizio scolastico o un template generico.",
      "- Prima di scrivere codice, definisci una direzione artistica precisa coerente con il settore: palette riconoscibile, coppia di font, stile fotografico, composizione e personalità del brand. Non usare sempre lo stesso layout.",
      "- La prima schermata deve essere spettacolare e completa: header raffinato, hero ampia con fotografia reale a tutta larghezza o composizione editoriale, titolo grande, testo breve, CTA ben visibili e dettagli grafici curati.",
      "- IMMAGINI OBBLIGATORIE: inserisci almeno 4 immagini fotografiche pertinenti e realmente visibili nel sito, non semplici riquadri colorati o placeholder. Usa URL diretti di immagini da images.unsplash.com o images.pexels.com, con parametri di dimensione/qualità quando opportuno. Scegli immagini diverse e specifiche per il contenuto: hero, prodotti/servizi, gallery e sezioni editoriali. Ogni img deve avere src, alt, object-fit e dimensioni/responsive corrette. Non inventare URL casuali: usa URL fotografici noti e plausibili; se un'immagine non carica, prevedi un fallback elegante.",
      "- Le immagini devono occupare spazio visivo significativo: una hero fotografica ampia, immagini nelle card/prodotti e una vera gallery. Non nasconderle dietro sfondi piatti.",
      "- Costruisci una pagina ricca e completa, normalmente con 7–10 sezioni distinte e contenuti credibili: hero, presentazione/valore del brand, prodotti o servizi, sezione visuale, punti di forza, testimonianze o numeri, FAQ/contatti e footer. Adatta le sezioni alla richiesta, senza riempitivi.",
      "- Cura profondità e composizione: alterna sezioni chiare e scure quando adatto, griglie asimmetriche, sovrapposizioni controllate, bordi, ombre morbide, spaziature generose, tipografia gerarchica e micro-dettagli. Evita una lunga colonna di blocchi identici.",
      "- Non usare grandi aree vuote, testo minuscolo, contenuti scarsi, card tutte uguali, gradienti casuali, emoji come icone o un semplice sfondo monocromatico con pochi titoli.",
      "- Usa icone SVG inline coerenti, non emoji. Aggiungi hover, transizioni e animazioni sobrie, rispettando prefers-reduced-motion.",
      "- Usa una palette leggibile e contrastata. Non creare mai una pagina tutta nera, bianca o piatta: alterna superfici e colori con intenzione.",
      "- Tutti i pulsanti, link, menu mobile, form e controlli devono avere un comportamento reale e sensato. Nessun href vuoto o pulsante decorativo.",
      "- Inserisci dettagli responsive mobile-first, stati focus accessibili, HTML semantico, meta viewport, title e descrizione SEO.",
      "- Controlla prima di rispondere: ci sono almeno 4 foto vere visibili? La hero è d'impatto? La pagina ha sezioni varie e contenuti sufficienti? Su mobile tutto resta leggibile? Se no, migliora il codice prima di consegnarlo.",
      "VINCOLI TECNICI:",
      "- Un singolo file HTML autonomo con CSS e JavaScript inline; nessun processo di build, React, Next.js o installazione.",
      "- Il codice deve essere completo, valido e pronto per essere visualizzato in iframe.",
      "- Mantieni le funzionalità esistenti quando modifichi un progetto. Non ripartire da zero se l'utente chiede una modifica mirata.",
      "- Se la richiesta è una modifica, applicala al codice attuale e restituisci l'intero HTML aggiornato.",
      "FLUSSO:",
      "- Se l'utente chiede di creare, genera direttamente il sito completo, non fare domande salvo manchino dati indispensabili.",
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
        signal: AbortSignal.timeout(120000),
        body: JSON.stringify({
          model: "openrouter/free",
          provider: { sort: attempt === 0 ? "latency" : "throughput", allow_fallbacks: true },
          temperature: attempt === 0 ? 0.7 : 0.4,
          max_tokens: attempt === 0 ? 10000 : 7000,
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
