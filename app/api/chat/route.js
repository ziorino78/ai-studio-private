export const runtime = "nodejs";
export const maxDuration = 300;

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
  const MAX_SAVED_HTML_CHARS = 180000;
  const previous = typeof body.continuationText === "string" ? body.continuationText.slice(0, MAX_SAVED_HTML_CHARS) : "";
  const isFinalize = body.mode === "finalize";
  const currentHtml = isFinalize ? previous : (typeof body.currentHtml === "string" ? body.currentHtml.slice(0, MAX_SAVED_HTML_CHARS) : "");
  const apiKey = process.env.OPENROUTER_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event, data) => controller.enqueue(encoder.encode("event: " + event + "\ndata: " + JSON.stringify(data) + "\n\n"));
      try {
        if (!apiKey && !geminiKey) throw new Error("Configura GEMINI_API_KEY oppure OPENROUTER_API_KEY nelle variabili Vercel.");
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
          "Non ridurre il progetto a una pagina generica: conserva tutte le sezioni richieste.",
          "Sei responsabile dell'intero risultato: progettazione, generazione, completamento e controllo. Non delegare la qualità a un altro modello e non considerare finito un sito solo perché i tag HTML sono chiusi.",
          "Prima di restituire il documento, esegui una revisione tecnica ragionata: controlla coerenza tra ID e link interni, menu desktop e mobile, eventi dei pulsanti, form, navigazione, responsive, immagini, accessibilità, errori JavaScript evidenti, elementi mancanti e requisiti espliciti dell'utente. Correggi direttamente ogni problema trovato.",
          ...(isFinalize ? ["FASE DI CONTROLLO E RIPARAZIONE: sei il revisore più potente ancora disponibile. Esamina l'intero sito ricevuto rispetto alla richiesta originale, individua difetti funzionali e visivi, correggili e restituisci da zero l'INTERO HTML aggiornato. Non limitarti a dire che è corretto, non restituire patch o spiegazioni. Controlla ogni sezione richiesta, link, menu, pulsante, form, interazione, versione mobile, immagini e JavaScript. Se un elemento è assente o non funzionante, implementalo prima di consegnare."] : [])
        ].join("\n");

        const isContinuation = Boolean(previous);
        send("status", {
          label: isContinuation ? "Completamento del sito" : "Generazione avviata",
          detail: isContinuation ? "Sto completando una parte alla volta: il lavoro già generato viene conservato." : "Avvio un unico motore AI per l’intero sito. Se serve più spazio, continuerà automaticamente in blocchi senza cambiare modello.",
          phase: "active"
        });

        const conversation = isFinalize
          ? [...safeMessages, { role: "user", content: "Esegui ora la revisione finale. Riscrivi e restituisci l'intero HTML completo e corretto, non solo le modifiche." }]
          : isContinuation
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

        // Gemini 3.8 Flash è il motore principale per generazione, continuazioni e revisione.
        // Se non è disponibile o non restituisce testo, usa automaticamente i fallback gratuiti.
        const providers = [];
        if (geminiKey) providers.push({ name: isFinalize ? "Gemini 3.8 Flash · verifica finale" : "Gemini 3.8 Flash", kind: "gemini", model: "gemini-3.8-flash", timeoutMs: 180000, thinkingLevel: "high" });
        if (geminiKey) providers.push({ name: isFinalize ? "Gemini 3.5 Flash-Lite · verifica finale" : "Gemini 3.5 Flash-Lite", kind: "gemini", model: "gemini-3.5-flash-lite", timeoutMs: 45000, thinkingLevel: "medium" });
        if (apiKey) providers.push({ name: isFinalize ? "OpenRouter · verifica finale" : "OpenRouter", kind: "openrouter", timeoutMs: 240000 });
        if (!providers.length) throw new Error("Configura GEMINI_API_KEY oppure OPENROUTER_API_KEY nelle variabili Vercel.");

        for (const provider of providers) {
          const providerStartLength = deltaText.length;
          // Se un provider va in timeout dopo aver prodotto testo, il successivo
          // riprende dal frammento conservato invece di ricominciare da zero.
          const activeConversation = deltaText.trim() && !isFinalize
            ? [...safeMessages, { role: "assistant", content: (previous + deltaText).slice(0, MAX_SAVED_HTML_CHARS) }, { role: "user", content: "Gemini 3.8 Flash si è interrotto. Continua ESATTAMENTE dal punto in cui termina il codice qui sopra. Restituisci solo il seguito, senza ripetere il codice già presente. Completa l'intero HTML." }]
            : conversation;
          send("status", {
            label: "Avvio " + provider.name,
            detail: isFinalize ? "Verifica finale: il modello più potente ancora disponibile rilegge e riscrive l'intero sito. Se non risponde, provo automaticamente il successivo." : provider.model === "gemini-3.8-flash" ? "Motore principale con ragionamento HIGH e fino a 38 secondi per questa fase. Lo stesso modello continua automaticamente fino al completamento." : "Il motore principale non è disponibile: provo automaticamente questa alternativa gratuita.",
            phase: "active"
          });
          try {
            let upstream;
            if (provider.kind === "gemini") {
              const contents = activeConversation.map(m => ({
                role: m.role === "assistant" ? "model" : "user",
                parts: [{ text: m.content }]
              }));
              upstream = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + provider.model + ":streamGenerateContent?alt=sse&key=" + encodeURIComponent(geminiKey), {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                signal: AbortSignal.timeout(provider.timeoutMs),
                body: JSON.stringify({
                  systemInstruction: { parts: [{ text: systemPrompt + (currentHtml ? "\n\nCODICE ATTUALE DA MODIFICARE:\n" + currentHtml : "\n\nCrea un progetto nuovo.") }] },
                  contents,
                  generationConfig: { temperature: 0.25, maxOutputTokens: 16000, thinkingConfig: { thinkingLevel: provider.thinkingLevel } }
                })
              });
            } else {
              upstream = await fetch("https://openrouter.ai/api/v1/chat/completions", {
                method: "POST",
                headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json", "X-Title": "AI Studio Private" },
                signal: AbortSignal.timeout(provider.timeoutMs),
                body: JSON.stringify({
                  model: "openrouter/free",
                  provider: { sort: "throughput", allow_fallbacks: true },
                  stream: true,
                  temperature: 0.25,
                  max_tokens: 12000,
                  messages: [
                    { role: "system", content: systemPrompt + (currentHtml ? "\n\nCODICE ATTUALE DA MODIFICARE:\n" + currentHtml : "\n\nCrea un progetto nuovo.") },
                    ...activeConversation
                  ]
                })
              });
            }

            if (!upstream.ok) {
              const raw = await upstream.text();
              let message = raw;
              try { message = JSON.parse(raw)?.error?.message || JSON.parse(raw)?.message || raw; } catch {}
              throw new Error(provider.name + " HTTP " + upstream.status + ": " + String(message).slice(0, 350));
            }
            if (!upstream.body) throw new Error(provider.name + " non ha restituito uno stream leggibile.");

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
                let packet;
                try { packet = JSON.parse(data); } catch { continue; }

                let incomingText = "";
                if (provider.kind === "gemini") {
                  const candidate = packet?.candidates?.[0];
                  if (candidate?.finishReason) finishReason = candidate.finishReason;
                  incomingText = (candidate?.content?.parts || []).filter(part => !part?.thought).map(part => part?.text || "").join("");
                  if (packet?.error) throw new Error(packet.error.message || JSON.stringify(packet.error));
                } else {
                  const streamError = packet?.error || packet?.choices?.[0]?.error;
                  if (streamError) {
                    const detail = typeof streamError === "string" ? streamError : (streamError.message || JSON.stringify(streamError));
                    throw new Error(detail);
                  }
                  const choice = packet?.choices?.[0];
                  if (choice?.finish_reason) finishReason = choice.finish_reason;
                  if (finishReason === "error") throw new Error("OpenRouter ha interrotto la generazione.");
                  const delta = choice?.delta?.content;
                  if (typeof delta === "string") incomingText = delta;
                  else if (Array.isArray(delta)) incomingText = delta.map(x => x?.text || "").join("");
                }

                if (incomingText) {
                  deltaText += incomingText;
                  // In verifica finale non inviare frammenti di un revisore fallito:
                  // il frontend deve ricevere soltanto il documento completo del modello che supera il controllo.
                  if (!isFinalize) send("chunk", { text: incomingText });
                }
                if (Date.now() - lastProgressAt > 1800) {
                  send("status", {
                    label: "Sto scrivendo il sito",
                    detail: "Motore: " + provider.name + " · " + (previous.length + deltaText.length).toLocaleString("it-IT") + " caratteri ricevuti.",
                    phase: "active"
                  });
                  lastProgressAt = Date.now();
                }
              }
            }
            // Alcuni provider chiudono lo stream senza newline finale:
            // recupera l'ultimo evento SSE rimasto nel buffer, altrimenti gli ultimi
            // caratteri del sito possono andare persi e la risposta sembra vuota.
            if (buffer.trim()) {
              for (const trailingLine of buffer.split("\n")) {
                if (!trailingLine.startsWith("data:")) continue;
                const trailingData = trailingLine.slice(5).trim();
                if (!trailingData || trailingData === "[DONE]") continue;
                let trailingPacket;
                try { trailingPacket = JSON.parse(trailingData); } catch { continue; }
                let trailingText = "";
                if (provider.kind === "gemini") {
                  const trailingCandidate = trailingPacket?.candidates?.[0];
                  if (trailingCandidate?.finishReason) finishReason = trailingCandidate.finishReason;
                  trailingText = (trailingCandidate?.content?.parts || []).filter(part => !part?.thought).map(part => part?.text || "").join("");
                  if (trailingPacket?.error) throw new Error(trailingPacket.error.message || JSON.stringify(trailingPacket.error));
                } else {
                  const trailingError = trailingPacket?.error || trailingPacket?.choices?.[0]?.error;
                  if (trailingError) throw new Error(typeof trailingError === "string" ? trailingError : (trailingError.message || JSON.stringify(trailingError)));
                  const trailingChoice = trailingPacket?.choices?.[0];
                  if (trailingChoice?.finish_reason) finishReason = trailingChoice.finish_reason;
                  const trailingDelta = trailingChoice?.delta?.content;
                  if (typeof trailingDelta === "string") trailingText = trailingDelta;
                  else if (Array.isArray(trailingDelta)) trailingText = trailingDelta.map(item => item?.text || "").join("");
                }
                if (trailingText) {
                  deltaText += trailingText;
                  if (!isFinalize) send("chunk", { text: trailingText });
                }
              }
            }
            if (isFinalize) {
              const reviewedHtml = extractHtml(deltaText);
              if (reviewedHtml && isCompleteHtml(reviewedHtml)) {
                send("chunk", { text: deltaText });
              } else {
                lastProviderError = provider.name + " non ha restituito un HTML completo e valido.";
                deltaText = "";
                finishReason = "";
                continue;
              }
            }
            if (deltaText.length === providerStartLength) {
              lastProviderError = provider.name + " non ha restituito nuovi caratteri.";
              continue;
            }
            // Questo provider ha prodotto nuovi caratteri: il client li ha già
            // ricevuti in streaming e li conserva anche se la risposta è parziale.
            timedOut = false;
            break;
          } catch (providerError) {
            lastProviderError = provider.name + ": " + (providerError?.message || "errore durante la generazione");
            timedOut = providerError?.name === "TimeoutError" || /timeout|timed out|aborted/i.test(lastProviderError);
            if (isFinalize) {
              deltaText = "";
              finishReason = "";
              continue;
            }
            // Se il modello ha già scritto contenuto, non cambiare IA a metà sito:
            // restituisci il frammento salvato e lascia che la richiesta successiva
            // riprenda con lo stesso modello assegnato dal frontend.
            if (deltaText.length > providerStartLength) break;
            // Il fallback entra in gioco solo se il modello non ha prodotto testo.
            continue;
          }
        }

        if (!deltaText.trim()) {
          // La revisione AI è un controllo aggiuntivo, non deve mai cancellare
          // né bloccare un sito già completo. Se tutti i revisori vanno in timeout,
          // conserva il documento originale e applica il controllo strutturale locale.
          if (isFinalize && isCompleteHtml(currentHtml)) {
            deltaText = currentHtml;
            timedOut = false;
            finishReason = "LOCAL_HTML_VALIDATION_FALLBACK";
            send("status", {
              label: "Verifica AI non disponibile · controllo locale completato",
              detail: "I modelli di revisione non hanno risposto. Il sito HTML completo è stato conservato e supera il controllo strutturale: non viene perso né bloccato.",
              phase: "active"
            });
          } else {
            throw new Error("Nessun motore AI ha restituito codice. " + String(lastProviderError || "Risposta vuota").slice(0, 500));
          }
        }

        const fullReply = isFinalize ? deltaText : previous + deltaText;
        const html = extractHtml(fullReply);
        const complete = html ? isCompleteHtml(html) : false;
        const partial = timedOut || finishReason === "MAX_TOKENS" || finishReason === "MAX_OUTPUT_TOKENS" || !complete;

        send("complete", {
          reply: fullReply,
          html: complete && html ? html : "",
          partial,
          deltaLength: deltaText.length,
          finishReason
        });
      } catch (error) {
        const message = error?.name === "TimeoutError"
          ? "Il motore AI gratuito non ha risposto entro il tempo disponibile. Il codice già ricevuto viene conservato: riprova per continuare."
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
