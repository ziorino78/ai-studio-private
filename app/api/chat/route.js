export const runtime = "nodejs";
export const maxDuration = 60;

const encoder = new TextEncoder();

function extractHtml(reply) {
  let html = String(reply || "").trim();
  html = html.replace(/^\`{3}(?:html)?\s*/i, "");
  html = html.replace(/\s*\`{3}\s*$/i, "");
  if (!/<!doctype html|<html[\s>]/i.test(html)) return "";
  const start = html.search(/<!doctype html|<html[\s>]/i);
  return html.slice(start).trim();
}

function isCompleteHtml(html) {
  return /<!doctype html/i.test(html) &&
    /<html[\s>]/i.test(html) &&
    /<head[\s>]/i.test(html) && /<\/head>/i.test(html) &&
    /<body[\s>]/i.test(html) && /<\/body>/i.test(html) &&
    /<\/html>/i.test(html);
}

export async function POST(request) {
  const body = await request.json().catch(() => ({}));
  const messages = Array.isArray(body.messages) ? body.messages : [];
  const currentHtml = typeof body.currentHtml === "string" ? body.currentHtml.slice(0, 45000) : "";
  const previous = typeof body.continuationText === "string" ? body.continuationText.slice(-45000) : "";
  const apiKey = process.env.OPENROUTER_API_KEY;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event, data) => controller.enqueue(encoder.encode("event: " + event + "\ndata: " + JSON.stringify(data) + "\n\n"));
      try {
        if (!apiKey) throw new Error("Chiave OpenRouter mancante nelle variabili Vercel.");
        const safeMessages = messages
          .filter(m => m && ["user", "assistant"].includes(m.role) && typeof m.content === "string")
          .slice(-8)
          .map(({ role, content }) => ({ role, content: content.slice(role === "user" ? -3500 : -900) }));
        if (!safeMessages.length) throw new Error("Scrivi una richiesta prima di inviare.");

        const systemPrompt = [
          "Sei il lead designer e senior frontend engineer di AI Studio Private.",
          "Comunica in italiano. Se mancano informazioni essenziali, fai prima domande brevi.",
          "Quando crei o modifichi un sito, restituisci un singolo documento HTML autonomo completo, con CSS e JavaScript inline. Non usare framework o dipendenze di build.",
          "Crea siti professionali, curati, responsive, accessibili e con contenuti realistici. Tutti i link, pulsanti, menu, form e interazioni devono funzionare.",
          "Includi title, meta description, viewport, HTML semantico, stati hover/focus e layout mobile. Non usare link vuoti o segnaposto.",
          "Se richiesto, implementa modifica dei testi e caricamento immagini JPG/PNG direttamente nella pagina usando input file e FileReader.",
          "L'anteprima gira in iframe srcDoc: usa link hash verso ID presenti, non percorsi relativi.",
          "Prima di consegnare controlla la chiusura di ogni elemento e in particolare </style>, </head>, </body>, </html>.",
          "Se la risposta deve essere continuata, il seguito deve iniziare esattamente dopo l'ultimo carattere ricevuto. Non ripetere alcuna parte precedente.",
          "Non ridurre il progetto a una pagina generica: conserva tutte le sezioni richieste."
        ].join("\n");

        const isContinuation = Boolean(previous);
        send("status", {
          label: isContinuation ? "Completamento del sito" : "Generazione avviata",
          detail: isContinuation ? "Sto completando una parte alla volta: il lavoro già generato viene conservato." : "Avvio il motore AI. Le risposte lunghe vengono suddivise in più richieste indipendenti, così ogni richiesta resta sotto il limite di Vercel.",
          phase: "active"
        });

        const conversation = isContinuation
          ? [
              ...safeMessages,
              { role: "assistant", content: previous },
              { role: "user", content: "Continua il documento HTML dal punto esatto in cui si è interrotto. Rispondi SOLO con il testo successivo, senza ripetere nulla e senza markdown. Non riaprire tag già aperti. Se il CSS o un elemento HTML è ancora aperto, continua a completarlo. Chiudi il documento con </body> e </html> solo quando tutto è completo." }
            ]
          : safeMessages;

        let deltaText = "";
        let finishReason = "";
        let lastProviderError = "";
        let timedOut = false;

        // Una singola fase può usare quasi tutto il limite server di 60 secondi.
        // Evitiamo due tentativi brevi che consumano il tempo senza lasciare
        // al modello gratuito abbastanza tempo per iniziare a rispondere.
        // Se arriva testo prima del timeout, lo conserviamo e proseguiamo.
        for (let attempt = 1; attempt <= 1; attempt++) {
          send("status", {
            label: "Contatto il modello AI",
            detail: "Lascio al modello gratuito fino a 52 secondi per iniziare e produrre codice.",
            phase: "active"
          });
          try {
            const upstream = await fetch("https://openrouter.ai/api/v1/chat/completions", {
              method: "POST",
              headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json", "X-Title": "AI Studio Private" },
              signal: AbortSignal.timeout(52000),
              body: JSON.stringify({
                model: "openrouter/free",
                provider: { sort: attempt === 1 ? "throughput" : "price", allow_fallbacks: true },
                stream: true,
                temperature: 0.25,
                max_tokens: 8000,
                messages: [
                  { role: "system", content: systemPrompt + (currentHtml ? "\n\nCODICE ATTUALE DA MODIFICARE:\n" + currentHtml : "\n\nCrea un progetto nuovo.") },
                  ...conversation
                ]
              })
            });

            if (!upstream.ok) {
              const raw = await upstream.text();
              let message = raw;
              try { message = JSON.parse(raw)?.error?.message || raw; } catch {}
              lastProviderError = message || ("Errore provider HTTP " + upstream.status);
              if (attempt < 2 && (upstream.status === 429 || upstream.status >= 500)) continue;
              throw new Error(lastProviderError);
            }
            if (!upstream.body) {
              lastProviderError = "Il provider AI non ha restituito uno stream leggibile.";
              if (attempt < 2) continue;
              throw new Error(lastProviderError);
            }

            const reader = upstream.body.getReader();
            const decoder = new TextDecoder();
            let buffer = "";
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

                // OpenRouter can return HTTP 200 and report provider failures
                // inside the SSE stream. Never silently discard these errors.
                const streamError = chunk?.error || chunk?.choices?.[0]?.error;
                if (streamError) {
                  const detail = typeof streamError === "string"
                    ? streamError
                    : (streamError.message || JSON.stringify(streamError));
                  throw new Error("OpenRouter: " + String(detail).slice(0, 500));
                }

                const choice = chunk?.choices?.[0];
                if (choice?.finish_reason) finishReason = choice.finish_reason;
                if (finishReason === "error") {
                  throw new Error("OpenRouter ha interrotto la generazione (finish_reason: error).");
                }
                const delta = choice?.delta?.content;
                let incomingText = "";
                if (typeof delta === "string") incomingText = delta;
                else if (Array.isArray(delta)) incomingText = delta.map(x => x?.text || "").join("");
                if (incomingText) {
                  deltaText += incomingText;
                  // Invia i caratteri al browser appena arrivano, senza attendere
                  // che il modello termini l'intera fase.
                  send("chunk", { text: incomingText });
                }
                if (Date.now() - lastProgressAt > 2500) {
                  send("status", {
                    label: "Sto scrivendo il sito",
                    detail: "Ricevuti " + (previous.length + deltaText.length).toLocaleString("it-IT") + " caratteri di codice.",
                    phase: "active"
                  });
                  lastProgressAt = Date.now();
                }
              }
            }
            if (deltaText.trim()) break;
            lastProviderError = "Il provider gratuito ha restituito una risposta vuota.";
          } catch (attemptError) {
            lastProviderError = attemptError?.message || "Errore durante la richiesta al modello.";
            if (deltaText.trim()) {
              timedOut = attemptError?.name === "TimeoutError" || /timeout|timed out|aborted/i.test(lastProviderError);
              break;
            }
            if (attempt < 2) continue;
            throw attemptError;
          }
        }

        if (!deltaText.trim()) {
          const detail = String(lastProviderError || "risposta vuota").slice(0, 500);
          throw new Error("OpenRouter non ha restituito codice. Dettaglio: " + detail);
        }

        const fullReply = previous + deltaText;
        const html = extractHtml(fullReply);
        const complete = html ? isCompleteHtml(html) : false;
        const partial = timedOut || !complete;

        send("complete", {
          reply: fullReply,
          html: complete && html ? html : "",
          partial,
          deltaLength: deltaText.length,
          finishReason
        });
      } catch (error) {
        const message = error?.name === "TimeoutError"
          ? "Il modello gratuito non ha prodotto una risposta entro 52 secondi. Il codice già ricevuto viene conservato: riprova per continuare."
          : (error?.message || "Errore interno del server.");
        send("failure", { error: message });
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
