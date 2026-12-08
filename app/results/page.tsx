import Link from "next/link";
import {getUser} from "@/lib/auth";
export default async function Results(){
 const {supabase,user}=await getUser();
 const {data,error}=await supabase.rpc("get_public_results");
 if(error || !data)return <main className="shell"><nav className="nav"><Link className="brand" href="/">KRITI<span> ’27</span></Link></nav><div className="panel"><div className="eyebrow">FINAL RESULTS</div><h1 style={{fontFamily:"Space Grotesk"}}>The results are not revealed yet.</h1><p className="muted">The organising team will publish both rankings after the challenge ends.</p></div></main>;
 return <main className="shell"><nav className="nav"><Link className="brand" href="/">KRITI<span> ’27</span></Link></nav><div className="eyebrow">KRITI ’27 · WINNERS</div><h1 style={{fontFamily:"Space Grotesk",fontSize:48}}>Final leaderboard</h1>
 <div className="panel"><h2>Most understandable infographic</h2>{(data?.presenters||[]).slice(0,10).map((p:any,i:number)=><div className="between" style={{padding:12,borderBottom:"1px solid #263650"}} key={p.presentation_id}><span>#{i+1} · {p.title}</span><strong>{p.correct_total}</strong></div>)}</div>
 <div className="panel"><h2>Top delegates</h2>{(data?.delegates||[]).slice(0,10).map((d:any,i:number)=><div className="between" style={{padding:12,borderBottom:"1px solid #263650"}} key={d.user_id}><span>#{i+1} · {d.display_name}</span><strong>{d.score}/150</strong></div>)}</div></main>;
}
