"use client";
import {useState} from "react";
import {createClient} from "@/lib/supabase/client";
export default function ResultsClient({results,revealed}:{results:any[];revealed:boolean}){
 const [show,setShow]=useState(revealed);const [msg,setMsg]=useState("");const supabase=createClient();
 const presenter=[...(results?.presentations||[])].sort((a:any,b:any)=>b.correct_total-a.correct_total);
 const delegateRank=[...(results?.delegates||[])].sort((a:any,b:any)=>b.score-a.score);
 async function reveal(value:boolean){const {error}=await supabase.from("event_state").update({results_revealed:value}).eq("id",1);setMsg(error?error.message:(value?"Results are now revealed to delegates.":"Results are hidden."));if(!error)setShow(value);}
 function download(){
  const rows=[["Category","Rank","Name / Presentation","Score"],...presenter.map((p,i)=>["Presenter",i+1,p.title,p.correct_total]),...delegateRank.map((d,i)=>["Delegate",i+1,d.display_name||"Delegate",d.score])];
  const csv=rows.map(r=>r.map(v=>`"${String(v??"").replaceAll('"','""')}"`).join(",")).join("\n");
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));a.download="kriti-27-final-results.csv";a.click();URL.revokeObjectURL(a.href);
 }
 return <><div className="row"><button className="btn" onClick={()=>reveal(true)}>Reveal final rankings</button><button className="btn secondary" onClick={()=>reveal(false)}>Hide rankings</button><button className="btn secondary" onClick={download}>Export CSV</button></div><div className="notice">{show?"Results are visible to delegates.":"Results are currently hidden from delegates."}</div>
 <section className="panel"><h2>Category 1 · Most understandable infographic</h2><p className="muted">Total correct responses across the five questions for each presentation.</p><table className="table"><thead><tr><th>Rank</th><th>Presentation</th><th>Correct answers</th></tr></thead><tbody>{presenter.map((p,i)=><tr key={p.presentation_id}><td>{i+1}</td><td>{p.title}</td><td>{p.correct_total}</td></tr>)}</tbody></table></section>
 <section className="panel"><h2>Category 2 · Top delegates</h2><p className="muted">Total correct answers across all submitted presentations. Maximum possible: 150.</p><table className="table"><thead><tr><th>Rank</th><th>Delegate</th><th>Score</th></tr></thead><tbody>{delegateRank.map((d,i)=><tr key={d.user_id}><td>{i+1}</td><td>{d.display_name||"Delegate"}</td><td>{d.score}/150</td></tr>)}</tbody></table></section>{msg&&<div className="notice">{msg}</div>}</>;
}
