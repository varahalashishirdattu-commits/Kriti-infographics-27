import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser,isAdmin } from "@/lib/auth";
import AdminClient from "./ui";
export default async function Admin() {
 const {supabase,user}=await getUser();
 if(!user)redirect("/login");
 if(!isAdmin(user.email))redirect("/challenge");
 const [{data:presentations},{data:state}] = await Promise.all([
  supabase.from("presentations").select("id,number,title").order("number"),
  supabase.from("event_state").select("*").eq("id",1).maybeSingle()
 ]);
 return <main className="shell"><nav className="nav"><Link className="brand" href="/">KRITI<span> ’27</span></Link><span className="pill">ADMIN · {user.email}</span></nav>
  <div className="eyebrow">ORGANISER CONTROL ROOM</div><h1 style={{fontFamily:"Space Grotesk",fontSize:42}}>Event controls</h1>
  <p className="sub">Load presentations and questions, open one presentation at a time, close it, and reveal final rankings after the event.</p>
  <AdminClient presentations={presentations||[]} initialState={state}/>
 </main>;
}
