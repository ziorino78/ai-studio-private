
"use client";

import { useEffect, useRef, useState } from "react";
import {
  Sparkles, Plus, Settings2, Send, Globe, Code2, Eye,
  Rocket, Copy, Monitor, Smartphone, ChevronDown, PanelLeftClose,
  MessageSquare, FolderOpen, Zap, Check, ExternalLink, RotateCcw
} from "lucide-react";

export default function Home() {
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState([]);
  const [tab, setTab] = useState("Preview");
  const [loading, setLoading] = useState(false);
  const [workStatus, setWorkStatus] = useState("");
  const [workSteps, setWorkSteps] = useState([]);
  const [html, setHtml] = useState("");
  const [device, setDevice] = useState("desktop");
  const [copied, setCopied] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishedUrl, setPublishedUrl] = useState("");
  const [projectName, setProjectName] = useState("Nuovo progetto");
  const [projects, setProjects] = useState([]);
  const [activeProjectId, setActiveProjectId] = useState("");
  const [showProjects, setShowProjects] = useState(false);
  const [saveState, setSaveState] = useState("Caricamento…");
  const [generationProgress, setGenerationProgress] = useState(null);
  const [hydrogenAttemptsLeft, setHydrogenAttemptsLeft] = useState(2);
  const hydratedRef = useRef(false);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    try {
      const rawLibrary = localStorage.getItem("ai-studio-private-projects-v1");
      let library = rawLibrary ? JSON.parse(rawLibrary) : [];
      if (!Array.isArray(library)) library = [];
      if (!library.length) {
        const legacyRaw = localStorage.getItem("ai-studio-private-workspace-v1");
        const legacy = legacyRaw ? JSON.parse(legacyRaw) : null;
        if (legacy && (legacy.html || legacy.messages?.length)) {
          library = [{ id: "project-" + Date.now(), name: legacy.projectName || "Progetto importato", html: legacy.html || "", messages: legacy.messages || [], updatedAt: new Date().toISOString() }];
        }
      }
      if (!library.length) library = [{ id: "project-" + Date.now(), name: "Nuovo progetto", html: "", messages: [], updatedAt: new Date().toISOString() }];
      setProjects(library);
      const active = library[0];
      setActiveProjectId(active.id);
      setMessages(Array.isArray(active.messages) ? active.messages : []);
      setHtml(typeof active.html === "string" ? active.html : "");
      setProjectName(active.name || "Nuovo progetto");
      setGenerationProgress(active.generationProgress || null);
      setHydrogenAttemptsLeft(Number.isInteger(active.generationProgress?.hydrogenAttemptsRemaining) ? active.generationProgress.hydrogenAttemptsRemaining : 2);
    } catch {
      const starter = { id: "project-" + Date.now(), name: "Nuovo progetto", html: "", messages: [], updatedAt: new Date().toISOString() };
      setProjects([starter]); setActiveProjectId(starter.id);
    } finally {
      hydratedRef.current = true;
      setSaveState("Salvato");
    }
  }, []);

  useEffect(() => {
    if (!hydratedRef.current || !activeProjectId) return;
    try {
      setProjects(previous => {
        const current = { id: activeProjectId, name: projectName, html, messages, generationProgress, updatedAt: new Date().toISOString() };
        const exists = previous.some(project => project.id === activeProjectId);
        const next = exists ? previous.map(project => project.id === activeProjectId ? current : project) : [current, ...previous];
        localStorage.setItem("ai-studio-private-projects-v1", JSON.stringify(next));
        setSaveState("Salvato");
        return next;
      });
    } catch {
      setSaveState("Salvataggio non disponibile");
    }
  }, [messages, html, projectName, activeProjectId, generationProgress]);

  function extractHTML(reply) {
    const match = reply.match(/`{3}(?:html)?\s*([\s\S]*?)`{3}/i);
    const candidate = match ? match[1].trim() : reply.trim();
    return /<!doctype html|<html[\s>]/i.test(candidate) ? candidate : "";
  }

  async function sendMessage(resume = false) {
    const saved = resume ? generationProgress : null;
    const text = resume ? (saved?.prompt || "") : prompt.trim();
    if (!text || loading || (resume && !saved)) return;
    const updated = resume
      ? (Array.isArray(saved.messages) ? saved.messages : messages)
      : [...messages, { role: "user", content: text }];
    setMessages(updated);
    if (!resume) setPrompt("");
    setLoading(true);
    let activityLog = [];
    let continuationText = resume ? (saved.continuationText || "") : "";
    let hydrogenAttemptsRemaining = resume && Number.isInteger(saved?.hydrogenAttemptsRemaining) ? saved.hydrogenAttemptsRemaining : 2;
    // Un tentativo Hydrogen identifica un'intera generazione, non una singola
    // richiesta di continuazione: lo stesso modello resta assegnato a tutti i blocchi.
    const useHydrogenForThisJob = hydrogenAttemptsRemaining > 0;
    if (useHydrogenForThisJob) hydrogenAttemptsRemaining -= 1;
    setHydrogenAttemptsLeft(hydrogenAttemptsRemaining);
    const persistProgress = progress => {
      const storedProgress = progress ? { ...progress, hydrogenAttemptsRemaining } : null;
      setGenerationProgress(storedProgress);
      try {
        const raw = localStorage.getItem("ai-studio-private-projects-v1");
        const library = raw ? JSON.parse(raw) : [];
        const next = Array.isArray(library)
          ? library.map(project => project.id === activeProjectId ? { ...project, generationProgress: storedProgress, updatedAt: new Date().toISOString() } : project)
          : [];
        localStorage.setItem("ai-studio-private-projects-v1", JSON.stringify(next));
      } catch {}
    };
    const pushActivity = item => {
      activityLog = [...activityLog.filter(step => step.phase !== "active"), item];
      setWorkSteps(activityLog); setWorkStatus(item.label || "");
    };
    if (!html && projectName === "Nuovo progetto") setProjectName(text.length > 34 ? text.slice(0, 34) + "…" : text);
    try {
      let result = null;
      const maxParts = 24;
      for (let part = 0; part < maxParts; part++) {
        pushActivity({
          label: part === 0 ? (resume ? "Ripresa della generazione" : "Avvio generazione") : "Completamento fase " + (part + 1) + " di " + maxParts,
          detail: part === 0
            ? (continuationText ? "Riparto dal codice salvato: non viene ricominciato da zero." : "La generazione è suddivisa in più fasi.")
            : "Il codice ricevuto viene conservato e il modello continua dal punto raggiunto.",
          phase: "active"
        });
        const allowHydrogen = useHydrogenForThisJob;
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: updated, currentHtml: html, continuationText, allowHydrogen })
        });
        if (!response.ok || !response.body) {
          const raw = await response.text(); let msg = raw;
          try { msg = JSON.parse(raw).error || raw; } catch {}
          throw new Error(msg || "Impossibile avviare la fase di generazione.");
        }
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let phaseResult = null;
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split("\n\n");
          buffer = events.pop() || "";
          for (const rawEvent of events) {
            const lines = rawEvent.split("\n");
            const name = lines.find(line => line.startsWith("event:"))?.slice(6).trim();
            const dataLine = lines.find(line => line.startsWith("data:"))?.slice(5).trim();
            if (!dataLine) continue;
            let payload;
            try { payload = JSON.parse(dataLine); } catch { continue; }
            if (name === "status") pushActivity(payload);
            if (name === "chunk" && typeof payload.text === "string" && payload.text) {
              continuationText += payload.text;
              persistProgress({ prompt: text, continuationText, messages: updated });
              pushActivity({
                label: "Codice ricevuto e salvato",
                detail: "Ricevuti " + continuationText.length.toLocaleString("it-IT") + " caratteri. Puoi riprendere anche dopo un'interruzione.",
                phase: "active"
              });
            }
            if (name === "complete") {
              phaseResult = payload;
              continuationText = payload.reply || continuationText;
              if (continuationText) persistProgress({ prompt: text, continuationText, messages: updated });
            }
            if (name === "failure") throw new Error(payload.error || "Operazione non completata.");
          }
        }
        if (!phaseResult) throw new Error("La connessione è terminata prima della risposta della fase " + (part + 1) + ".");
        result = phaseResult;
        if (phaseResult.partial) {
          continuationText = phaseResult.reply || continuationText;
          if (!continuationText) throw new Error("Il modello non ha restituito codice da continuare.");
          persistProgress({ prompt: text, continuationText, messages: updated });
          continue;
        }
        break;
      }
      // Verifica finale separata dalla generazione: usa Hydrogen se restano tentativi,
      // altrimenti passa direttamente a Gemini 3.8 Flash e ai fallback successivi.
      const candidateForFinal = result?.reply || continuationText;
      if (candidateForFinal) {
        const hydrogenAvailableForReview = hydrogenAttemptsRemaining > 0;
        if (hydrogenAvailableForReview) {
          hydrogenAttemptsRemaining -= 1;
          setHydrogenAttemptsLeft(hydrogenAttemptsRemaining);
        }
        persistProgress({ prompt: text, continuationText: candidateForFinal, messages: updated });
        pushActivity({
          label: hydrogenAvailableForReview ? "Verifica finale con Gemini 4 Hydrogen" : "Verifica finale con Gemini 3.8 Flash",
          detail: hydrogenAvailableForReview
            ? "Hydrogen ha ancora un tentativo: controlla e corregge il sito completo. Se non risponde, il controllo passa automaticamente a Gemini 3.8 Flash."
            : "I tentativi Hydrogen sono esauriti: Gemini 3.8 Flash verifica il sito. Se non risponde, provo Flash-Lite e poi OpenRouter.",
          phase: "active"
        });
        const finalResponse = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "finalize", messages: updated, continuationText: candidateForFinal, allowHydrogen: hydrogenAvailableForReview })
        });
        if (!finalResponse.ok || !finalResponse.body) {
          const raw = await finalResponse.text();
          let message = raw;
          try { message = JSON.parse(raw).error || raw; } catch {}
          throw new Error("Revisione finale non avviata: " + message);
        }
        const finalReader = finalResponse.body.getReader();
        const finalDecoder = new TextDecoder();
        let finalBuffer = "";
        let finalResult = null;
        while (true) {
          const { value, done } = await finalReader.read();
          if (done) break;
          finalBuffer += finalDecoder.decode(value, { stream: true });
          const events = finalBuffer.split("\n\n");
          finalBuffer = events.pop() || "";
          for (const rawEvent of events) {
            const lines = rawEvent.split("\n");
            const name = lines.find(line => line.startsWith("event:"))?.slice(6).trim();
            const dataLine = lines.find(line => line.startsWith("data:"))?.slice(5).trim();
            if (!dataLine) continue;
            let payload;
            try { payload = JSON.parse(dataLine); } catch { continue; }
            if (name === "status") pushActivity(payload);
            if (name === "failure") throw new Error("Nessun modello disponibile è riuscito a completare la verifica finale: " + (payload.error || "errore sconosciuto"));
            if (name === "complete") finalResult = payload;
          }
        }
        if (finalResult?.html && !finalResult.partial) {
          result = finalResult;
          continuationText = finalResult.reply;
          persistProgress(null);
          pushActivity({ label: "Verifica finale superata", detail: "Il modello disponibile ha restituito un documento HTML completo e corretto.", phase: "complete" });
        } else {
          continuationText = candidateForFinal;
          persistProgress({ prompt: text, continuationText, messages: updated });
          throw new Error("Il revisore finale non ha restituito un HTML completo. Il codice precedente è stato conservato: puoi riprovare la revisione.");
        }
      }
      if (!result) throw new Error("Non è stato ricevuto alcun risultato.");
      if (result.partial || (continuationText && !result.html && result.reply === continuationText)) {
        persistProgress({ prompt: text, continuationText, messages: updated });
        throw new Error("La generazione è stata interrotta, ma il codice ricevuto è stato salvato. Premi «Continua generazione» per ripartire da qui.");
      }
      if (result.html) {
        pushActivity({ label: "Controllo completato", detail: "Documento HTML completo: aggiorno l'anteprima.", phase: "complete" });
        setHtml(result.html); setTab("Preview");
        persistProgress(null);
        setMessages([...updated, { role: "assistant", content: html ? "Modifica applicata. L'anteprima è stata aggiornata." : "Il tuo primo sito è pronto. Puoi visualizzarlo qui e chiedermi tutte le modifiche che vuoi.", activity: [...activityLog] }]);
      } else {
        persistProgress(null);
        setMessages([...updated, { role: "assistant", content: result.reply || "Non ho ricevuto un risultato. Riprova con una richiesta più specifica.", activity: [...activityLog] }]);
      }
    } catch (error) {
      // Salva SEMPRE la richiesta, anche quando nessun provider ha prodotto
      // caratteri: il pulsante Continua deve poter ripetere l'intera richiesta.
      persistProgress({ prompt: text, continuationText, messages: updated });
      pushActivity({ label: "Operazione interrotta", detail: error.message, phase: "complete" });
      setMessages([...updated, { role: "assistant", content: "Non sono riuscito a completare questa fase: " + error.message, activity: [...activityLog] }]);
    } finally { setLoading(false); setWorkStatus(""); }
  }

  function continueGeneration() {
    // Se esiste una richiesta salvata, riprendi dal codice parziale oppure
    // ripeti da zero se il provider precedente non aveva restituito caratteri.
    if (!loading && generationProgress?.prompt) sendMessage(true);
  }

  function newProject() {
    if (loading) return;
    const project = { id: "project-" + Date.now(), name: "Nuovo progetto", html: "", messages: [], updatedAt: new Date().toISOString() };
    setProjects(previous => [project, ...previous]);
    setActiveProjectId(project.id);
    setMessages([]);
    setHtml("");
    setGenerationProgress(null);
    setHydrogenAttemptsLeft(2);
    setPrompt("");
    setTab("Preview");
    setProjectName("Nuovo progetto");
    setShowProjects(false);
  }

  function openProject(project) {
    if (loading || !project) return;
    setActiveProjectId(project.id);
    setMessages(Array.isArray(project.messages) ? project.messages : []);
    setHtml(project.html || "");
    setGenerationProgress(project.generationProgress || null);
    setHydrogenAttemptsLeft(Number.isInteger(project.generationProgress?.hydrogenAttemptsRemaining) ? project.generationProgress.hydrogenAttemptsRemaining : 2);
    setProjectName(project.name || "Progetto senza nome");
    setPrompt("");
    setTab("Preview");
    setShowProjects(false);
  }

  function deleteProject(id) {
    const remaining = projects.filter(project => project.id !== id);
    if (!remaining.length) {
      const starter = { id: "project-" + Date.now(), name: "Nuovo progetto", html: "", messages: [], updatedAt: new Date().toISOString() };
      setProjects([starter]); setActiveProjectId(starter.id);
      setMessages([]); setHtml(""); setProjectName(starter.name);
    } else {
      setProjects(remaining);
      localStorage.setItem("ai-studio-private-projects-v1", JSON.stringify(remaining));
      if (id === activeProjectId) openProject(remaining[0]);
    }
  }

  async function copyCode() {
    if (!html) return;
    try {
      await navigator.clipboard.writeText(html);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  function openPreview() {
    if (!html) return;
    const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    window.open(url, "_blank", "noopener,noreferrer");
  }

  async function publishSite() {
    if (!html || publishing) return;
    const password = window.prompt("Inserisci la password di pubblicazione configurata su Vercel. Non è la password di GitHub.");
    if (!password) return;
    setPublishing(true);
    try {
      const response = await fetch("/api/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-publish-password": password },
        body: JSON.stringify({ html, projectName })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Pubblicazione non riuscita.");
      setPublishedUrl(data.url);
      window.alert("Pubblicazione inviata! Vercel deve completare il nuovo deploy.\n\nQuando il deployment sarà Ready, il sito sarà disponibile qui:\n" + data.url);
    } catch (error) {
      window.alert(error.message);
    } finally {
      setPublishing(false);
    }
  }

  const btn = {
    height: 36, padding: "0 12px", display: "inline-flex",
    alignItems: "center", justifyContent: "center", gap: 8,
    border: "1px solid #30313b", borderRadius: 9,
    background: "#191a22", color: "#d7d8e0",
    fontSize: 12, fontWeight: 600, cursor: "pointer"
  };

  return (
    <main className="app-shell">
      <aside className="icon-rail">
        <div className="brand-mark"><Sparkles size={19} /></div>
        <button className="rail-button active" title="Builder"><MessageSquare size={18} /></button>
        <button className="rail-button" title="Progetti salvati" onClick={() => setShowProjects(true)}><FolderOpen size={18} /></button>
        <div className="rail-spacer" />
        <button className="rail-button" title="Impostazioni"><Settings2 size={18} /></button>
        <div className="avatar">A</div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div className="top-left">
            <div className="brand-name"><span className="brand-dot"><Sparkles size={13} /></span> AI Studio <span className="private-tag">PRIVATE</span></div>
            <span className="crumb">/</span>
            <button className="project-select" onClick={() => setShowProjects(true)}>{projectName} <ChevronDown size={14} /></button>
          </div>
          <div className="top-actions">
            <div className="saved-state"><span /> {saveState}</div>
            {publishedUrl && <a className="published-link" href={publishedUrl} target="_blank" rel="noreferrer">Sito pubblicato <ExternalLink size={12}/></a>}
            <button style={btn} onClick={openPreview} disabled={!html}><ExternalLink size={14} /> Apri</button>
            <button className="deploy-button" onClick={publishSite} disabled={!html || publishing}><Rocket size={14} /> {publishing ? "Pubblicazione…" : "Pubblica online"}</button>
          </div>
        </header>

        <div className="builder-grid">
          <section className="chat-panel">
            <div className="panel-heading">
              <div>
                <div className="eyebrow"><span className="live-dot" /> AI BUILDER</div>
                <h1>Costruiamo qualcosa.</h1>
                <p>Descrivi quello che hai in mente. L'AI lo trasforma in un sito reale.</p>
              </div>
                <button className="new-chat" onClick={newProject} title="Nuovo progetto"><Plus size={16} /></button>
            </div>

            <div className="conversation">
              {messages.length === 0 && (
                <div className="welcome">
                  <div className="welcome-icon"><Sparkles size={23} /></div>
                  <h2>Da un'idea a un sito web.</h2>
                  <p>Inizia con una descrizione. Puoi perfezionare ogni dettaglio parlando con l'AI.</p>
                  <div className="suggestion-label">PARTI DA QUI</div>
                  <button className="suggestion" onClick={() => setPrompt("Crea un sito premium per un ristorante italiano contemporaneo, con menu, prenotazioni e una grande fotografia in copertina.")}>
                    <span className="suggestion-icon">✦</span><span><b>Ristorante contemporaneo</b><small>Brand, menu e prenotazioni</small></span><span className="suggestion-arrow">↗</span>
                  </button>
                  <button className="suggestion" onClick={() => setPrompt("Crea una landing page moderna per un brand di skincare, elegante, minimal e orientata alla vendita.")}>
                    <span className="suggestion-icon">◈</span><span><b>Landing page prodotto</b><small>Design e-commerce premium</small></span><span className="suggestion-arrow">↗</span>
                  </button>
                  <button className="suggestion" onClick={() => setPrompt("Crea un portfolio creativo per un fotografo, con galleria editoriale e pagina contatti.")}>
                    <span className="suggestion-icon">▧</span><span><b>Portfolio creativo</b><small>Mostra i tuoi lavori</small></span><span className="suggestion-arrow">↗</span>
                  </button>
                </div>
              )}

              {messages.map((message, index) => (
                <div className={"message-row " + message.role} key={index}>
                  <div className="message-avatar">{message.role === "user" ? "Tu" : <Sparkles size={14} />}</div>
                  <div className="message-body">
                    <div className="message-author">{message.role === "user" ? "Tu" : "AI Studio"}</div>
                    <div className="message-content">{message.content}</div>
                    {message.role === "assistant" && message.activity?.length > 0 && (
                      <div className="activity-feed completed-feed">
                        {message.activity.map((step, stepIndex) => (
                          <div className="activity-line" key={stepIndex}>
                            <span className="activity-icon complete">✓</span>
                            <div><b>{step.label}</b><small>{step.detail}</small></div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {loading && (
                <div className="message-row assistant">
                  <div className="message-avatar"><Sparkles size={14} /></div>
                  <div className="message-body">
                    <div className="message-author">AI Studio</div>
                    <div className="activity-feed" aria-live="polite">
                      {workSteps.map((step, index) => (
                        <div className="activity-line" key={index}>
                          <span className={step.phase === "complete" ? "activity-icon complete" : "activity-icon active"}>{step.phase === "complete" ? "✓" : <span />}</span>
                          <div><b>{step.label}</b><small>{step.detail}</small></div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>

            <div className="composer-wrap">
              <div className="composer">
                <textarea
                  value={prompt}
                  onChange={e => setPrompt(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                  placeholder="Descrivi il sito che vuoi creare o la modifica da fare…"
                  rows={3}
                />
                <div className="composer-footer">
                  <div className="composer-hint"><Sparkles size={13} /> AI gratuita <span>·</span> Gemini 4 Hydrogen: {hydrogenAttemptsLeft}/2 tentativi rimasti</div>
                  {generationProgress?.prompt && (
                    <button className="continue-button" onClick={continueGeneration} disabled={loading}>
                      {loading ? "Ripresa in corso…" : generationProgress.continuationText ? "Continua (" + generationProgress.continuationText.length.toLocaleString("it-IT") + " caratteri salvati)" : "Riprova generazione"}
                    </button>
                  )}
                  <button className="send-button" onClick={() => sendMessage(false)} disabled={loading || !prompt.trim()}>
                    {loading ? <span className="mini-loader" /> : <Send size={16} />}
                  </button>
                </div>
              </div>
              <div className="privacy-note">AI Studio può commettere errori. Controlla sempre il risultato.</div>
            </div>
          </section>

          <section className="preview-panel">
            <div className="preview-toolbar">
              <div className="view-tabs">
                <button className={tab === "Preview" ? "view-tab selected" : "view-tab"} onClick={() => setTab("Preview")}><Eye size={15} /> Anteprima</button>
                <button className={tab === "Code" ? "view-tab selected" : "view-tab"} onClick={() => setTab("Code")}><Code2 size={15} /> Codice</button>
              </div>
              <div className="preview-controls">
                {tab === "Preview" && (
                  <div className="device-switch">
                    <button className={device === "desktop" ? "device active-device" : "device"} onClick={() => setDevice("desktop")} title="Desktop"><Monitor size={15} /></button>
                    <button className={device === "mobile" ? "device active-device" : "device"} onClick={() => setDevice("mobile")} title="Mobile"><Smartphone size={15} /></button>
                  </div>
                )}
                <button className="tool-button" onClick={copyCode} disabled={!html}>{copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copiato" : "Copia codice"}</button>
                <button className="refresh-button" onClick={() => setTab("Preview")} title="Torna all'anteprima"><RotateCcw size={14} /></button>
              </div>
            </div>

            <div className="canvas">
              <div className="canvas-topline"><div className="window-dots"><i /><i /><i /></div><div className="canvas-address"><Globe size={12} /> anteprima-locale</div><div className="canvas-status"><span /> {html ? "Live preview" : "In attesa"}</div></div>
              <div className="canvas-content">
                {tab === "Preview" ? (
                  html ? (
                    <iframe
                      title="Anteprima del sito generato"
                      srcDoc={html}
                      sandbox="allow-scripts allow-forms allow-modals"
                      className={device === "mobile" ? "preview-frame mobile-frame" : "preview-frame"}
                    />
                  ) : (
                    <div className="empty-canvas">
                      <div className="empty-orbit"><div /><Sparkles size={25} /></div>
                      <h2>Il tuo spazio creativo.</h2>
                      <p>La tua anteprima apparirà qui.<br />Scrivi un'idea nella chat per iniziare.</p>
                      <div className="empty-meta"><span><Zap size={13} /> Generazione AI</span><span>·</span><span>Preview live</span></div>
                    </div>
                  )
                ) : (
                  <pre className="code-view">{html || "Il codice HTML apparirà qui dopo la generazione."}</pre>
                )}
              </div>
            </div>
            <div className="preview-footer"><span><span className="footer-dot" /> Ambiente di anteprima</span><span>AI Studio Private <b>·</b> Build 01</span></div>
          </section>
        </div>
      </section>

      {showProjects && (
        <div className="library-backdrop" onClick={() => setShowProjects(false)}>
          <section className="library-modal" role="dialog" aria-modal="true" aria-label="Raccolta progetti" onClick={event => event.stopPropagation()}>
            <div className="library-header">
              <div><span className="eyebrow">LA TUA RACCOLTA</span><h2>Progetti salvati</h2><p>I tuoi siti restano salvati in questo browser.</p></div>
              <button className="library-close" onClick={() => setShowProjects(false)}>×</button>
            </div>
            <button className="library-new" onClick={newProject}><Plus size={16}/> Crea un nuovo progetto</button>
            <div className="library-list">
              {projects.slice().sort((a,b) => new Date(b.updatedAt || 0)-new Date(a.updatedAt || 0)).map(project => (
                <div className={"library-item " + (project.id === activeProjectId ? "current" : "")} key={project.id}>
                  <button className="library-open" onClick={() => openProject(project)}>
                    <span className="library-thumb"><Globe size={18}/></span>
                    <span className="library-info"><b>{project.name || "Progetto senza nome"}</b><small>{project.html ? "Sito pronto" : "Bozza"} · {new Date(project.updatedAt || Date.now()).toLocaleDateString("it-IT")}</small></span>
                    {project.id === activeProjectId && <span className="library-current">Aperto</span>}
                  </button>
                  <button className="library-delete" title="Elimina progetto" onClick={() => deleteProject(project.id)}>×</button>
                </div>
              ))}
            </div>
            <div className="library-foot">Salvataggio automatico attivo · Solo su questo browser e dispositivo</div>
          </section>
        </div>
      )}
      <style jsx global>{`
        .library-backdrop { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; padding: 20px; background: #050509b8; backdrop-filter: blur(8px); }
        .library-modal { width: min(560px, 100%); max-height: min(680px, 90vh); overflow: auto; padding: 22px; border: 1px solid #373342; border-radius: 17px; background: #14141c; color: #eeeef4; box-shadow: 0 25px 100px #0009; }
        .library-header { display: flex; justify-content: space-between; gap: 16px; }
        .library-header h2 { margin: 8px 0 5px; font-size: 21px; letter-spacing: -.5px; }
        .library-header p { margin: 0; color: #888895; font-size: 11px; }
        .library-close, .library-delete { border: 0; background: transparent; color: #8d8d9a; cursor: pointer; font-size: 23px; }
        .library-new { width: 100%; margin: 19px 0 12px; height: 42px; display: flex; justify-content: center; align-items: center; gap: 8px; border: 1px solid #7359c6; border-radius: 10px; background: #342653; color: #eee9ff; font-size: 12px; font-weight: 700; cursor: pointer; }
        .library-list { display: grid; gap: 7px; }
        .library-item { display: flex; align-items: center; gap: 8px; padding: 7px; border: 1px solid #2b2b36; border-radius: 10px; background: #191a22; }
        .library-item.current { border-color: #7259bd; background: #211d2d; }
        .library-open { min-width: 0; flex: 1; display: flex; align-items: center; gap: 11px; padding: 3px; border: 0; text-align: left; background: transparent; color: inherit; cursor: pointer; }
        .library-thumb { width: 38px; height: 38px; flex: 0 0 38px; display: grid; place-items: center; border-radius: 8px; color: #c4b1ff; background: #302544; }
        .library-info { min-width: 0; display: grid; gap: 4px; }
        .library-info b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; }
        .library-info small, .library-foot { color: #858592; font-size: 10px; }
        .library-current { color: #bda9ff; font-size: 10px; }
        .library-delete { width: 30px; height: 30px; border-radius: 7px; font-size: 19px; }
        .library-delete:hover { color: #ff8e9a; background: #42232b; }
        .library-foot { margin-top: 15px; padding-top: 13px; border-top: 1px solid #2a2a34; }
        * { box-sizing: border-box; }
        html, body { margin: 0; min-height: 100%; background: #0b0c10; }
        button, textarea { font: inherit; }
        button:disabled { opacity: .42; cursor: not-allowed !important; }
        .app-shell { min-height: 100vh; display: flex; background: #0b0c10; color: #ececf2; font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
        .icon-rail { width: 62px; flex: 0 0 62px; border-right: 1px solid #22232c; background: #0e0f14; display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 16px 0; }
        .brand-mark { width: 34px; height: 34px; display: grid; place-items: center; color: white; border-radius: 11px; background: linear-gradient(145deg,#9b7bff,#6845d9); box-shadow: 0 5px 22px #805cff40; margin-bottom: 20px; }
        .rail-button { width: 38px; height: 38px; border: 0; color: #777987; background: transparent; display: grid; place-items: center; border-radius: 10px; cursor: pointer; }
        .rail-button:hover, .rail-button.active { color: #e4ddff; background: #252033; }
        .rail-spacer { flex: 1; }
        .avatar { width: 28px; height: 28px; display: grid; place-items: center; border-radius: 50%; background: #30313c; color: #d7d4e5; font-size: 11px; font-weight: 700; }
        .workspace { min-width: 0; flex: 1; display: flex; flex-direction: column; min-height: 100vh; }
        .topbar { height: 62px; flex: 0 0 62px; display: flex; align-items: center; justify-content: space-between; gap: 15px; padding: 0 23px; border-bottom: 1px solid #22232c; background: #101117; }
        .top-left, .top-actions, .brand-name, .project-select, .saved-state { display: flex; align-items: center; }
        .top-left { gap: 13px; min-width: 0; }
        .brand-name { gap: 8px; font-size: 13px; font-weight: 750; letter-spacing: -.2px; white-space: nowrap; }
        .brand-dot { width: 22px; height: 22px; border-radius: 7px; display: grid; place-items: center; color: #d8caff; background: #30254c; }
        .private-tag { font-size: 9px; letter-spacing: .8px; color: #a99aef; border: 1px solid #51416f; background: #241d34; padding: 3px 5px; border-radius: 5px; }
        .crumb { color: #454651; }
        .project-select { gap: 8px; background: transparent; color: #a9aab5; border: 0; font-size: 12px; cursor: pointer; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
        .top-actions { gap: 9px; }
        .saved-state { gap: 7px; color: #858694; font-size: 11px; margin-right: 8px; }
        .saved-state span, .canvas-status span, .footer-dot { width: 6px; height: 6px; border-radius: 50%; background: #45c995; display: inline-block; }
        .published-link { display: inline-flex; align-items: center; gap: 5px; color: #a995f7; font-size: 10px; text-decoration: none; white-space: nowrap; }
        .deploy-button { height: 36px; border: 0; border-radius: 9px; padding: 0 13px; display: inline-flex; align-items: center; gap: 8px; background: #8b69f5; color: white; font-size: 12px; font-weight: 700; cursor: pointer; box-shadow: 0 4px 16px #805cff30; }
        .builder-grid { flex: 1; min-height: calc(100vh - 62px); display: grid; grid-template-columns: minmax(330px, 390px) minmax(0, 1fr); }
        .chat-panel { min-height: 0; display: flex; flex-direction: column; border-right: 1px solid #22232c; background: #101117; }
        .panel-heading { display: flex; justify-content: space-between; gap: 12px; padding: 27px 23px 20px; }
        .eyebrow { color: #a995f7; font-size: 9px; letter-spacing: 1.5px; font-weight: 800; display: flex; align-items: center; gap: 7px; }
        .live-dot { width: 6px; height: 6px; background: #9c7aff; border-radius: 50%; box-shadow: 0 0 10px #9c7aff; }
        .panel-heading h1 { font-size: 21px; line-height: 1.2; letter-spacing: -.8px; margin: 11px 0 7px; font-weight: 700; }
        .panel-heading p { color: #858693; font-size: 11px; line-height: 1.6; margin: 0; max-width: 290px; }
        .new-chat { flex: 0 0 33px; width: 33px; height: 33px; border: 1px solid #30313b; border-radius: 9px; background: #191a22; color: #c7c5d3; display: grid; place-items: center; cursor: pointer; }
        .conversation { flex: 1; min-height: 150px; overflow-y: auto; padding: 0 22px 18px; scrollbar-width: thin; scrollbar-color: #363642 transparent; }
        .welcome { padding-top: 20px; }
        .welcome-icon { width: 43px; height: 43px; display: grid; place-items: center; border-radius: 14px; color: #c8b7ff; background: radial-gradient(circle at 30% 20%,#443568,#211b31); border: 1px solid #51416c; box-shadow: 0 8px 30px #7857d51a; }
        .welcome h2 { font-size: 15px; letter-spacing: -.3px; margin: 16px 0 7px; }
        .welcome p { color: #858693; font-size: 11px; line-height: 1.7; margin: 0 0 24px; max-width: 290px; }
        .suggestion-label { color: #666875; font-size: 9px; font-weight: 800; letter-spacing: 1.2px; margin-bottom: 9px; }
        .suggestion { width: 100%; display: flex; align-items: center; gap: 11px; text-align: left; padding: 11px; margin-bottom: 8px; border: 1px solid #292a35; border-radius: 11px; background: #15161e; color: #dddde6; cursor: pointer; transition: border-color .2s, background .2s; }
        .suggestion:hover { border-color: #65518f; background: #1b1925; }
        .suggestion-icon { width: 30px; height: 30px; display: grid; place-items: center; border-radius: 8px; background: #28223a; color: #bca9ff; font-size: 16px; }
        .suggestion b, .suggestion small { display: block; }
        .suggestion b { font-size: 11px; font-weight: 650; margin-bottom: 3px; }
        .suggestion small { color: #7e808d; font-size: 10px; }
        .suggestion-arrow { margin-left: auto; color: #777887; }
        .message-row { display: flex; gap: 10px; margin: 20px 0; }
        .message-avatar { flex: 0 0 27px; width: 27px; height: 27px; display: grid; place-items: center; border-radius: 9px; background: #29233b; color: #c2adff; font-size: 9px; font-weight: 700; }
        .message-row.user .message-avatar { background: #272a35; color: #c7cad7; }
        .message-body { min-width: 0; flex: 1; }
        .message-author { font-size: 10px; font-weight: 750; color: #b9b8c5; margin: 2px 0 7px; }
        .message-content { color: #c5c5d0; font-size: 11px; line-height: 1.7; white-space: pre-wrap; overflow-wrap: anywhere; }
        .thinking { color: #d5c9ff; font-size: 11px; display: flex; align-items: center; gap: 5px; }
        .thinking span { width: 5px; height: 5px; background: #a78bfa; border-radius: 50%; animation: pulse 1s infinite ease-in-out; }
        .thinking span:nth-child(2) { animation-delay: .15s; } .thinking span:nth-child(3) { animation-delay: .3s; }
        .thinking-note { margin-top: 7px; color: #777987; font-size: 10px; line-height: 1.5; }
        .activity-feed { margin-top: 10px; padding: 2px 0; }
        .activity-line { display: flex; align-items: flex-start; gap: 9px; margin: 8px 0; animation: activity-in .22s ease-out; }
        .activity-icon { flex: 0 0 16px; width: 16px; height: 16px; display: grid; place-items: center; border-radius: 50%; font-size: 9px; }
        .activity-icon.complete { color: #72d6a9; background: #1b382f; }
        .activity-icon.active { border: 1px solid #9276df; }
        .activity-icon.active span { width: 5px; height: 5px; border-radius: 50%; background: #bca8ff; animation: pulse 1s infinite; }
        .activity-line b, .activity-line small { display: block; }
        .activity-line b { color: #d5d3df; font-size: 10px; font-weight: 650; }
        .activity-line small { margin-top: 3px; color: #858391; font-size: 9px; line-height: 1.5; }
        .completed-feed { padding-top: 4px; border-top: 1px solid #282832; }
        @keyframes activity-in { from { opacity: 0; transform: translateY(3px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes pulse { 0%,80%,100% { opacity: .3; transform: scale(.8); } 40% { opacity: 1; transform: scale(1.15); } }
        .composer-wrap { padding: 12px 17px 15px; border-top: 1px solid #24252e; background: #101117; }
        .composer { border: 1px solid #393442; background: #17171f; border-radius: 13px; padding: 12px; box-shadow: 0 8px 28px #0002; }
        .composer:focus-within { border-color: #7760b7; box-shadow: 0 0 0 3px #8b69f51a; }
        .composer textarea { display: block; width: 100%; min-height: 64px; resize: vertical; outline: 0; border: 0; background: transparent; color: #eeeef4; font-size: 11px; line-height: 1.6; }
        .composer textarea::placeholder { color: #686a77; }
        .composer-footer { display: flex; justify-content: space-between; align-items: center; margin-top: 8px; }
        .composer-hint { display: flex; align-items: center; gap: 6px; color: #797b88; font-size: 9px; }
        .composer-hint svg { color: #a68aff; } .composer-hint span { color: #4c4d58; }
        .continue-button { min-height: 31px; padding: 0 10px; border: 1px solid #67518f; border-radius: 8px; background: #28213a; color: #d7caff; font-size: 10px; font-weight: 650; cursor: pointer; }
        .continue-button:disabled { opacity: .45; cursor: not-allowed; }
        .send-button { width: 31px; height: 31px; border: 0; border-radius: 9px; display: grid; place-items: center; background: #8b69f5; color: white; cursor: pointer; }
        .mini-loader { width: 13px; height: 13px; border: 2px solid #ffffff55; border-top-color: white; border-radius: 50%; animation: spin .8s linear infinite; }
        @keyframes spin { to { transform: rotate(360deg); } }
        .privacy-note { color: #5f606b; font-size: 9px; text-align: center; padding-top: 10px; }
        .preview-panel { min-width: 0; min-height: 0; display: flex; flex-direction: column; padding: 19px 21px 12px; background: #0c0d12; }
        .preview-toolbar { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding-bottom: 14px; }
        .view-tabs, .preview-controls, .device-switch { display: flex; align-items: center; gap: 6px; }
        .view-tab { height: 34px; display: inline-flex; align-items: center; gap: 7px; padding: 0 12px; border: 1px solid transparent; border-radius: 8px; color: #777987; background: transparent; font-size: 11px; cursor: pointer; }
        .view-tab.selected { color: #e5e0f5; border-color: #373143; background: #201c2b; }
        .device-switch { padding: 3px; border: 1px solid #2b2c36; background: #15161d; border-radius: 8px; }
        .device { width: 27px; height: 25px; display: grid; place-items: center; border: 0; border-radius: 5px; color: #777987; background: transparent; cursor: pointer; }
        .device.active-device { color: #d4c6ff; background: #302744; }
        .tool-button, .refresh-button { height: 32px; display: inline-flex; align-items: center; justify-content: center; gap: 7px; padding: 0 10px; border: 1px solid #30313b; border-radius: 8px; background: #171820; color: #b9bac5; font-size: 10px; cursor: pointer; }
        .refresh-button { width: 32px; padding: 0; }
        .canvas { min-height: 400px; flex: 1; display: flex; flex-direction: column; overflow: hidden; border: 1px solid #30313b; border-radius: 12px; background: #f7f7f8; box-shadow: 0 20px 60px #0003; }
        .canvas-topline { height: 35px; flex: 0 0 35px; display: flex; align-items: center; justify-content: space-between; padding: 0 12px; background: #171820; border-bottom: 1px solid #30313b; }
        .window-dots { display: flex; gap: 5px; width: 70px; } .window-dots i { width: 7px; height: 7px; border-radius: 50%; background: #555663; } .window-dots i:first-child { background: #ed6b68; } .window-dots i:nth-child(2) { background: #e8bb5e; } .window-dots i:nth-child(3) { background: #59bf8c; }
        .canvas-address { height: 21px; min-width: 160px; display: flex; align-items: center; justify-content: center; gap: 6px; border: 1px solid #30313b; border-radius: 5px; color: #797b88; font-size: 9px; }
        .canvas-status { width: 90px; display: flex; align-items: center; justify-content: flex-end; gap: 6px; color: #858693; font-size: 9px; }
        .canvas-status span { width: 5px; height: 5px; }
        .canvas-content { flex: 1; min-height: 0; position: relative; display: flex; justify-content: center; background: #f7f7f8; }
        .preview-frame { width: 100%; height: 100%; min-height: 400px; border: 0; display: block; background: white; }
        .mobile-frame { width: 390px; max-width: 100%; background: white; box-shadow: 0 0 35px #0002; }
        .empty-canvas { align-self: center; text-align: center; color: #777987; padding: 30px 20px; }
        .empty-orbit { width: 66px; height: 66px; margin: 0 auto 20px; display: grid; place-items: center; position: relative; border-radius: 22px; border: 1px solid #ddd7ee; background: radial-gradient(circle at 35% 30%,#fff,#eee9f8); color: #8d6be7; box-shadow: 0 12px 40px #7861b522; }
        .empty-orbit div { position: absolute; inset: -7px; border: 1px solid #e6e0f2; border-radius: 25px; }
        .empty-canvas h2 { color: #30303b; font-size: 16px; margin: 0 0 8px; letter-spacing: -.4px; }
        .empty-canvas p { color: #858592; font-size: 11px; line-height: 1.7; margin: 0; }
        .empty-meta { display: flex; align-items: center; justify-content: center; gap: 8px; margin-top: 22px; color: #92929e; font-size: 9px; }
        .empty-meta span:first-child { display: flex; align-items: center; gap: 5px; color: #8062ca; }
        .code-view { width: 100%; min-height: 400px; margin: 0; padding: 22px; overflow: auto; color: #d3c7ff; background: #12131a; font: 11px/1.65 ui-monospace, SFMono-Regular, Menlo, monospace; white-space: pre-wrap; overflow-wrap: anywhere; }
        .preview-footer { display: flex; justify-content: space-between; padding: 10px 2px 0; color: #686a77; font-size: 9px; }
        .preview-footer > span:first-child { display: flex; align-items: center; gap: 7px; }
        .preview-footer b { color: #484954; padding: 0 4px; }
        @media (max-width: 980px) { .builder-grid { grid-template-columns: minmax(300px, 340px) minmax(0,1fr); } .preview-panel { padding: 14px; } .saved-state { display: none; } }
        @media (max-width: 720px) { .icon-rail { display: none; } .topbar { padding: 0 12px; } .brand-name { font-size: 11px; } .private-tag, .crumb, .project-select, .saved-state { display: none; } .builder-grid { display: flex; flex-direction: column; } .chat-panel { min-height: 570px; border-right: 0; border-bottom: 1px solid #292a35; } .preview-panel { min-height: 550px; } .top-actions { gap: 6px; } .deploy-button { padding: 0 9px; } .preview-toolbar { flex-wrap: wrap; } .canvas { min-height: 420px; } }
      `}</style>
    </main>
  );
}
