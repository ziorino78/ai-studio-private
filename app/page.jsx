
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
  const [projectName, setProjectName] = useState("Nuovo progetto");
  const [saveState, setSaveState] = useState("Caricamento…");
  const hydratedRef = useRef(false);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("ai-studio-private-workspace-v1");
      if (saved) {
        const project = JSON.parse(saved);
        if (Array.isArray(project.messages)) setMessages(project.messages);
        if (typeof project.html === "string") setHtml(project.html);
        if (typeof project.projectName === "string") setProjectName(project.projectName);
      }
    } catch {
      localStorage.removeItem("ai-studio-private-workspace-v1");
    } finally {
      hydratedRef.current = true;
      setSaveState("Salvato");
    }
  }, []);

  useEffect(() => {
    if (!hydratedRef.current) return;
    try {
      localStorage.setItem("ai-studio-private-workspace-v1", JSON.stringify({ messages, html, projectName }));
      setSaveState("Salvato");
    } catch {
      setSaveState("Salvataggio non disponibile");
    }
  }, [messages, html, projectName]);

  function extractHTML(reply) {
    const match = reply.match(/`{3}(?:html)?\s*([\s\S]*?)`{3}/i);
    const candidate = match ? match[1].trim() : reply.trim();
    return /<!doctype html|<html[\s>]/i.test(candidate) ? candidate : "";
  }

  async function sendMessage() {
    const text = prompt.trim();
    if (!text || loading) return;

    const updated = [...messages, { role: "user", content: text }];
    setMessages(updated);
    setPrompt("");
    setLoading(true);
    setWorkSteps([{ label: "Richiesta ricevuta", detail: "Sto preparando il contesto del progetto.", done: true }, { label: "Invio al motore AI gratuito", detail: "La richiesta viene inviata a OpenRouter.", done: false }]);
    setWorkStatus("Invio al motore AI gratuito…");

    if (!html && projectName === "Nuovo progetto") {
      setProjectName(text.length > 34 ? text.slice(0, 34) + "…" : text);
    }

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: updated, currentHtml: html })
      });

      setWorkSteps(prev => [...prev.map(step => ({ ...step, done: true })), { label: "Generazione della risposta", detail: "In attesa del modello gratuito selezionato dal router.", done: false }]);
      setWorkStatus("Il modello AI sta elaborando la richiesta…");
      const rawResponse = await response.text();
      setWorkSteps(prev => [...prev.map(step => ({ ...step, done: true })), { label: "Risposta ricevuta", detail: "Sto controllando il contenuto restituito dal motore AI.", done: true }]);
      setWorkStatus("Risposta ricevuta: controllo del risultato…");
      let data;
      try {
        data = JSON.parse(rawResponse);
      } catch {
        throw new Error("Il server ha restituito una risposta non valida. Riprova tra poco; se continua, controlliamo il deployment.");
      }
      if (!response.ok) throw new Error(data.error || "Errore durante la generazione.");

      const nextHtml = data.html || extractHTML(data.reply || "");
      if (nextHtml) {
        setWorkSteps(prev => [...prev, { label: "Aggiornamento del frontend", detail: "HTML ricevuto: aggiorno il codice e l’anteprima del sito.", done: true }]);
        setWorkStatus("Aggiornamento del frontend e dell’anteprima…");
        setHtml(nextHtml);
        setTab("Preview");
        setMessages([...updated, {
          role: "assistant",
          content: html ? "Modifica applicata. L'anteprima è stata aggiornata." : "Il tuo primo sito è pronto. Puoi visualizzarlo qui e chiedermi tutte le modifiche che vuoi."
        }]);
      } else {
        setWorkSteps(prev => [...prev, { label: "Risposta pronta", detail: "L’AI ha risposto in chat. Non è stato generato o modificato HTML.", done: true }]);
        setMessages([...updated, {
          role: "assistant",
          content: data.reply || "Non ho ricevuto un risultato. Riprova con una richiesta più specifica."
        }]);
      }
    } catch (error) {
      setWorkSteps(prev => [...prev, { label: "Operazione non completata", detail: error.message, done: true }]);
      setMessages([...updated, { role: "assistant", content: "Non sono riuscito a completare la richiesta: " + error.message }]);
    } finally {
      setLoading(false);
      setWorkStatus("");
    }
  }

  function newProject() {
    if (loading) return;
    setMessages([]);
    setHtml("");
    setPrompt("");
    setTab("Preview");
    setProjectName("Nuovo progetto");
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
        <button className="rail-button" title="Progetti"><FolderOpen size={18} /></button>
        <div className="rail-spacer" />
        <button className="rail-button" title="Impostazioni"><Settings2 size={18} /></button>
        <div className="avatar">A</div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div className="top-left">
            <div className="brand-name"><span className="brand-dot"><Sparkles size={13} /></span> AI Studio <span className="private-tag">PRIVATE</span></div>
            <span className="crumb">/</span>
            <button className="project-select">{projectName} <ChevronDown size={14} /></button>
          </div>
          <div className="top-actions">
            <div className="saved-state"><span /> {saveState}</div>
            <button style={btn} onClick={openPreview} disabled={!html}><ExternalLink size={14} /> Apri</button>
            <button className="deploy-button" onClick={openPreview} disabled={!html}><ExternalLink size={14} /> Apri sito</button>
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
                  </div>
                </div>
              ))}

              {loading && (
                <div className="message-row assistant">
                  <div className="message-avatar"><Sparkles size={14} /></div>
                  <div className="message-body">
                    <div className="message-author">AI Studio</div>
                    <div className="activity-panel" aria-live="polite">
                      <div className="activity-heading"><span className="activity-pulse" /> LAVORO IN CORSO</div>
                      {workSteps.map((step, index) => (
                        <div className="activity-step" key={index}>
                          <span className={step.done ? "activity-check done" : "activity-check active"}>{step.done ? "✓" : <span />}</span>
                          <div><b>{step.label}</b><small>{step.detail}</small></div>
                        </div>
                      ))}
                      {workStatus && <div className="activity-current">{workStatus}</div>}
                    </div>
                    <div className="thinking-note">Ti mostro le fasi effettive della richiesta. Le ricerche web verranno indicate solo quando saranno realmente eseguite.</div>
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
                  <div className="composer-hint"><Sparkles size={13} /> AI gratuita <span>·</span> Invio per mandare</div>
                  <button className="send-button" onClick={sendMessage} disabled={loading || !prompt.trim()}>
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

      <style jsx global>{`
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
        .activity-panel { margin-top: 9px; padding: 12px; border: 1px solid #393244; border-radius: 11px; background: linear-gradient(145deg,#1b1924,#15161d); }
        .activity-heading { display: flex; align-items: center; gap: 7px; color: #bca8ff; font-size: 9px; font-weight: 800; letter-spacing: 1.1px; margin-bottom: 11px; }
        .activity-pulse { width: 7px; height: 7px; border-radius: 50%; background: #a78bfa; box-shadow: 0 0 10px #a78bfa; animation: pulse 1.2s infinite; }
        .activity-step { display: flex; align-items: flex-start; gap: 9px; margin: 9px 0; }
        .activity-check { flex: 0 0 17px; width: 17px; height: 17px; display: grid; place-items: center; border-radius: 50%; font-size: 10px; }
        .activity-check.done { color: #75d8ae; background: #1d3b32; }
        .activity-check.active { border: 1px solid #8e73d6; }
        .activity-check.active span { width: 5px; height: 5px; border-radius: 50%; background: #bca8ff; animation: pulse 1s infinite; }
        .activity-step b, .activity-step small { display: block; }
        .activity-step b { color: #d7d2e6; font-size: 10px; font-weight: 650; }
        .activity-step small { margin-top: 3px; color: #858391; font-size: 9px; line-height: 1.5; }
        .activity-current { margin: 10px 0 0 26px; color: #bba8f5; font-size: 9px; }
        @keyframes pulse { 0%,80%,100% { opacity: .3; transform: scale(.8); } 40% { opacity: 1; transform: scale(1.15); } }
        .composer-wrap { padding: 12px 17px 15px; border-top: 1px solid #24252e; background: #101117; }
        .composer { border: 1px solid #393442; background: #17171f; border-radius: 13px; padding: 12px; box-shadow: 0 8px 28px #0002; }
        .composer:focus-within { border-color: #7760b7; box-shadow: 0 0 0 3px #8b69f51a; }
        .composer textarea { display: block; width: 100%; min-height: 64px; resize: vertical; outline: 0; border: 0; background: transparent; color: #eeeef4; font-size: 11px; line-height: 1.6; }
        .composer textarea::placeholder { color: #686a77; }
        .composer-footer { display: flex; justify-content: space-between; align-items: center; margin-top: 8px; }
        .composer-hint { display: flex; align-items: center; gap: 6px; color: #797b88; font-size: 9px; }
        .composer-hint svg { color: #a68aff; } .composer-hint span { color: #4c4d58; }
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
