
"use client";

import { useState } from "react";
import { Sparkles, Plus, MessageSquare, Settings, Send, Globe, Code, Eye, Rocket } from "lucide-react";

export default function Home() {
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState([]);
  const [tab, setTab] = useState("Preview");

  function sendMessage() {
    if (!prompt.trim()) return;
    setMessages([...messages, prompt]);
    setPrompt("");
  }

  return (
    <main style={{minHeight:"100vh",background:"#0c0d10",color:"#f5f5f5",display:"flex",fontFamily:"Arial,sans-serif"}}>
      <aside style={{width:245,borderRight:"1px solid #25262b",padding:18,display:"flex",flexDirection:"column",gap:22}}>
        <div style={{fontSize:21,fontWeight:700,display:"flex",gap:9,alignItems:"center"}}>
          <Sparkles color="#a78bfa"/> AI Studio
        </div>
        <button style={buttonStyle}><Plus size={16}/> Nuovo progetto</button>
        <div style={{color:"#85858e",fontSize:12}}>WORKSPACE</div>
        <div style={{background:"#202027",padding:12,borderRadius:9}}>⌘  I miei progetti</div>
        <div style={{color:"#85858e",fontSize:12}}>RECENTI</div>
        <div style={{color:"#aaa",fontSize:13}}>Nessun progetto</div>
        <div style={{marginTop:"auto",borderTop:"1px solid #292a30",paddingTop:18,display:"flex",gap:10,color:"#aaa"}}>
          <Settings size={18}/> Impostazioni
        </div>
      </aside>

      <section style={{flex:1,display:"flex",flexDirection:"column",minWidth:0}}>
        <header style={{height:65,borderBottom:"1px solid #25262b",display:"flex",alignItems:"center",justifyContent:"space-between",padding:"0 24px"}}>
          <strong>AI Studio Private <span style={{color:"#888",fontWeight:400}}> / Nuovo progetto</span></strong>
          <div style={{display:"flex",gap:10}}>
            <button style={buttonStyle}><Globe size={15}/> Pubblica</button>
            <button style={{...buttonStyle,background:"#8b5cf6",border:0}}><Rocket size={15}/> Deploy</button>
          </div>
        </header>

        <div style={{display:"grid",gridTemplateColumns:"minmax(320px, 42%) 1fr",flex:1,minHeight:0}}>
          <div style={{padding:24,borderRight:"1px solid #25262b",display:"flex",flexDirection:"column",gap:18}}>
            <div style={{fontSize:20,fontWeight:600}}>Cosa vuoi creare?</div>
            <div style={{color:"#999",fontSize:13,lineHeight:1.6}}>Descrivi la tua idea e AI Studio ti aiuterà a trasformarla in un sito web.</div>
            {messages.map((m,i)=><div key={i} style={{background:"#202027",padding:14,borderRadius:12,fontSize:14}}>{m}</div>)}
            <div style={{marginTop:"auto",background:"#17181d",border:"1px solid #35353d",borderRadius:13,padding:12}}>
              <textarea value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder="Crea un sito web moderno per..." style={{width:"100%",height:105,resize:"vertical",background:"transparent",border:0,outline:0,color:"white",fontSize:14}}/>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                <span style={{color:"#888",fontSize:12}}>AI Builder</span>
                <button onClick={sendMessage} style={{background:"#8b5cf6",color:"white",border:0,borderRadius:8,padding:10,cursor:"pointer"}}><Send size={17}/></button>
              </div>
            </div>
          </div>

          <div style={{display:"flex",flexDirection:"column",padding:18,minWidth:0}}>
            <div style={{display:"flex",gap:8,borderBottom:"1px solid #292a30",paddingBottom:14}}>
              {["Preview","Code"].map(t=><button key={t} onClick={()=>setTab(t)} style={{...buttonStyle,background:tab===t?"#292631":"transparent",color:tab===t?"white":"#999"}}>{t==="Preview"?<Eye size={15}/>:<Code size={15}/>} {t}</button>)}
            </div>
            <div style={{flex:1,display:"grid",placeItems:"center",textAlign:"center",color:"#777"}}>
              <div>
                <div style={{margin:"auto auto 18px",background:"#1d1b28",width:65,height:65,borderRadius:18,display:"grid",placeItems:"center"}}><Sparkles size={30} color="#a78bfa"/></div>
                <div style={{fontSize:18,color:"#ddd",marginBottom:8}}>{tab==="Preview"?"La tua anteprima apparirà qui":"Il codice apparirà qui"}</div>
                <div style={{fontSize:13}}>Descrivi un progetto per iniziare a costruire.</div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

const buttonStyle = {
  display:"flex",alignItems:"center",justifyContent:"center",gap:8,
  background:"#202027",color:"#eee",border:"1px solid #35353d",
  borderRadius:8,padding:"10px 12px",cursor:"pointer",fontSize:13
};
