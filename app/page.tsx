import Link from "next/link";
import { getUser } from "@/lib/auth";

export default async function Home() {
  const { user } = await getUser();
  return (
    <main style={{ minHeight: "100vh", background: "#080f1e", color: "#f8fafc", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "24px", textAlign: "center" }}>
      <div style={{ fontSize: "18px", fontWeight: 800, letterSpacing: "0.14em", marginBottom: "28px" }}>
        KRITI <span style={{ color: "#22d3ee" }}>’27</span>
      </div>
      <h1 style={{ fontSize: "clamp(28px, 6vw, 44px)", fontWeight: 900, letterSpacing: "0.04em", margin: "0 0 8px" }}>
        DELEGATE CONSOLE
      </h1>
      <p style={{ fontSize: "20px", color: "#cbd5e1", margin: "0 0 14px", fontWeight: 500 }}>
        Your challenge
      </p>
      <div style={{ background: "rgba(34, 211, 238, 0.12)", border: "1px solid rgba(34, 211, 238, 0.35)", color: "#38bdf8", padding: "8px 18px", borderRadius: "999px", fontSize: "15px", fontWeight: 600, marginBottom: "36px" }}>
        Answer it and win exciting prizes
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", justifyContent: "center" }}>
        <Link
          href={user ? "/challenge" : "/login"}
          style={{ background: "#22d3ee", color: "#06101f", fontWeight: 800, padding: "14px 28px", borderRadius: "12px", textDecoration: "none", fontSize: "16px", boxShadow: "0 0 24px rgba(34, 211, 238, 0.35)" }}
        >
          {user ? "Open Delegate Console" : "Sign in to participate"}
        </Link>
        <Link
          href="/results"
          style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.14)", color: "#e2e8f0", fontWeight: 600, padding: "14px 22px", borderRadius: "12px", textDecoration: "none", fontSize: "15px" }}
        >
          Leaderboard
        </Link>
      </div>
    </main>
  );
}
