import Link from "next/link";
import {redirect} from "next/navigation";
import {getUser,isAdmin} from "@/lib/auth";
import ResultsClient from "./ui";
export default async function ResultsAdmin(){
 const {supabase,user}=await getUser();if(!user)redirect("/login");if(!isAdmin(user.email))redirect("/challenge");
 const [{data:presentations},{data:state}] = await Promise.all([
  supabase.from("presentations").select("id,number,title").order("number"),
  supabase.from("event_state").select("results_revealed").eq("id",1).maybeSingle()
 ]);
 const {data:results,error}=await supabase.rpc("get_admin_results");
 return <main className="shell"><nav className="nav"><Link className="brand" href="/admin">KRITI<span> ’27</span></Link><span className="pill">FINAL RESULTS</span></nav>
 <div className="eyebrow">ORGANISER ONLY</div><h1 style={{fontFamily:"Space Grotesk",fontSize:42}}>Results & awards</h1>
 {error?<div className="notice error">{error.message}</div>:<ResultsClient results={results||[]} revealed={!!state?.results_revealed}/>}
 </main>;
}
