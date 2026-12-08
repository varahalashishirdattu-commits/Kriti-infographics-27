"use client";
import {useState} from "react";
import {createClient} from "@/lib/supabase/client";
type P={id:string;number:number;title:string};
export default function AdminClient({presentations,initialState}:{presentations:P[];initialState:any}) {
 const [active,setActive]=useState(initialState?.active_presentation_id||"");
 const [accepting,setAccepting]=useState(!!initialState?.is_accepting);
 const [notice,setNotice]=useState("");
 const [number,setNumber]=useState("1"); const [title,setTitle]=useState("");
 const [csv,setCsv]=useState("");
 const [busy,setBusy]=useState(false); const supabase=createClient();
 async function activate(id:string|null,open:boolean){
  setBusy(true);setNotice("");
  const {error}=await supabase.from("event_state").update({active_presentation_id:id,is_accepting:open,updated_at:new Date().toISOString()}).eq("id",1);
  setBusy(false);if(error){setNotice(error.message);return;}
  setActive(id||"");setAccepting(open);setNotice(open?"Presentation opened for answers.":"Answers closed.");
 }
 async function addPresentation(){
  const n=Number(number);if(!n||n<1||n>30||!title.trim()){setNotice("Enter a presentation number (1–30) and title.");return;}
  const {error}=await supabase.from("presentations").upsert({number:n,title:title.trim()},{onConflict:"number"});
  setNotice(error?error.message:"Presentation saved.");if(!error){setTitle("");window.location.reload();}
 }
 async function importQuestions(){
  // CSV columns: presentation_number,question,option_a,option_b,option_c,option_d,correct_option (A/B/C/D)
  const rows=csv.trim().split(/\r?\n/).slice(1).map(line=>line.split(","));
  if(!rows.length){setNotice("Paste CSV rows after a header row.");return;}
  const map=new Map(presentations.map(p=>[p.number,p.id]));
  const payload:any[]=[];
  for(const r of rows){if(r.length<7)continue;const pid=map.get(Number(r[0]));const correct="ABCD".indexOf((r[6]||"").trim().toUpperCase());if(!pid||correct<0)continue;payload.push({presentation_id:pid,question_text:r[1],options:r.slice(2,6),correct_option:correct,position:payload.filter(x=>x.presentation_id===pid).length+1});}
  if(payload.length!==150){setNotice(`Parsed ${payload.length} valid questions. Import requires exactly 150 valid rows (5 per presentation).`);return;}
  setBusy(true);const {error}=await supabase.from("questions").upsert(payload,{onConflict:"presentation_id,position"});setBusy(false);setNotice(error?error.message:"150 questions imported successfully.");
 }
 return <><div className="grid">
  <div className="card"><div className="stat">{presentations.length}</div><h3>Presentations loaded</h3></div>
  <div className="card"><div className="stat">{accepting?"OPEN":"CLOSED"}</div><h3>Answer window</h3></div>
  <div className="card"><div className="stat">150</div><h3>Target questions</h3></div>
 </div>
 <section className="panel"><h2>Presentation control</h2><div className="field"><label>Choose presentation</label><select value={active} onChange={e=>setActive(e.target.value)}><option value="">Select presentation</option>{presentations.map(p=><option key={p.id} value={p.id}>#{p.number} — {p.title}</option>)}</select></div>
 <div className="row"><button className="btn" disabled={busy||!active} onClick={()=>activate(active,true)}>Open for answers</button><button className="btn secondary" disabled={busy} onClick={()=>activate(active||null,false)}>Close answers</button><button className="btn danger" disabled={busy} onClick={()=>activate(null,false)}>Close all</button></div></section>
 <section className="panel"><h2>Add / update presentation</h2><div className="grid"><div className="field"><label>Presentation number</label><input type="number" min="1" max="30" value={number} onChange={e=>setNumber(e.target.value)}/></div><div className="field"><label>Presentation title</label><input value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Spot the hidden sign"/></div></div><button className="btn" onClick={addPresentation}>Save presentation</button></section>
 <section className="panel"><h2>Bulk question import</h2><p className="muted">Paste CSV with columns: presentation_number, question, option_a, option_b, option_c, option_d, correct_option. Use simple comma-separated values; avoid commas inside question text or options. Exactly five rows per presentation.</p><div className="field"><label>Question CSV</label><textarea value={csv} onChange={e=>setCsv(e.target.value)} placeholder="presentation_number,question,option_a,option_b,option_c,option_d,correct_option"/></div><button className="btn" disabled={busy} onClick={importQuestions}>Import 150 questions</button></section>
 <section className="panel"><h2>Final results</h2><p className="muted">Rankings stay hidden from delegates until the organiser chooses to reveal them.</p><button className="btn secondary" onClick={()=>location.href="/admin/results"}>Open results & export</button></section>
 {notice&&<div className="notice">{notice}</div>}
 </>;
}
