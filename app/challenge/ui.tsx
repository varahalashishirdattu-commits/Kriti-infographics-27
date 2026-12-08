"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
type P={id:string;number:number;title:string};
type Q={id:string;question_text:string;options:string[];position:number};
export default function ChallengeClient({activeId,presentations,done}:{activeId:string|null;presentations:P[];done:string[]}) {
 const [questions,setQuestions]=useState<Q[]>([]); const [answers,setAnswers]=useState<Record<string,number>>({});
 const [busy,setBusy]=useState(false); const [message,setMessage]=useState(""); const [selected,setSelected]=useState(activeId);
 const supabase=createClient();
 useEffect(()=>{setSelected(activeId)},[activeId]);
 useEffect(()=>{if(!selected)return; supabase.from("questions_public").select("id,question_text,options,position").eq("presentation_id",selected).order("position").then(({data})=>setQuestions(data||[]));},[selected]);
 const presentation=presentations.find(p=>p.id===selected);
 async function submit(){
   if(questions.length!==5||Object.keys(answers).length!==5){setMessage("Please answer all five questions.");return;}
   setBusy(true);setMessage("");
   const {data,error}=await supabase.rpc("submit_presentation_answers",{p_presentation_id:selected,p_answers:questions.map(q=>({question_id:q.id,selected_option:answers[q.id]}))});
   setBusy(false);
   if(error){setMessage(error.message);return;}
   setMessage("Your answers have been submitted and locked. Thank you.");
   window.location.reload();
 }
 return <div className="panel">
   {done.includes(selected||"")?<div className="notice">You have already submitted this presentation. Your answers are locked.</div>:null}
   {!activeId?<div className="notice">No presentation is currently accepting answers. Please wait for the organiser to open the next set.</div>:null}
   {activeId&&presentation&&<><div className="between"><div><div className="eyebrow">NOW OPEN · PRESENTATION {presentation.number}</div><h2 style={{fontFamily:"Space Grotesk"}}>{presentation.title}</h2></div><span className="pill">5 QUESTIONS</span></div>
     {questions.length!==5?<div className="notice">Questions are being prepared. Refresh in a moment.</div>:questions.map((q,i)=><div className="question" key={q.id}><strong>{i+1}. {q.question_text}</strong>{q.options.map((o,j)=><label className="option" key={j}><input type="radio" name={q.id} checked={answers[q.id]===j} onChange={()=>setAnswers(a=>({...a,[q.id]:j}))}/>{o}</label>)}</div>)}
     <button className="btn" style={{marginTop:20}} disabled={busy||done.includes(activeId)||questions.length!==5} onClick={submit}>{busy?"Submitting…":"Submit answers"}</button>
   </>}
   {message&&<div className="notice">{message}</div>}
   <h3 style={{marginTop:28}}>Presentation progress</h3><div className="grid">{presentations.map(p=><div className="card" key={p.id} style={{padding:13}}><div className="between"><strong>#{p.number}</strong><span className="pill">{done.includes(p.id)?"Submitted":p.id===activeId?"Open":"Locked"}</span></div><div className="muted" style={{fontSize:12,marginTop:8}}>{p.title}</div></div>)}</div>
 </div>;
}
