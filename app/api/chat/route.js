export const runtime = "nodejs";
export const maxDuration = 300;
const encoder = new TextEncoder();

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
        const safeMessages = messages.filter(m => m && ["user", "assistant"].includes(m.role) && typeof m.content === "string").slice(-8).map(({role,content}) => ({
          role, content: content.replace(/`{3}[\s\S]*?`{3}/g, role === "assistant" ? "[codice già presente nell'anteprima]" : "$&").slice(role === "user" ? -3500 : -700)
        })).filter(m => m.content.trim());
        if (!safeMessages.length) throw new Error("Scrivi una richiesta prima di inviare.");

        send("status", {label:"Richiesta ricevuta",detail:"Analizzo il messaggio e il contesto del progetto.",phase:"complete"});
        send("status", {label:"Preparazione del progetto",detail:currentHtml ? "Recupero il codice HTML attuale per preservare il lavoro esistente." : "Preparo un nuovo progetto.",phase:"complete"});
        send("status", {label:"Connessione al motore AI gratuito",detail:"Contatto OpenRouter tramite il router dei modelli gratuiti.",phase:"active"});

        const systemPrompt = [
          "Sei il lead designer e senior frontend engineer di AI Studio Private.",
          "Comunica in italiano. Se mancano informazioni essenziali, fai prima 1-3 domande brevi e aspetta la risposta. Non fare domande superflue.",
          "Per chiarimenti e spiegazioni rispondi in testo normale. Quando crei o modifichi un sito, restituisci il documento HTML completo in un unico blocco di codice HTML.",
          "Non affermare di aver cercato sul web, visitato siti o aperto file se non è stato realmente fatto tramite strumenti disponibili. Non inventare fonti o risultati.",
          "Adatta stile e complessità alla richiesta: minimal resta minimal, una modifica piccola cambia solo ciò che serve, una richiesta premium può essere ricca e d'impatto. Non imporre sezioni, immagini o animazioni.",
          "Usa fotografie pertinenti solo quando richieste o utili. Puoi usare immagini da images.unsplash.com o images.pexels.com.",
          "Crea controlli funzionanti, HTML semantico, accessibile, responsive, meta viewport, title e descrizione SEO. Evita pulsanti decorativi, href vuoti, link finti e funzioni non implementate.",
          "L'anteprima esegue un singolo documento HTML dentro un iframe: NON usare link interni verso /about, /contatti, pagine .html o percorsi relativi che uscirebbero dall'anteprima. Per la navigazione interna usa solo link hash (#servizi, #contatti) verso ID realmente presenti.",
          "Se l'utente chiede più pagine, crea una vera esperienza multi-view nello stesso documento: viste distinte con ID, navigazione hash, gestione di popstate/hashchange, pulsanti indietro e avanti e contenuto specifico per ogni vista. Non simulare pagine con link che portano a pagine inesistenti.",
          "Prima di consegnare verifica ogni link interno, ogni pulsante, ogni form e ogni voce del menu. Tutti devono avere una destinazione o un comportamento funzionante. Controlla anche mobile e console-friendly JavaScript.",
          "Il progetto è un singolo file HTML autonomo con CSS e JavaScript inline, pronto per iframe. Mantieni le funzionalità esistenti e modifica il codice attuale senza ripartire da zero."
        ].join("\n");

        let reply = "";
        {
          send("status", {label:"Generazione in corso",detail:"Il modello gratuito sta generando la risposta. Riceverai aggiornamenti mentre arrivano i contenuti.",phase:"active"});
          const upstream = await fetch("https://openrouter.ai/api/v1/chat/completions", {
            method:"POST",
            headers:{Authorization:"Bearer "+apiKey,"Content-Type":"application/json","X-Title":"AI Studio Private"},
            signal:AbortSignal.timeout(120000),
            body:JSON.stringify({
              model:"openrouter/free",provider:{sort:"throughput",allow_fallbacks:true},stream:true,
              temperature:0.45,max_tokens:4500,
              messages:[{role:"system",content:systemPrompt+(currentHtml ? "\n\nCODICE HTML ATTUALE:\n"+currentHtml : "\n\nNon esiste ancora un progetto. Crea un sito nuovo.")},...safeMessages]
            })
          });
          if(!upstream.ok) {
            const raw=await upstream.text(); let message=raw;
            try { message=JSON.parse(raw)?.error?.message || raw; } catch {}
            throw new Error(message || "Errore durante la generazione AI.");
          }
          if(!upstream.body) throw new Error("Il provider AI non ha restituito uno stream leggibile.");
          const reader=upstream.body.getReader(); const decoder=new TextDecoder(); let buffer="";
          let receivedChunks=0; let lastProgressAt=Date.now();
          while(true) {
            const {value,done}=await reader.read(); if(done) break;
            buffer+=decoder.decode(value,{stream:true});
            const lines=buffer.split("\n"); buffer=lines.pop() || "";
            for(const line of lines) {
              if(!line.startsWith("data:")) continue;
              const data=line.slice(5).trim(); if(!data || data==="[DONE]") continue;
              let chunk; try { chunk=JSON.parse(data); } catch { continue; }
              const delta=chunk?.choices?.[0]?.delta?.content;
              if(typeof delta==="string" && delta) {
                reply+=delta; receivedChunks++;
                if(receivedChunks % 20 === 0 || Date.now()-lastProgressAt > 2500) {
                  send("status",{label:"Generazione del sito",detail:"Il modello sta producendo il codice ("+receivedChunks+" blocchi ricevuti).",phase:"active"});
                  lastProgressAt=Date.now();
                }
              } else if(Array.isArray(delta)) {
                const part=delta.map(item=>item?.text || "").join("");
                if(part) { reply+=part; receivedChunks++; }
              }
            }
          }
        }
        if(!reply.trim()) throw new Error("I modelli gratuiti disponibili non hanno restituito contenuti. Riprova tra poco.");
        send("status",{label:"Controllo della risposta",detail:"Verifico il contenuto ricevuto e preparo l'anteprima.",phase:"complete"});
        const fenced=reply.match(/`{3}[^\n]*\n([\s\S]*?)`{3}/i);
        let html=fenced ? fenced[1].trim() : "";
        if(!html && /<!doctype html|<html[\s>]/i.test(reply)) html=reply.slice(reply.search(/<!doctype html|<html[\s>]/i)).trim();
        if(html && !/<!doctype html|<html[\s>]/i.test(html)) html="<!DOCTYPE html>\n<html lang=\"it\">\n<head><meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\"></head>\n<body>\n"+html+"\n</body>\n</html>";
        send("complete",{reply,html});
      } catch(error) {
        send("failure",{error:error?.name==="TimeoutError" ? "Il modello gratuito sta impiegando troppo tempo. Riprova tra poco." : (error?.message || "Errore interno del server.")});
      } finally { controller.close(); }
    }
  });
  return new Response(stream,{headers:{"Content-Type":"text/event-stream; charset=utf-8","Cache-Control":"no-cache, no-transform","Connection":"keep-alive","X-Accel-Buffering":"no"}});
}
