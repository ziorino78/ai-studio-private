export const runtime = "nodejs";
export const maxDuration = 300;

const encoder = new TextEncoder();

function extractHtml(reply) {
  const fenced = reply.match(/`{3}[^\n]*\n([\s\S]*?)`{3}/i);
  let html = fenced ? fenced[1].trim() : "";
  if (!html && /<!doctype html|<html[\s>]/i.test(reply)) {
    html = reply.slice(reply.search(/<!doctype html|<html[\s>]/i)).trim();
  }
  if (html && !/<!doctype html|<html[\s>]/i.test(html)) {
    html = "<!DOCTYPE html>\n<html lang=\"it\">\n<head><meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\"></head>\n<body>\n" + html + "\n</body>\n</html>";
  }
  return html;
}

function isCompleteHtml(html) {
  return /<html[\s>]/i.test(html) &&
    /<\/head>/i.test(html) &&
    /<\/body>/i.test(html) &&
    /<\/html>/i.test(html);
}

export async function POST(request) {
  const body = await request.json().catch(() => ({}));
  const messages = Array.isArray(body.messages) ? body.messages : [];
  const currentHtml = typeof body.currentHtml === "string" ? body.currentHtml.slice(0, 45000) : "";
  const apiKey = process.env.OPENROUTER_API_KEY;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event, data) => controller.enqueue(encoder.encode("event: " + event + "\ndata: " + JSON.stringify(data) + "\n\n"));
      try {
        if (!apiKey) throw new Error("Chiave OpenRouter mancante nelle variabili Vercel.");
        const safeMessages = messages
          .filter(m => m && ["user", "assistant"].includes(m.role) && typeof m.content === "string")
          .slice(-8)
          .map(({ role, content }) => ({
            role,
            content: content.replace(/`{3}[\s\S]*?`{3}/g, role === "assistant" ? "[codice già presente nell'anteprima]" : "$&").slice(role === "user" ? -3500 : -700)
          }))
          .filter(m => m.content.trim());
        if (!safeMessages.length) throw new Error("Scrivi una richiesta prima di inviare.");

        send("status", { label: "Richiesta ricevuta", detail: "Analizzo il messaggio e il contesto del progetto.", phase: "complete" });
        send("status", { label: "Preparazione del progetto", detail: currentHtml ? "Recupero il codice HTML attuale per preservare il lavoro esistente." : "Preparo un nuovo progetto.", phase: "complete" });
        send("status", { label: "Connessione al motore AI gratuito", detail: "Contatto OpenRouter tramite il router dei modelli gratuiti.", phase: "active" });

        const systemPrompt = [
          "Sei il lead designer e senior frontend engineer di AI Studio Private.",
          "Comunica in italiano. Se mancano informazioni essenziali, fai prima 1-3 domande brevi e aspetta la risposta.",
          "Quando crei o modifichi un sito, restituisci SEMPRE un documento HTML completo, dall'inizio alla fine, in un unico blocco HTML. Non consegnare mai codice parziale, sezioni isolate, segnaposto o frasi come 'continua'.",
          "Prima di terminare controlla che siano presenti e chiusi DOCTYPE, html, head, body e tutti gli elementi principali. Non interrompere il documento a metà CSS, HTML o JavaScript.",
          "Se il progetto richiesto è ampio, gestisci la lunghezza semplificando il codice e riutilizzando componenti e stili: non eliminare sezioni richieste e non sacrificare la chiusura del documento.",
          "Per chiarimenti e spiegazioni rispondi in testo normale.",
          "Non affermare di aver cercato sul web, visitato siti o aperto file se non è stato realmente fatto tramite strumenti disponibili.",
          "Crea controlli funzionanti, HTML semantico, accessibile, responsive, meta viewport, title e descrizione SEO. Evita pulsanti decorativi, href vuoti, link finti e funzioni non implementate.",
          "Usa fotografie pertinenti quando richieste o utili. Predisponi sempre un modo chiaro per sostituire le immagini con file JPG/PNG caricati dall'utente, usando input type=file e FileReader per l'anteprima locale quando il sito deve essere modificabile direttamente.",
          "L'anteprima esegue un singolo documento HTML dentro un iframe: non usare link interni verso pagine inesistenti o percorsi relativi che uscirebbero dall'anteprima. Usa link hash verso ID realmente presenti.",
          "Se l'utente chiede più pagine, crea viste distinte nello stesso documento con navigazione hash e contenuti specifici.",
          "Prima di consegnare verifica ogni link interno, pulsante, form, voce del menu e comportamento mobile.",
          "Il progetto è un singolo file HTML autonomo con CSS e JavaScript inline. Mantieni le funzionalità esistenti e modifica il codice attuale senza ripartire da zero."
        ].join("\n");

        let reply = "";
        let finishReason = "";
        const maxPasses = 3;
        const generationDeadline = Date.now() + 285000;

        for (let pass = 0; pass < maxPasses; pass++) {
          const continuation = pass > 0 && Boolean(reply.trim());
          const remainingMs = generationDeadline - Date.now();
          if (remainingMs < 8000) throw new Error("Ho raggiunto il limite massimo di 5 minuti del server. Il modello non ha completato il sito in tempo: riprova, oppure chiedi una versione più compatta.");
          send("status", {
            label: continuation ? "Completamento automatico del sito" : (pass > 0 ? "Nuovo tentativo di connessione AI" : "Generazione in corso"),
            detail: continuation
              ? "La prima risposta era incompleta: continuo automaticamente il codice senza perdere le parti già generate."
              : (pass > 0 ? "Il provider gratuito non ha restituito contenuti: riprovo automaticamente con il tempo ancora disponibile." : "Il modello può impiegare fino a quasi 5 minuti, inclusi i passaggi automatici di completamento. Non chiudere questa pagina."),
            phase: "active"
          });

          const conversation = continuation
            ? [
                ...safeMessages,
                { role: "assistant", content: reply },
                { role: "user", content: "Continua ESATTAMENTE dal punto in cui il codice si è interrotto. Restituisci soltanto il seguito del documento HTML, senza ripetere l'inizio e senza spiegazioni. Completa tutti gli elementi, gli stili e gli script e chiudi correttamente </body> e </html>." }
              ]
            : safeMessages;

          const upstream = await fetch("https://openrouter.ai/api/v1/chat/completions", {
            method: "POST",
            headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json", "X-Title": "AI Studio Private" },
            signal: AbortSignal.timeout(Math.max(5000, Math.min(continuation ? 55000 : 165000, remainingMs - 5000))),
            body: JSON.stringify({
              model: "openrouter/free",
              provider: { sort: "throughput", allow_fallbacks: true },
              stream: true,
              temperature: 0.35,
              max_tokens: 8000,
              messages: [
                { role: "system", content: systemPrompt + (currentHtml ? "\n\nCODICE HTML ATTUALE DA MODIFICARE:\n" + currentHtml : "\n\nNon esiste ancora un progetto. Crea un sito nuovo completo.") },
                ...conversation
              ]
            })
          });

          if (!upstream.ok) {
            const raw = await upstream.text();
            let message = raw;
            try { message = JSON.parse(raw)?.error?.message || raw; } catch {}
            throw new Error(message || "Errore durante la generazione AI.");
          }
          if (!upstream.body) throw new Error("Il provider AI non ha restituito uno stream leggibile.");

          const reader = upstream.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          let receivedChunks = 0;
          let lastProgressAt = Date.now();

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() || "";
            for (const line of lines) {
              if (!line.startsWith("data:")) continue;
              const data = line.slice(5).trim();
              if (!data || data === "[DONE]") continue;
              let chunk;
              try { chunk = JSON.parse(data); } catch { continue; }
              const choice = chunk?.choices?.[0];
              if (choice?.finish_reason) finishReason = choice.finish_reason;
              const delta = choice?.delta?.content;
              if (typeof delta === "string" && delta) {
                reply += delta;
                receivedChunks++;
                if (receivedChunks % 20 === 0 || Date.now() - lastProgressAt > 2500) {
                  send("status", { label: "Generazione del sito", detail: "Il modello sta producendo il codice (" + receivedChunks + " blocchi ricevuti).", phase: "active" });
                  lastProgressAt = Date.now();
                }
              } else if (Array.isArray(delta)) {
                const part = delta.map(item => item?.text || "").join("");
                if (part) reply += part;
              }
            }
          }

          if (!reply.trim()) {
            if (pass < maxPasses - 1) {
              await new Promise(resolve => setTimeout(resolve, 1500));
              continue;
            }
            throw new Error("I modelli gratuiti disponibili hanno risposto senza contenuti anche dopo vari tentativi. Può essere un momento di sovraccarico di OpenRouter: riprova tra poco.");
          }
          const htmlSoFar = extractHtml(reply);
          if (!htmlSoFar || isCompleteHtml(htmlSoFar)) break;
          if (pass === maxPasses - 1) {
            throw new Error("Il modello ha prodotto un sito troppo lungo e non è riuscito a completarlo dopo 3 tentativi automatici. Riprova chiedendo di mantenere il sito più compatto.");
          }
          if (finishReason !== "length" && reply.length > 0) {
            // Anche se il provider non segnala il limite, un documento senza chiusura va completato.
          }
        }

        if (!reply.trim()) throw new Error("I modelli gratuiti disponibili non hanno restituito contenuti. Riprova tra poco.");
        const html = extractHtml(reply);
        if (html && !isCompleteHtml(html)) throw new Error("Il codice HTML ricevuto è incompleto: non lo applico all'anteprima per evitare una pagina rotta. Riprova.");
        send("status", { label: "Controllo completato", detail: html ? "Documento HTML completo: pronto per l'anteprima." : "Risposta testuale pronta.", phase: "complete" });
        send("complete", { reply, html });
      } catch (error) {
        send("failure", { error: error?.name === "TimeoutError" ? "Il modello gratuito ha superato il tempo disponibile (fino a circa 5 minuti). Riprova: il server ha mantenuto aperta la richiesta il più a lungo possibile." : (error?.message || "Errore interno del server.") });
      } finally {
        controller.close();
      }
    }
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no"
    }
  });
}
