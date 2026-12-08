"use client";
import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
export default function Login() {
  const [busy,setBusy] = useState(false); const [error,setError] = useState("");
  async function signIn() {
    setBusy(true); setError("");
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider:"google",
      options:{ redirectTo:`${window.location.origin}/auth/callback` }
    });
    if(error){setError(error.message);setBusy(false);}
  }
  return <main className="shell"><nav className="nav"><Link className="brand" href="/">KRITI<span> ’27</span></Link><span className="pill">DELEGATE ACCESS</span></nav>
    <div className="panel" style={{maxWidth:520,margin:"60px auto"}}>
      <div className="eyebrow">WELCOME DELEGATE</div><h1 style={{fontFamily:"Space Grotesk"}}>Sign in to participate</h1>
      <p className="muted">Use the Google account you will use throughout the challenge. One account can submit one response for each presentation.</p>
      <button className="btn" style={{width:"100%",marginTop:18}} onClick={signIn} disabled={busy}>{busy?"Connecting…":"Continue with Google"}</button>
      {error&&<div className="notice error">{error}</div>}
      <p className="muted" style={{fontSize:12,marginTop:20}}>Your email is used to maintain one consistent participant identity. It will not be displayed on the public leaderboard.</p>
    </div></main>;
}
