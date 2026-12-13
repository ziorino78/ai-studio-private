
"use client";

import { useState } from "react";
import {
  Sparkles, Plus, Settings, Send, Globe, Code, Eye, Rocket
} from "lucide-react";

export default function Home() {
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState([]);
  const [tab, setTab] = useState("Preview");
  const [loading, setLoading] = useState(false);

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
        body: JSON.stringify({ messages: updatedMessages })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Errore AI");
      }

      setMessages([
        ...updatedMessages,
        { role: "assistant", content: data.reply }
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

  return (
    <main style={{
      minHeight: "100vh", background: "#0c0d10",
      color: "#f5f5f5", display: "flex",
      fontFamily: "Arial,sans-serif"
    }}>
      <aside style={{
        width: 245, borderRight: "1px solid #25262b",
        padding: 18, display: "flex",
        flexDirection: "column", gap: 22
      }}>
        <div style={{ fontSize: 21, fontWeight: 700 }}>
          <Sparkles color="#a78bfa" /> AI Studio
        </div>

        <button style={buttonStyle}>
          <Plus size={16} /> Nuovo progetto
        </button>

        <div style={{ color: "#85858e", fontSize: 12 }}>WORKSPACE</div>
        <div style={{ background: "#202027", padding: 12, borderRadius: 9 }}>
          I miei progetti
        </div>

        <div style={{ color: "#85858e", fontSize: 12 }}>RECENTI</div>
        <div style={{ color: "#aaa", fontSize: 13 }}>Nessun progetto</div>

        <div style={{
          marginTop: "auto", borderTop: "1px solid #292a30",
          paddingTop: 18, display: "flex", gap: 10, color: "#aaa"
        }}>
          <Settings size={18} /> Impostazioni
        </div>
      </aside>

      <section style={{
        flex: 1, display: "flex",
        flexDirection: "column", minWidth: 0
      }}>
        <header style={{
          height: 65, borderBottom: "1px solid #25262b",
          display: "flex", alignItems: "center",
          justifyContent: "space-between", padding: "0 24px"
        }}>
          <strong>
            AI Studio Private
            <span style={{ color: "#888", fontWeight: 400 }}>
              {" "} / Nuovo progetto
            </span>
          </strong>

          <div style={{ display: "flex", gap: 10 }}>
            <button style={buttonStyle}><Globe size={15} /> Pubblica</button>
            <button style={{ ...buttonStyle, background: "#8b5cf6" }}>
              <Rocket size={15} /> Deploy
            </button>
          </div>
        </header>

        <div style={{
          display: "grid",
          gridTemplateColumns: "minmax(320px, 42%) 1fr",
          flex: 1, minHeight: 0
        }}>
          <div style={{
            padding: 24, borderRight: "1px solid #25262b",
            display: "flex", flexDirection: "column", gap: 18,
            minHeight: 0
          }}>
            <div style={{ fontSize: 20, fontWeight: 600 }}>
              Cosa vuoi creare?
            </div>

            <div style={{ color: "#999", fontSize: 13 }}>
              Descrivi la tua idea e AI Studio ti aiuterà a svilupparla.
            </div>

            <div style={{ overflowY: "auto", flex: 1 }}>
              {messages.map((message, index) => (
                <div key={index} style={{
                  background: message.role === "user" ? "#29243a" : "#202027",
                  padding: 14, borderRadius: 12,
                  fontSize: 14, marginBottom: 12,
                  whiteSpace: "pre-wrap", lineHeight: 1.5
                }}>
                  <strong style={{
                    color: message.role === "user" ? "#c4b5fd" : "#a78bfa"
                  }}>
                    {message.role === "user" ? "Tu" : "AI Studio"}
                  </strong>
                  <div>{message.content}</div>
                </div>
              ))}

              {loading && (
                <div style={{ color: "#aaa", fontSize: 13 }}>
                  <Sparkles size={15} /> L'AI sta pensando...
                </div>
              )}
            </div>

            <div style={{
              background: "#17181d", border: "1px solid #35353d",
              borderRadius: 13, padding: 12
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
                  width: "100%", height: 90, resize: "vertical",
                  background: "transparent", border: 0,
                  outline: 0, color: "white", fontSize: 14
                }}
              />

              <div style={{
                display: "flex", justifyContent: "space-between",
                alignItems: "center"
              }}>
                <span style={{ color: "#888", fontSize: 12 }}>
                  AI Builder
                </span>
                <button
                  onClick={sendMessage}
                  disabled={loading}
                  style={{
                    background: "#8b5cf6", color: "white",
                    border: 0, borderRadius: 8, padding: 10,
                    cursor: "pointer", opacity: loading ? 0.5 : 1
                  }}
                >
                  <Send size={17} />
                </button>
              </div>
            </div>
          </div>

          <div style={{
            display: "flex", flexDirection: "column",
            padding: 18, minWidth: 0
          }}>
            <div style={{
              display: "flex", gap: 8,
              borderBottom: "1px solid #292a30", paddingBottom: 14
            }}>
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
                  {t === "Preview" ? <Eye size={15} /> : <Code size={15} />}
                  {t}
                </button>
              ))}
            </div>

            <div style={{
              flex: 1, display: "grid",
              placeItems: "center", textAlign: "center", color: "#777"
            }}>
              <div>
                <Sparkles size={38} color="#a78bfa" />
                <div style={{
                  fontSize: 18, color: "#ddd", marginBottom: 8
                }}>
                  {tab === "Preview"
                    ? "La tua anteprima apparirà qui"
                    : "Il codice apparirà qui"}
                </div>
                <div style={{ fontSize: 13 }}>
                  Il collegamento AI è pronto per essere testato.
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

const buttonStyle = {
  display: "flex", alignItems: "center",
  justifyContent: "center", gap: 8,
  background: "#202027", color: "#eee",
  border: "1px solid #35353d", borderRadius: 8,
  padding: "10px 12px", cursor: "pointer", fontSize: 13
};
