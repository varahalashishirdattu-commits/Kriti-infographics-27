import Link from "next/link";
import { getUser } from "@/lib/auth";

export default async function Home() {
  const { user } = await getUser();
  return (
    <main style={{ minHeight: "100vh", background: "radial-gradient(circle at top, #29090d 0%, #070607 65%)", color: "#ffffff", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "24px", textAlign: "center" }}>
      <div style={{ fontSize: "18px", fontWeight: 900, letterSpacing: "0.16em", marginBottom: "28px" }}>
        KRITI <span style={{ color: "#ef4444" }}>’27</span>
      </div>
      <h1 style={{ fontSize: "clamp(30px, 6vw, 46px)", fontWeight: 900, letterSpacing: "0.05em", margin: "0 0 8px", color: "#ffffff" }}>
        DELEGATE CONSOLE
      </h1>
      <p style={{ fontSize: "20px", color: "#e7e2dd", margin: "0 0 14px", fontWeight: 500 }}>
        Your challenge
      </p>
      <div style={{ background: "rgba(220, 38, 38, 0.16)", border: "1px solid rgba(239, 68, 68, 0.45)", color: "#fca5a5", padding: "8px 18px", borderRadius: "999px", fontSize: "15px", fontWeight: 700, marginBottom: "36px" }}>
        Answer it and win exciting prizes
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", justifyContent: "center" }}>
        <Link
          href={user ? "/challenge" : "/login"}
          style={{ background: "#dc2626", color: "#ffffff", fontWeight: 800, padding: "14px 28px", borderRadius: "12px", textDecoration: "none", fontSize: "16px", boxShadow: "0 0 26px rgba(220, 38, 38, 0.4)" }}
        >
          {user ? "Open Delegate Console" : "Sign in to participate"}
        </Link>
        <Link
          href="/results"
          style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.22)", color: "#ffffff", fontWeight: 700, padding: "14px 22px", borderRadius: "12px", textDecoration: "none", fontSize: "15px" }}
        >
          Leaderboard
        </Link>
      </div>
    </main>
  );
}
