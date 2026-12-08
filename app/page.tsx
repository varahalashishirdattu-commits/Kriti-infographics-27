import Link from "next/link";
import { getUser } from "@/lib/auth";
export default async function Home() {
  const { user } = await getUser();
  return <main className="shell">
    <nav className="nav"><div className="brand">KRITI<span> ’27</span></div><span className="pill">UG POSTER PRESENTATION</span></nav>
    <section className="hero"><div className="eyebrow">AUDIENCE-POWERED LEARNING</div>
      <h1>Understand it.<br/><em>Answer it.</em></h1>
      <p className="sub">Thirty infographics. One hundred and fifty questions. Your attention helps recognise the clearest scientific communication — and your knowledge could put you on the leaderboard.</p>
      <div className="row" style={{marginTop:28}}>
        <Link className="btn" href={user ? "/challenge" : "/login"}>{user ? "Enter challenge" : "Sign in to participate"}</Link>
        <Link className="btn secondary" href="/results">Final results</Link>
      </div>
    </section>
    <section className="grid">
      <div className="card"><div className="stat">30</div><h3>Presentations</h3><p className="muted">Five questions after each infographic.</p></div>
      <div className="card"><div className="stat">150</div><h3>Questions</h3><p className="muted">One attempt per presentation.</p></div>
      <div className="card"><div className="stat">2</div><h3>Recognition awards</h3><p className="muted">One for presenters, one for the audience.</p></div>
    </section>
    <p className="footer">KRITI ’27 · Kakatiya Medical College · Audience challenge</p>
  </main>;
}
