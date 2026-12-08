import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import ChallengeClient from "./ui";
export default async function Challenge() {
  const {supabase,user}=await getUser();
  if(!user) redirect("/login");
  const [{data:active},{data:presentations},{data:submissions}] = await Promise.all([
    supabase.from("event_state").select("active_presentation_id, is_accepting").eq("id",1).maybeSingle(),
    supabase.from("presentations").select("id, number, title").order("number"),
    supabase.from("submissions").select("presentation_id").eq("user_id",user.id)
  ]);
  const done = new Set((submissions||[]).map(s=>s.presentation_id));
  return <main className="shell"><nav className="nav"><Link className="brand" href="/">KRITI<span> ’27</span></Link><span className="pill">{user.email}</span></nav>
    <div className="eyebrow">DELEGATE CONSOLE</div><h1 style={{fontFamily:"Space Grotesk",fontSize:42}}>Your challenge</h1>
    <p className="sub">Questions appear only after the organising team opens the corresponding presentation. Submit once; answers cannot be edited.</p>
    <ChallengeClient activeId={active?.is_accepting?active.active_presentation_id:null} presentations={presentations||[]} done={[...done]}/>
  </main>;
}
