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
          "Crea controlli funzionanti, HTML semantico, accessibile, responsive, meta viewport, title e descrizione SEO. Evita pulsanti decorativi e href vuoti.",
          "Il progetto è un singolo file HTML autonomo con CSS e JavaScript inline, pronto per iframe. Mantieni le funzionalità esistenti e modifica il codice attuale senza ripartire da zero."
        ].join("\n");

        let reply = "";
        for (let attempt=0; attempt<2 && !reply.trim(); attempt++) {
          send("status", {label:attempt ? "Nuovo tentativo con modello gratuito" : "Generazione in corso",detail:attempt ? "Riprovo con parametri più leggeri." : "Il modello gratuito sta generando la risposta. Riceverai aggiornamenti durante il processo.",phase:"active"});
          const upstream = await fetch("https://openrouter.ai/api/v1/chat/completions", {
            method:"POST",
            headers:{Authorization:"Bearer "+apiKey,"Content-Type":"application/json","X-Title":"AI Studio Private"},
            signal:AbortSignal.timeout(120000),
            body:JSON.stringify({
              model:"openrouter/free",provider:{sort:"throughput",allow_fallbacks:true},stream:true,
              temperature:attempt ? 0.4 : 0.7,max_tokens:attempt ? 6000 : 8000,
              messages:[{role:"system",content:systemPrompt+(currentHtml ? "\n\nCODICE HTML ATTUALE:\n"+currentHtml : "\n\nNon esiste ancora un progetto. Crea un sito nuovo.")},...safeMessages,...(attempt ? [{role:"system",content:"Restituisci il documento HTML completo. Non lasciare la risposta vuota."}] : [])]
            })
          });
          if(!upstream.ok) {
            const raw=await upstream.text(); let message=raw;
            try { message=JSON.parse(raw)?.error?.message || raw; } catch {}
            throw new Error(message || "Errore durante la generazione AI.");
          }
          if(!upstream.body) throw new Error("Il provider AI non ha restituito uno stream leggibile.");
          const reader=upstream.body.getReader(); const decoder=new TextDecoder(); let buffer="";
          while(true) {
            const {value,done}=await reader.read(); if(done) break;
            buffer+=decoder.decode(value,{stream:true});
            const lines=buffer.split("\n"); buffer=lines.pop() || "";
            for(const line of lines) {
              if(!line.startsWith("data:")) continue;
              const data=line.slice(5).trim(); if(!data || data==="[DONE]") continue;
              let chunk; try { chunk=JSON.parse(data); } catch { continue; }
              const delta=chunk?.choices?.[0]?.delta?.content;
              if(typeof delta==="string") reply+=delta;
              else if(Array.isArray(delta)) reply+=delta.map(part=>part?.text || "").join("");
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
