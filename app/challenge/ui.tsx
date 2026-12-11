"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type P = { id: string; number: number; title: string };
type Q = { id: string; position: number; question_text: string; options: string[] };

export default function ChallengeClient({
  activeId,
  initialAccepting = false,
  presentations,
  done: initialDone,
}: {
  activeId: string | null;
  initialAccepting?: boolean;
  presentations: P[];
  done: string[];
}) {
  const [supabase] = useState(() => createClient());
  const [liveId, setLiveId] = useState<string | null>(activeId);
  const [isAccepting, setIsAccepting] = useState<boolean>(initialAccepting);
  const [opened, setOpened] = useState<boolean>(false);
  const [questions, setQuestions] = useState<Q[]>([]);
  const [qIndex, setQIndex] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [done, setDone] = useState<string[]>(initialDone);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const syncState = async () => {
      const { data } = await supabase
        .from("event_state")
        .select("active_presentation_id, is_accepting")
        .eq("id", 1)
        .maybeSingle();
      if (!mounted || !data) return;
      const open = Boolean(data.is_accepting && data.active_presentation_id);
      setIsAccepting(open);
      setLiveId((prev) => {
        const nextId = open ? data.active_presentation_id : null;
        if (prev !== nextId) {
          setOpened(false);
          setQIndex(0);
          setAnswers({});
          setErrorMsg(null);
        }
        return nextId;
      });
    };

    const channel = supabase
      .channel("delegate-event-state")
      .on("postgres_changes", { event: "*", schema: "public", table: "event_state" }, syncState)
      .subscribe();

    const interval = setInterval(syncState, 4000);
    return () => {
      mounted = false;
      clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, [supabase]);

  useEffect(() => {
    if (!liveId || !isAccepting) return;
    let mounted = true;
    const loadQuestions = async () => {
      const { data } = await supabase
        .from("questions_public")
        .select("id, position, question_text, options")
        .eq("presentation_id", liveId)
        .order("position");
      if (mounted) {
        const list = (data as Q[]) || [];
        setQuestions(list);
        setQIndex((idx) => (idx >= list.length ? 0 : idx));
      }
    };
    loadQuestions();
    const interval = setInterval(loadQuestions, 5000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [liveId, isAccepting, supabase]);

  const activePresentation = isAccepting && liveId
    ? presentations.find((p) => p.id === liveId) || null
    : null;

  const visibleQuestions = activePresentation ? questions : [];
  const alreadySubmitted = activePresentation ? done.includes(activePresentation.id) : false;
  const currentQ = visibleQuestions[qIndex] || null;
  const allAnswered = visibleQuestions.length > 0 && visibleQuestions.every((q) => typeof answers[q.id] === "number");

  async function handleSubmit() {
    if (!activePresentation || !allAnswered || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    const { error } = await supabase.rpc("submit_presentation_answers", {
      p_presentation_id: activePresentation.id,
      p_answers: visibleQuestions.map((q) => ({
        question_id: q.id,
        selected_option: answers[q.id],
      })),
    });
    setSubmitting(false);
    if (error) {
      setErrorMsg(error.message);
      return;
    }
    setDone((prev) => [...prev, activePresentation.id]);
  }

  return (
    <main style={{ minHeight: "100vh", background: "radial-gradient(circle at top, #29090d 0%, #070607 68%)", color: "#ffffff", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "20px 16px 24px" }}>
      <div style={{ maxWidth: "520px", width: "100%", margin: "0 auto" }}>
        <header style={{ textAlign: "center", paddingBottom: "18px", borderBottom: "1px solid rgba(255,255,255,0.12)", marginBottom: "22px" }}>
          <div style={{ fontSize: "17px", fontWeight: 900, letterSpacing: "0.16em", marginBottom: "14px" }}>
            KRITI <span style={{ color: "#ef4444" }}>’27</span>
          </div>
          <h1 style={{ fontSize: "27px", fontWeight: 900, letterSpacing: "0.05em", margin: "0 0 4px", color: "#ffffff" }}>
            DELEGATE CONSOLE
          </h1>
          <p style={{ fontSize: "16px", color: "#e7e2dd", margin: "0 0 10px" }}>
            Your challenge
          </p>
          <div style={{ display: "inline-block", background: "rgba(220, 38, 38, 0.16)", border: "1px solid rgba(239, 68, 68, 0.45)", color: "#fca5a5", padding: "6px 14px", borderRadius: "999px", fontSize: "13px", fontWeight: 700 }}>
            Answer it and win exciting prizes
          </div>
        </header>

        {!activePresentation ? (
          <section style={{ background: "rgba(18, 12, 14, 0.88)", border: "1px solid rgba(255,255,255,0.14)", borderRadius: "20px", padding: "36px 22px", textAlign: "center", marginTop: "12px" }}>
            <div style={{ width: "64px", height: "64px", borderRadius: "999px", margin: "0 auto 18px", background: "rgba(220, 38, 38, 0.14)", border: "2px solid rgba(239, 68, 68, 0.55)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "26px" }}>
              🔒
            </div>
            <h2 style={{ fontSize: "21px", fontWeight: 800, margin: "0 0 8px", color: "#ffffff" }}>
              Waiting for presentation to begin...
            </h2>
            <p style={{ fontSize: "14px", color: "#a8a29e", margin: 0, lineHeight: 1.5 }}>
              The organiser has not unlocked a presentation yet.
            </p>
          </section>
        ) : (
          <div>
            <button
              type="button"
              onClick={() => setOpened(true)}
              style={{ width: "100%", textAlign: "left", background: "rgba(38, 13, 17, 0.88)", border: "1.5px solid #dc2626", borderRadius: "16px", padding: "14px 16px", marginBottom: "16px", cursor: "pointer", boxShadow: "0 0 24px rgba(220, 38, 38, 0.25)", color: "#ffffff" }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "4px" }}>
                <span style={{ fontSize: "12px", fontWeight: 900, color: "#ef4444", letterSpacing: "0.06em" }}>
                  ● LIVE NOW: PRESENTATION #{activePresentation.number}
                </span>
                {!opened && !alreadySubmitted && (
                  <span style={{ fontSize: "12px", color: "#ffffff", fontWeight: 800 }}>Tap to answer →</span>
                )}
              </div>
              <div style={{ fontSize: "18px", fontWeight: 800, color: "#ffffff" }}>{activePresentation.title}</div>
            </button>

            {alreadySubmitted ? (
              <div style={{ background: "rgba(255, 255, 255, 0.06)", border: "1.5px solid #ffffff", borderRadius: "18px", padding: "28px 20px", textAlign: "center" }}>
                <div style={{ fontSize: "30px", marginBottom: "10px" }}>✅</div>
                <h3 style={{ fontSize: "19px", fontWeight: 800, margin: "0 0 6px", color: "#ffffff" }}>Response Recorded</h3>
                <p style={{ fontSize: "14px", color: "#e7e2dd", margin: 0 }}>
                  Your answers for Presentation #{activePresentation.number} are locked in.
                </p>
              </div>
            ) : !opened ? (
              <button
                type="button"
                onClick={() => setOpened(true)}
                style={{ width: "100%", background: "#dc2626", color: "#ffffff", fontWeight: 900, fontSize: "16px", padding: "16px", borderRadius: "14px", border: "none", cursor: "pointer", boxShadow: "0 0 26px rgba(220, 38, 38, 0.42)" }}
              >
                Tap Presentation #{activePresentation.number} to Answer
              </button>
            ) : visibleQuestions.length === 0 ? (
              <div style={{ background: "rgba(18, 12, 14, 0.85)", border: "1px solid rgba(255,255,255,0.14)", borderRadius: "18px", padding: "24px", textAlign: "center", color: "#a8a29e" }}>
                Loading questions...
              </div>
            ) : currentQ ? (
              <div style={{ background: "rgba(18, 12, 14, 0.92)", border: "1px solid rgba(255,255,255,0.16)", borderRadius: "18px", padding: "18px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", color: "#d6d3d1", marginBottom: "8px" }}>
                  <span>Question {qIndex + 1} of {visibleQuestions.length}</span>
                  <span>{Math.round(((qIndex + 1) / visibleQuestions.length) * 100)}%</span>
                </div>
                <div style={{ height: "6px", background: "rgba(255,255,255,0.12)", borderRadius: "999px", overflow: "hidden", marginBottom: "16px" }}>
                  <div style={{ width: `${((qIndex + 1) / visibleQuestions.length) * 100}%`, height: "100%", background: "#dc2626", transition: "width 0.2s" }} />
                </div>

                <div style={{ display: "flex", gap: "6px", marginBottom: "14px" }}>
                  {visibleQuestions.map((q, idx) => {
                    const answered = typeof answers[q.id] === "number";
                    const active = idx === qIndex;
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setQIndex(idx)}
                        style={{
                          flex: 1,
                          padding: "7px 0",
                          borderRadius: "8px",
                          fontSize: "13px",
                          fontWeight: 800,
                          cursor: "pointer",
                          border: active ? "1.5px solid #ef4444" : "1px solid rgba(255,255,255,0.16)",
                          background: answered ? "rgba(220, 38, 38, 0.28)" : "rgba(255,255,255,0.04)",
                          color: active || answered ? "#ffffff" : "#a8a29e",
                        }}
                      >
                        Q{idx + 1}
                      </button>
                    );
                  })}
                </div>

                <p style={{ fontSize: "17px", fontWeight: 700, lineHeight: 1.45, margin: "0 0 16px", color: "#ffffff" }}>
                  {currentQ.question_text}
                </p>

                <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "18px" }}>
                  {currentQ.options.map((opt, idx) => {
                    const selected = answers[currentQ.id] === idx;
                    const label = ["A", "B", "C", "D"][idx] || String(idx + 1);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [currentQ.id]: idx }))}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "12px",
                          width: "100%",
                          textAlign: "left",
                          padding: "13px 14px",
                          borderRadius: "12px",
                          border: selected ? "1.5px solid #ef4444" : "1px solid rgba(255,255,255,0.16)",
                          background: selected ? "rgba(220, 38, 38, 0.22)" : "rgba(255,255,255,0.03)",
                          color: "#ffffff",
                          cursor: "pointer",
                          fontSize: "15px",
                        }}
                      >
                        <span style={{
                          width: "26px",
                          height: "26px",
                          borderRadius: "999px",
                          flexShrink: 0,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: "12px",
                          fontWeight: 900,
                          border: selected ? "2px solid #ef4444" : "1px solid rgba(255,255,255,0.35)",
                          background: selected ? "#dc2626" : "transparent",
                          color: "#ffffff",
                        }}>
                          {label}
                        </span>
                        <span>{opt}</span>
                      </button>
                    );
                  })}
                </div>

                {errorMsg && (
                  <p style={{ color: "#fca5a5", fontSize: "13px", margin: "0 0 12px" }}>{errorMsg}</p>
                )}

                <div style={{ display: "flex", gap: "10px" }}>
                  {qIndex > 0 && (
                    <button
                      type="button"
                      onClick={() => setQIndex((i) => Math.max(0, i - 1))}
                      style={{ flex: 1, padding: "13px", borderRadius: "12px", border: "1px solid rgba(255,255,255,0.22)", background: "rgba(255,255,255,0.06)", color: "#ffffff", fontWeight: 700, cursor: "pointer" }}
                    >
                      Previous
                    </button>
                  )}
                  {qIndex < visibleQuestions.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => setQIndex((i) => Math.min(visibleQuestions.length - 1, i + 1))}
                      style={{ flex: 2, padding: "13px", borderRadius: "12px", border: "none", background: "#dc2626", color: "#ffffff", fontWeight: 900, fontSize: "15px", cursor: "pointer" }}
                    >
                      Next Question →
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!allAnswered || submitting}
                      onClick={handleSubmit}
                      style={{
                        flex: 2,
                        padding: "13px",
                        borderRadius: "12px",
                        border: "none",
                        background: allAnswered ? "#dc2626" : "rgba(220, 38, 38, 0.25)",
                        color: allAnswered ? "#ffffff" : "#a8a29e",
                        fontWeight: 900,
                        fontSize: "15px",
                        cursor: allAnswered ? "pointer" : "not-allowed",
                        boxShadow: allAnswered ? "0 0 24px rgba(220, 38, 38, 0.4)" : "none",
                      }}
                    >
                      {submitting ? "Submitting..." : allAnswered ? "Submit Answer" : `Answer all ${visibleQuestions.length} questions`}
                    </button>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>

      <footer style={{ maxWidth: "520px", width: "100%", margin: "24px auto 0", textAlign: "center" }}>
        {activePresentation ? (
          <button
            type="button"
            onClick={() => setOpened(true)}
            style={{ background: "#dc2626", border: "1.5px solid #ffffff", color: "#ffffff", padding: "10px 24px", borderRadius: "999px", fontSize: "14px", fontWeight: 900, cursor: "pointer", boxShadow: "0 0 20px rgba(220, 38, 38, 0.4)" }}
          >
            #{activePresentation.number} Live Now
          </button>
        ) : (
          <div style={{ display: "inline-flex", alignItems: "center", gap: "8px", background: "rgba(18, 12, 14, 0.9)", border: "1px solid rgba(255,255,255,0.16)", padding: "10px 18px", borderRadius: "999px", fontSize: "13px", color: "#d6d3d1" }}>
            <span style={{ width: "8px", height: "8px", borderRadius: "999px", background: "#ef4444", display: "inline-block" }} />
            <span>STATUS: Waiting for next infographic round...</span>
          </div>
        )}
      </footer>
    </main>
  );
}
