
"use client";

import { useState } from "react";
import {
  Sparkles, Plus, Settings, Send, Globe, Code, Eye,
  Rocket, Copy, Monitor, Smartphone, RefreshCw
} from "lucide-react";

export default function Home() {
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState([]);
  const [tab, setTab] = useState("Preview");
  const [loading, setLoading] = useState(false);
  const [html, setHtml] = useState("");
  const [device, setDevice] = useState("desktop");

  function extractHTML(reply) {
    const match = reply.match(/```(?:html)?\s*([\s\S]*?)```/i);
    const result = match ? match[1].trim() : reply.trim();

    if (result.toLowerCase().includes("<!doctype html") ||
        result.toLowerCase().includes("<html")) {
      return result;
    }

    return "";
  }

  async function sendMessage() {
    if (!prompt.trim() || loading) return;

    const userMessage = { role: "user", content: prompt };
    const updatedMessages = [...messages, userMessage];

    setMessages(updatedMessages);
    setPrompt("");
    setLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: updatedMessages,
          currentHtml: html
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Errore AI");
      }

      const reply = data.reply || "";
      const generatedHTML = data.html || extractHTML(reply);

      if (generatedHTML) {
        setHtml(generatedHTML);
      }

      setMessages([
        ...updatedMessages,
        { role: "assistant", content: reply }
      ]);
    } catch (error) {
      setMessages([
        ...updatedMessages,
        { role: "assistant", content: "Errore: " + error.message }
      ]);
    } finally {
      setLoading(false);
    }
  }

  function newProject() {
    setMessages([]);
    setHtml("");
    setPrompt("");
    setTab("Preview");
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(html);
    } catch {
      alert("Impossibile copiare il codice.");
    }
  }

  const buttonStyle = {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    background: "#202027",
    color: "#eee",
    border: "1px solid #35353d",
    borderRadius: 8,
    padding: "10px 12px",
    cursor: "pointer",
    fontSize: 13
  };

  return (
    <main style={{
      minHeight: "100vh",
      background: "#0c0d10",
      color: "#f5f5f5",
      display: "flex",
      fontFamily: "Arial,sans-serif"
    }}>
      <aside style={{
        width: 225,
        flexShrink: 0,
        borderRight: "1px solid #25262b",
        padding: 18,
        display: "flex",
        flexDirection: "column",
        gap: 22
      }}>
        <div style={{
          fontSize: 21,
          fontWeight: 700,
          display: "flex",
          alignItems: "center",
          gap: 9
        }}>
          <Sparkles color="#a78bfa" /> AI Studio
        </div>

        <button onClick={newProject} style={buttonStyle}>
          <Plus size={16} /> Nuovo progetto
        </button>

        <div style={{ color: "#85858e", fontSize: 12 }}>
          WORKSPACE
        </div>

        <div style={{
          background: "#202027",
          padding: 12,
          borderRadius: 9
        }}>
          I miei progetti
        </div>

        <div style={{ color: "#85858e", fontSize: 12 }}>
          RECENTI
        </div>

        <div style={{ color: "#aaa", fontSize: 13 }}>
          {html ? "Progetto corrente" : "Nessun progetto"}
        </div>

        <div style={{
          marginTop: "auto",
          borderTop: "1px solid #292a30",
          paddingTop: 18,
          display: "flex",
          gap: 10,
          color: "#aaa"
        }}>
          <Settings size={18} /> Impostazioni
        </div>
      </aside>

      <section style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        minWidth: 0
      }}>
        <header style={{
          minHeight: 65,
          borderBottom: "1px solid #25262b",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "12px 24px",
          gap: 12
        }}>
          <strong>
            AI Studio Private
            <span style={{ color: "#888", fontWeight: 400 }}>
              {" "} / Nuovo progetto
            </span>
          </strong>

          <div style={{ display: "flex", gap: 8 }}>
            <button
              onClick={() => html && window.open(
                URL.createObjectURL(
                  new Blob([html], { type: "text/html" })
                ),
                "_blank"
              )}
              style={buttonStyle}
            >
              <Globe size={15} /> Apri
            </button>
          </div>
        </header>

        <div className="studio-layout" style={{
          display: "grid",
          gridTemplateColumns: "minmax(300px, 40%) minmax(0, 1fr)",
          flex: 1,
          minHeight: 0
        }}>
          <div style={{
            padding: 24,
            borderRight: "1px solid #25262b",
            display: "flex",
            flexDirection: "column",
            gap: 18,
            minHeight: 0
          }}>
            <div style={{ fontSize: 20, fontWeight: 600 }}>
              Cosa vuoi creare?
            </div>

            <div style={{ color: "#999", fontSize: 13 }}>
              Descrivi il tuo progetto. L'AI creerà il tuo sito web.
            </div>

            <div style={{
              overflowY: "auto",
              flex: 1,
              minHeight: 180
            }}>
              {messages.map((message, index) => (
                <div key={index} style={{
                  background: message.role === "user"
                    ? "#29243a" : "#202027",
                  padding: 14,
                  borderRadius: 12,
                  fontSize: 14,
                  marginBottom: 12,
                  whiteSpace: "pre-wrap",
                  lineHeight: 1.5
                }}>
                  <strong style={{
                    color: message.role === "user"
                      ? "#c4b5fd" : "#a78bfa"
                  }}>
                    {message.role === "user" ? "Tu" : "AI Studio"}
                  </strong>
                  <div>{message.content}</div>
                </div>
              ))}

              {loading && (
                <div style={{ color: "#aaa", fontSize: 13 }}>
                  <Sparkles size={15} /> L'AI sta creando...
                </div>
              )}
            </div>

            <div style={{
              background: "#17181d",
              border: "1px solid #35353d",
              borderRadius: 13,
              padding: 12
            }}>
              <textarea
                value={prompt}
                onChange={e => setPrompt(e.target.value)}
                onKeyDown={e => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder="Crea un sito web moderno per..."
                style={{
                  width: "100%",
                  height: 90,
                  resize: "vertical",
                  background: "transparent",
                  border: 0,
                  outline: 0,
                  color: "white",
                  fontSize: 14
                }}
              />

              <div style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center"
              }}>
                <span style={{ color: "#888", fontSize: 12 }}>
                  AI Builder
                </span>

                <button
                  onClick={sendMessage}
                  disabled={loading || !prompt.trim()}
                  style={{
                    background: "#8b5cf6",
                    color: "white",
                    border: 0,
                    borderRadius: 8,
                    padding: 10,
                    cursor: "pointer",
                    opacity: loading || !prompt.trim() ? 0.5 : 1
                  }}
                >
                  <Send size={17} />
                </button>
              </div>
            </div>
          </div>

          <div style={{
            display: "flex",
            flexDirection: "column",
            padding: 18,
            minWidth: 0,
            minHeight: 0
          }}>
            <div style={{
              display: "flex",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 10,
              borderBottom: "1px solid #292a30",
              paddingBottom: 14
            }}>
              <div style={{ display: "flex", gap: 8 }}>
                {["Preview", "Code"].map(t => (
                  <button
                    key={t}
                    onClick={() => setTab(t)}
                    style={{
                      ...buttonStyle,
                      background: tab === t ? "#292631" : "transparent",
                      color: tab === t ? "white" : "#999"
                    }}
                  >
                    {t === "Preview"
                      ? <Eye size={15} />
                      : <Code size={15} />}
                    {t}
                  </button>
                ))}
              </div>

              <div style={{ display: "flex", gap: 8 }}>
                <button
                  onClick={() => setDevice("desktop")}
                  style={buttonStyle}
                >
                  <Monitor size={15} />
                </button>
                <button
                  onClick={() => setDevice("mobile")}
                  style={buttonStyle}
                >
                  <Smartphone size={15} />
                </button>
                <button
                  onClick={copyCode}
                  disabled={!html}
                  style={{ ...buttonStyle, opacity: html ? 1 : 0.4 }}
                >
                  <Copy size={15} /> Copia
                </button>
              </div>
            </div>

            <div style={{
              flex: 1,
              minHeight: 300,
              marginTop: 16,
              borderRadius: 12,
              overflow: "hidden",
              background: "#17181d",
              border: "1px solid #292a30"
            }}>
              {tab === "Preview" ? (
                html ? (
                  <iframe
                    title="Anteprima del sito"
                    srcDoc={html}
                    sandbox="allow-scripts allow-forms allow-modals"
                    style={{
                      width: device === "mobile" ? 390 : "100%",
                      maxWidth: "100%",
                      height: "100%",
                      minHeight: 400,
                      display: "block",
                      margin: "0 auto",
                      background: "white",
                      border: 0
                    }}
                  />
                ) : (
                  <div style={{
                    height: "100%",
                    minHeight: 400,
                    display: "grid",
                    placeItems: "center",
                    textAlign: "center",
                    color: "#777",
                    padding: 20
                  }}>
                    <div>
                      <Sparkles size={38} color="#a78bfa" />
                      <div style={{
                        fontSize: 18,
                        color: "#ddd",
                        margin: 12
                      }}>
                        La tua anteprima apparirà qui
                      </div>
                      <div style={{ fontSize: 13 }}>
                        Scrivi cosa vuoi creare nella chat.
                      </div>
                    </div>
                  </div>
                )
              ) : (
                <pre style={{
                  margin: 0,
                  padding: 20,
                  height: "100%",
                  minHeight: 400,
                  overflow: "auto",
                  color: "#c4b5fd",
                  fontSize: 12,
                  lineHeight: 1.6,
                  whiteSpace: "pre-wrap",
                  overflowWrap: "anywhere"
                }}>
                  {html || "Il codice apparirà qui dopo la generazione."}
                </pre>
              )}
            </div>
          </div>
        </div>
      </section>

      <style jsx global>{`
        @media (max-width: 800px) {
          aside {
            display: none !important;
          }
          .studio-layout {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </main>
  );
}
