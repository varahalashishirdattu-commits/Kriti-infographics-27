"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Presentation = { id: string; number: number; title: string };
type EventState = { id?: number; active_presentation_id: string | null; is_accepting: boolean };
type QuestionDraft = {
  id?: string;
  presentation_id: string;
  position: number;
  question_text: string;
  options: [string, string, string, string];
  correct_option: number;
  is_active: boolean;
};
type SubmissionRow = {
  id: string;
  user_id: string;
  presentation_id: string;
  score: number;
  submitted_at: string;
};
type ProfileRow = {
  user_id: string;
  display_name: string | null;
  email: string | null;
};

function buildEmptySlots(presentationId: string): QuestionDraft[] {
  return [1, 2, 3, 4, 5].map((pos) => ({
    presentation_id: presentationId,
    position: pos,
    question_text: "",
    options: ["", "", "", ""],
    correct_option: 0,
    is_active: true,
  }));
}

export default function AdminClient({
  presentations: initialPresentations,
  initialState,
}: {
  presentations: Presentation[];
  initialState: EventState | null;
}) {
  const [supabase] = useState(() => createClient());
  const sortedInitial = [...initialPresentations].sort((a, b) => a.number - b.number);
  const defaultId = initialState?.active_presentation_id || sortedInitial[0]?.id || "";
  const defaultTitle = sortedInitial.find((p) => p.id === defaultId)?.title || "";

  const [tab, setTab] = useState<"control" | "results">("control");
  const [presentations, setPresentations] = useState<Presentation[]>(sortedInitial);
  const [selectedId, setSelectedId] = useState<string>(defaultId);
  const [activeId, setActiveId] = useState<string | null>(
    initialState?.is_accepting ? initialState?.active_presentation_id ?? null : null
  );
  const [search, setSearch] = useState<string>("");
  const [topicDraft, setTopicDraft] = useState<string>(defaultTitle);
  const [drafts, setDrafts] = useState<QuestionDraft[]>([]);
  const [expandedPos, setExpandedPos] = useState<number | null>(1);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Add presentation form state
  const [showAddForm, setShowAddForm] = useState<boolean>(false);
  const [newNumber, setNewNumber] = useState<string>("");
  const [newTitle, setNewTitle] = useState<string>("");

  // Live results & cleanup state
  const [submissions, setSubmissions] = useState<SubmissionRow[]>([]);
  const [profiles, setProfiles] = useState<Record<string, ProfileRow>>({});
  const [sortByScore, setSortByScore] = useState<boolean>(false);
  const [confirmResetResponses, setConfirmResetResponses] = useState<boolean>(false);
  const [confirmWipeAll, setConfirmWipeAll] = useState<boolean>(false);
  const [confirmDeletePres, setConfirmDeletePres] = useState<boolean>(false);

  const selectedPresentation = presentations.find((p) => p.id === selectedId) || null;
  const isSelectedLive = Boolean(selectedPresentation && activeId === selectedPresentation.id);

  function flash(msg: string) {
    setNotice(msg);
    setTimeout(() => setNotice((curr) => (curr === msg ? null : curr)), 3500);
  }

  function selectPresentation(p: Presentation) {
    setSelectedId(p.id);
    setTopicDraft(p.title);
    setConfirmDeletePres(false);
  }

  const loadLiveResults = useCallback(async () => {
    const [{ data: subs }, { data: profs }] = await Promise.all([
      supabase
        .from("submissions")
        .select("id, user_id, presentation_id, score, submitted_at")
        .order("submitted_at", { ascending: false }),
      supabase.from("profiles").select("user_id, display_name, email"),
    ]);
    if (subs) setSubmissions(subs as SubmissionRow[]);
    if (profs) {
      const map: Record<string, ProfileRow> = {};
      for (const pr of profs as ProfileRow[]) {
        map[pr.user_id] = pr;
      }
      setProfiles(map);
    }
  }, [supabase]);

  useEffect(() => {
    loadLiveResults();
    const channel = supabase
      .channel("admin-live-submissions")
      .on("postgres_changes", { event: "*", schema: "public", table: "submissions" }, () => {
        loadLiveResults();
      })
      .subscribe();
    const interval = setInterval(loadLiveResults, 5000);
    return () => {
      clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, [loadLiveResults, supabase]);

  useEffect(() => {
    if (!selectedId) {
      setDrafts([]);
      return;
    }
    let mounted = true;
    const loadQuestions = async () => {
      const { data } = await supabase
        .from("questions")
        .select("id, presentation_id, position, question_text, options, correct_option, is_active")
        .eq("presentation_id", selectedId)
        .order("position");

      if (!mounted) return;
      const base = buildEmptySlots(selectedId);
      for (const row of data || []) {
        const idx = (row.position || 1) - 1;
        if (idx >= 0 && idx < 5) {
          const opts = Array.isArray(row.options) ? row.options : ["", "", "", ""];
          base[idx] = {
            id: row.id,
            presentation_id: selectedId,
            position: row.position,
            question_text: row.question_text || "",
            options: [opts[0] || "", opts[1] || "", opts[2] || "", opts[3] || ""],
            correct_option: typeof row.correct_option === "number" ? row.correct_option : 0,
            is_active: row.is_active !== false,
          };
        }
      }
      setDrafts(base);
    };
    loadQuestions();
    return () => {
      mounted = false;
    };
  }, [selectedId, supabase]);

  async function togglePresentationLive(targetId: string, turnOn: boolean) {
    setBusyKey(`live-${targetId}`);
    const nextActiveId = turnOn ? targetId : null;
    const { error } = await supabase
      .from("event_state")
      .upsert(
        {
          id: 1,
          active_presentation_id: nextActiveId,
          is_accepting: turnOn,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" }
      );
    setBusyKey(null);
    if (error) {
      flash(`Error: ${error.message}`);
      return;
    }
    setActiveId(nextActiveId);
    if (turnOn) {
      const p = presentations.find((item) => item.id === targetId);
      if (p) selectPresentation(p);
      flash(`Presentation #${p?.number ?? ""} is now LIVE`);
    } else {
      flash("Presentation locked (OFF)");
    }
  }

  function openAddPresentationForm() {
    const maxNum = presentations.reduce((max, p) => Math.max(max, p.number), 0);
    const nextNum = maxNum + 1;
    setNewNumber(String(nextNum));
    setNewTitle(`Presentation ${String(nextNum).padStart(2, "0")}`);
    setShowAddForm(true);
  }

  async function handleAddPresentation() {
    const num = parseInt(newNumber, 10);
    if (!num || num < 1 || !newTitle.trim()) {
      flash("Enter a valid presentation number and topic");
      return;
    }
    setBusyKey("add-pres");
    const { data, error } = await supabase
      .from("presentations")
      .insert({ number: num, title: newTitle.trim() })
      .select("id, number, title")
      .single();
    setBusyKey(null);
    if (error) {
      flash(`Add error: ${error.message}`);
      return;
    }
    if (data) {
      const created = data as Presentation;
      setPresentations((prev) => [...prev, created].sort((a, b) => a.number - b.number));
      selectPresentation(created);
      setShowAddForm(false);
      flash(`Added Presentation #${created.number}`);
    }
  }

  async function handleDeletePresentation() {
    if (!selectedPresentation) return;
    if (!confirmDeletePres) {
      setConfirmDeletePres(true);
      return;
    }
    setBusyKey("del-pres");
    if (activeId === selectedPresentation.id) {
      await supabase
        .from("event_state")
        .upsert({ id: 1, active_presentation_id: null, is_accepting: false, updated_at: new Date().toISOString() }, { onConflict: "id" });
      setActiveId(null);
    }
    const { error } = await supabase.from("presentations").delete().eq("id", selectedPresentation.id);
    setBusyKey(null);
    setConfirmDeletePres(false);
    if (error) {
      flash(`Delete error: ${error.message}`);
      return;
    }
    const remaining = presentations.filter((p) => p.id !== selectedPresentation.id);
    setPresentations(remaining);
    if (remaining.length > 0) {
      selectPresentation(remaining[0]);
    } else {
      setSelectedId("");
      setTopicDraft("");
    }
    flash(`Deleted Presentation #${selectedPresentation.number}`);
  }

  async function saveTopic() {
    if (!selectedPresentation || !topicDraft.trim()) return;
    setBusyKey("topic");
    const cleanTitle = topicDraft.trim();
    const { error } = await supabase
      .from("presentations")
      .update({ title: cleanTitle })
      .eq("id", selectedPresentation.id);
    setBusyKey(null);
    if (error) {
      flash(`Topic error: ${error.message}`);
      return;
    }
    setPresentations((prev) =>
      prev.map((p) => (p.id === selectedPresentation.id ? { ...p, title: cleanTitle } : p))
    );
    flash("Presentation topic updated");
  }

  async function saveSingleQuestion(q: QuestionDraft) {
    if (!q.question_text.trim() || q.options.some((o) => !o.trim())) {
      flash(`Fill in Question ${q.position} and all 4 options before saving`);
      return;
    }
    setBusyKey(`q-${q.position}`);
    const { data, error } = await supabase
      .from("questions")
      .upsert(
        {
          presentation_id: q.presentation_id,
          position: q.position,
          question_text: q.question_text.trim(),
          options: q.options.map((o) => o.trim()),
          correct_option: q.correct_option,
          is_active: q.is_active,
        },
        { onConflict: "presentation_id,position" }
      )
      .select("id")
      .single();
    setBusyKey(null);
    if (error) {
      flash(`Save error: ${error.message}`);
      return;
    }
    if (data?.id) {
      setDrafts((prev) => prev.map((item) => (item.position === q.position ? { ...item, id: data.id } : item)));
    }
    flash(`Question ${q.position} saved`);
  }

  async function toggleQuestionActive(q: QuestionDraft) {
    const nextActive = !q.is_active;
    setDrafts((prev) =>
      prev.map((item) => (item.position === q.position ? { ...item, is_active: nextActive } : item))
    );
    if (!q.id) return;
    const { error } = await supabase
      .from("questions")
      .update({ is_active: nextActive })
      .eq("id", q.id);
    if (error) {
      flash(`Toggle error: ${error.message}`);
      return;
    }
    flash(`Question ${q.position} turned ${nextActive ? "ON" : "OFF"}`);
  }

  async function saveAllQuestions() {
    const ready = drafts.filter((q) => q.question_text.trim() && q.options.every((o) => o.trim()));
    if (ready.length === 0) {
      flash("Enter at least one complete question with 4 options");
      return;
    }
    setBusyKey("save-all");
    const { error } = await supabase.from("questions").upsert(
      ready.map((q) => ({
        presentation_id: q.presentation_id,
        position: q.position,
        question_text: q.question_text.trim(),
        options: q.options.map((o) => o.trim()),
        correct_option: q.correct_option,
        is_active: q.is_active,
      })),
      { onConflict: "presentation_id,position" }
    );
    setBusyKey(null);
    if (error) {
      flash(`Save error: ${error.message}`);
      return;
    }
    flash(`Saved ${ready.length} question(s)`);
  }

  async function handleDeleteResponsesOnly() {
    if (!confirmResetResponses) {
      setConfirmResetResponses(true);
      return;
    }
    setBusyKey("reset-responses");
    const { error } = await supabase
      .from("submissions")
      .delete()
      .neq("id", "00000000-0000-0000-0000-000000000000");
    await supabase
      .from("event_state")
      .upsert({ id: 1, active_presentation_id: null, is_accepting: false, updated_at: new Date().toISOString() }, { onConflict: "id" });
    setBusyKey(null);
    setConfirmResetResponses(false);
    if (error) {
      flash(`Delete error: ${error.message}`);
      return;
    }
    setActiveId(null);
    setSubmissions([]);
    flash("All responses deleted and scores reset to 0");
  }

  async function handleWipeSessionDataAndQuestions() {
    if (!confirmWipeAll) {
      setConfirmWipeAll(true);
      return;
    }
    setBusyKey("wipe-all");
    const { error: subErr } = await supabase
      .from("submissions")
      .delete()
      .neq("id", "00000000-0000-0000-0000-000000000000");
    const { error: qErr } = await supabase
      .from("questions")
      .delete()
      .neq("id", "00000000-0000-0000-0000-000000000000");
    await supabase
      .from("event_state")
      .upsert({ id: 1, active_presentation_id: null, is_accepting: false, updated_at: new Date().toISOString() }, { onConflict: "id" });
    setBusyKey(null);
    setConfirmWipeAll(false);
    if (subErr || qErr) {
      flash(`Wipe error: ${subErr?.message || qErr?.message}`);
      return;
    }
    setActiveId(null);
    setSubmissions([]);
    if (selectedId) setDrafts(buildEmptySlots(selectedId));
    flash("Session wiped: all responses and questions deleted");
  }

  const filteredPresentations = presentations.filter((p) => {
    if (!search.trim()) return true;
    const term = search.toLowerCase();
    return String(p.number).includes(term) || p.title.toLowerCase().includes(term);
  });

  // Compute presentation scoreboard metrics
  const presentationStats = presentations.map((p) => {
    const pSubs = submissions.filter((s) => s.presentation_id === p.id);
    const count = pSubs.length;
    const totalScore = pSubs.reduce((sum, s) => sum + (s.score || 0), 0);
    const avgScore = count > 0 ? (totalScore / count).toFixed(2) : "0.00";
    return { ...p, count, totalScore, avgScore };
  });

  const displayedPresentationStats = sortByScore
    ? [...presentationStats].sort((a, b) => b.totalScore - a.totalScore || b.count - a.count || a.number - b.number)
    : presentationStats;

  // Compute delegate leaderboard
  const delegateMap: Record<string, { userId: string; name: string; rounds: number; totalScore: number }> = {};
  for (const s of submissions) {
    if (!delegateMap[s.user_id]) {
      const pr = profiles[s.user_id];
      delegateMap[s.user_id] = {
        userId: s.user_id,
        name: pr?.display_name || pr?.email || `Delegate (${s.user_id.slice(0, 6)})`,
        rounds: 0,
        totalScore: 0,
      };
    }
    delegateMap[s.user_id].rounds += 1;
    delegateMap[s.user_id].totalScore += s.score || 0;
  }
  const delegateStandings = Object.values(delegateMap).sort(
    (a, b) => b.totalScore - a.totalScore || b.rounds - a.rounds
  );

  return (
    <main style={{ minHeight: "100vh", background: "#080f1e", color: "#f8fafc", padding: "18px 16px 36px" }}>
      <div style={{ maxWidth: "1180px", margin: "0 auto" }}>
        <header style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "12px", paddingBottom: "16px", borderBottom: "1px solid rgba(255,255,255,0.1)", marginBottom: "18px" }}>
          <div>
            <div style={{ fontSize: "12px", color: "#22d3ee", fontWeight: 800, letterSpacing: "0.1em" }}>KRITI ’27</div>
            <h1 style={{ fontSize: "22px", fontWeight: 900, margin: "2px 0 0" }}>ORGANISER ADMIN DASHBOARD</h1>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            {notice && (
              <span style={{ background: "rgba(34, 211, 238, 0.16)", border: "1px solid #22d3ee", color: "#67e8f9", padding: "7px 14px", borderRadius: "999px", fontSize: "13px", fontWeight: 700 }}>
                {notice}
              </span>
            )}
            <button
              type="button"
              onClick={() => setTab("control")}
              style={{
                padding: "9px 15px",
                borderRadius: "10px",
                fontSize: "13px",
                fontWeight: 800,
                border: tab === "control" ? "1.5px solid #22d3ee" : "1px solid rgba(255,255,255,0.14)",
                background: tab === "control" ? "rgba(34, 211, 238, 0.16)" : "rgba(255,255,255,0.05)",
                color: tab === "control" ? "#22d3ee" : "#cbd5e1",
                cursor: "pointer",
              }}
            >
              Control & Questions ({presentations.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("results");
                loadLiveResults();
              }}
              style={{
                padding: "9px 15px",
                borderRadius: "10px",
                fontSize: "13px",
                fontWeight: 800,
                border: tab === "results" ? "1.5px solid #10b981" : "1px solid rgba(255,255,255,0.14)",
                background: tab === "results" ? "rgba(16, 185, 129, 0.16)" : "rgba(255,255,255,0.05)",
                color: tab === "results" ? "#4ade80" : "#cbd5e1",
                cursor: "pointer",
              }}
            >
              ● Live Results & Reset ({submissions.length})
            </button>
            <Link
              href="/results"
              style={{ background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.16)", color: "#f8fafc", padding: "9px 14px", borderRadius: "10px", fontSize: "13px", fontWeight: 700, textDecoration: "none" }}
            >
              Public Page
            </Link>
          </div>
        </header>

        {tab === "results" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "12px" }}>
              <div style={{ background: "#0d1629", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "14px", padding: "16px" }}>
                <div style={{ fontSize: "12px", color: "#94a3b8", fontWeight: 700 }}>LIVE RESPONSES RECEIVED</div>
                <div style={{ fontSize: "28px", fontWeight: 900, color: "#4ade80", marginTop: "4px" }}>{submissions.length}</div>
              </div>
              <div style={{ background: "#0d1629", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "14px", padding: "16px" }}>
                <div style={{ fontSize: "12px", color: "#94a3b8", fontWeight: 700 }}>ACTIVE DELEGATES</div>
                <div style={{ fontSize: "28px", fontWeight: 900, color: "#22d3ee", marginTop: "4px" }}>{delegateStandings.length}</div>
              </div>
              <div style={{ background: "#0d1629", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "14px", padding: "16px" }}>
                <div style={{ fontSize: "12px", color: "#94a3b8", fontWeight: 700 }}>TOTAL PRESENTATIONS</div>
                <div style={{ fontSize: "28px", fontWeight: 900, color: "#f8fafc", marginTop: "4px" }}>{presentations.length}</div>
              </div>
            </div>

            <section style={{ background: "#0d1629", border: "1px solid rgba(239, 68, 68, 0.35)", borderRadius: "16px", padding: "16px" }}>
              <div style={{ fontSize: "13px", fontWeight: 900, color: "#fca5a5", marginBottom: "10px" }}>
                SESSION DATA & QUESTION CLEANUP
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "12px" }}>
                <button
                  type="button"
                  disabled={busyKey === "reset-responses"}
                  onClick={handleDeleteResponsesOnly}
                  onBlur={() => setConfirmResetResponses(false)}
                  style={{
                    padding: "10px 16px",
                    borderRadius: "10px",
                    fontSize: "13px",
                    fontWeight: 800,
                    border: "1px solid rgba(248, 113, 113, 0.5)",
                    background: confirmResetResponses ? "#dc2626" : "rgba(220, 38, 38, 0.16)",
                    color: "#fef2f2",
                    cursor: "pointer",
                  }}
                >
                  {busyKey === "reset-responses"
                    ? "Deleting..."
                    : confirmResetResponses
                    ? "⚠️ Click Again to Confirm: Delete All Responses Only"
                    : "Delete All Responses (Keep Questions)"}
                </button>

                <button
                  type="button"
                  disabled={busyKey === "wipe-all"}
                  onClick={handleWipeSessionDataAndQuestions}
                  onBlur={() => setConfirmWipeAll(false)}
                  style={{
                    padding: "10px 16px",
                    borderRadius: "10px",
                    fontSize: "13px",
                    fontWeight: 800,
                    border: "1px solid rgba(248, 113, 113, 0.75)",
                    background: confirmWipeAll ? "#b91c1c" : "rgba(185, 28, 28, 0.25)",
                    color: "#fef2f2",
                    cursor: "pointer",
                  }}
                >
                  {busyKey === "wipe-all"
                    ? "Wiping..."
                    : confirmWipeAll
                    ? "⚠️ Click Again to Confirm: Delete Responses + All Questions"
                    : "End Session: Delete Responses + All Questions"}
                </button>
              </div>
            </section>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "18px", alignItems: "start" }}>
              <section style={{ background: "#0d1629", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "16px", padding: "16px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", marginBottom: "14px" }}>
                  <h2 style={{ fontSize: "16px", fontWeight: 900, margin: 0 }}>PRESENTATION SCORES</h2>
                  <button
                    type="button"
                    onClick={() => setSortByScore((s) => !s)}
                    style={{ background: "rgba(34, 211, 238, 0.14)", border: "1px solid #22d3ee", color: "#22d3ee", padding: "6px 12px", borderRadius: "8px", fontSize: "12px", fontWeight: 800, cursor: "pointer" }}
                  >
                    {sortByScore ? "Sorted: Highest Score" : "Sort by Highest Score"}
                  </button>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px", maxHeight: "65vh", overflowY: "auto" }}>
                  {displayedPresentationStats.map((p) => {
                    const subCount = submissions.filter((s) => s.presentation_id === p.id).length;
                    return (
                      <div
                        key={p.id}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: "10px",
                          padding: "11px 12px",
                          borderRadius: "12px",
                          background: activeId === p.id ? "rgba(16, 185, 129, 0.12)" : "rgba(255,255,255,0.03)",
                          border: activeId === p.id ? "1px solid #10b981" : "1px solid rgba(255,255,255,0.08)",
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: "12px", color: "#22d3ee", fontWeight: 800 }}>
                            Presentation #{p.number} {activeId === p.id ? "· ● LIVE" : ""}
                          </div>
                          <div style={{ fontSize: "14px", fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                            {p.title}
                          </div>
                        </div>
                        <div style={{ textAlign: "right", flexShrink: 0 }}>
                          <div style={{ fontSize: "15px", fontWeight: 900, color: "#4ade80" }}>
                            {p.totalScore} pts
                          </div>
                          <div style={{ fontSize: "11px", color: "#94a3b8" }}>
                            {subCount} resp · avg {p.avgScore}/5
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section style={{ background: "#0d1629", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "16px", padding: "16px" }}>
                <h2 style={{ fontSize: "16px", fontWeight: 900, margin: "0 0 14px" }}>DELEGATE LEADERBOARD</h2>
                {delegateStandings.length === 0 ? (
                  <p style={{ color: "#94a3b8", fontSize: "14px", margin: 0 }}>No delegate responses recorded yet.</p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px", maxHeight: "65vh", overflowY: "auto" }}>
                    {delegateStandings.map((d, idx) => (
                      <div
                        key={d.userId}
                        style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", borderRadius: "10px", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <span style={{ fontSize: "13px", fontWeight: 900, color: "#22d3ee", marginRight: "8px" }}>#{idx + 1}</span>
                          <span style={{ fontSize: "14px", fontWeight: 700 }}>{d.name}</span>
                          <div style={{ fontSize: "11px", color: "#94a3b8", marginTop: "2px" }}>{d.rounds} presentation(s) answered</div>
                        </div>
                        <div style={{ fontSize: "15px", fontWeight: 900, color: "#f8fafc" }}>{d.totalScore} pts</div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "18px", alignItems: "start" }}>
            <aside style={{ background: "#0d1629", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "16px", padding: "14px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                <span style={{ fontSize: "12px", fontWeight: 800, letterSpacing: "0.08em", color: "#94a3b8" }}>
                  PRESENTATIONS ({presentations.length})
                </span>
                <button
                  type="button"
                  onClick={openAddPresentationForm}
                  style={{ background: "#22d3ee", color: "#06101f", border: "none", borderRadius: "8px", padding: "6px 11px", fontSize: "12px", fontWeight: 900, cursor: "pointer" }}
                >
                  + Add Presentation
                </button>
              </div>

              {showAddForm && (
                <div style={{ background: "#080f1e", border: "1px solid #22d3ee", borderRadius: "12px", padding: "11px", marginBottom: "12px" }}>
                  <div style={{ fontSize: "12px", fontWeight: 800, color: "#22d3ee", marginBottom: "8px" }}>New Presentation</div>
                  <div style={{ display: "flex", gap: "8px", marginBottom: "8px" }}>
                    <input
                      type="number"
                      min={1}
                      value={newNumber}
                      onChange={(e) => setNewNumber(e.target.value)}
                      placeholder="#"
                      style={{ width: "68px", background: "#0d1629", border: "1px solid rgba(255,255,255,0.18)", color: "#f8fafc", padding: "8px", borderRadius: "8px", fontSize: "14px", fontWeight: 700 }}
                    />
                    <input
                      type="text"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="Presentation topic..."
                      style={{ flex: 1, minWidth: 0, background: "#0d1629", border: "1px solid rgba(255,255,255,0.18)", color: "#f8fafc", padding: "8px 10px", borderRadius: "8px", fontSize: "14px" }}
                    />
                  </div>
                  <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
                    <button
                      type="button"
                      onClick={() => setShowAddForm(false)}
                      style={{ background: "transparent", border: "1px solid rgba(255,255,255,0.18)", color: "#cbd5e1", padding: "6px 10px", borderRadius: "8px", fontSize: "12px", cursor: "pointer" }}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === "add-pres"}
                      onClick={handleAddPresentation}
                      style={{ background: "#10b981", border: "none", color: "#042f2e", padding: "6px 12px", borderRadius: "8px", fontSize: "12px", fontWeight: 900, cursor: "pointer" }}
                    >
                      {busyKey === "add-pres" ? "Adding..." : "Create"}
                    </button>
                  </div>
                </div>
              )}

              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Quick-search number or topic..."
                style={{ width: "100%", boxSizing: "border-box", background: "#080f1e", border: "1px solid rgba(255,255,255,0.14)", color: "#f8fafc", padding: "10px 12px", borderRadius: "10px", fontSize: "14px", marginBottom: "12px" }}
              />
              <div style={{ display: "flex", flexDirection: "column", gap: "8px", maxHeight: "68vh", overflowY: "auto" }}>
                {filteredPresentations.map((p) => {
                  const isLive = activeId === p.id;
                  const isSelected = selectedId === p.id;
                  const respCount = submissions.filter((s) => s.presentation_id === p.id).length;
                  return (
                    <div
                      key={p.id}
                      onClick={() => selectPresentation(p)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "10px",
                        padding: "11px 12px",
                        borderRadius: "12px",
                        cursor: "pointer",
                        background: isSelected ? "rgba(34, 211, 238, 0.12)" : "rgba(255,255,255,0.03)",
                        border: isSelected ? "1.5px solid #22d3ee" : "1px solid rgba(255,255,255,0.08)",
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: "12px", color: "#94a3b8", fontWeight: 700 }}>
                          Presentation {p.number} {respCount > 0 ? `· ${respCount} resp` : ""}
                        </div>
                        <div style={{ fontSize: "14px", fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {p.title}
                        </div>
                        <div style={{ fontSize: "11px", fontWeight: 800, marginTop: "3px", color: isLive ? "#4ade80" : "#64748b" }}>
                          {isLive ? "● LIVE · ON" : "🔒 LOCKED · OFF"}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busyKey === `live-${p.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          togglePresentationLive(p.id, !isLive);
                        }}
                        style={{
                          flexShrink: 0,
                          padding: "7px 13px",
                          borderRadius: "999px",
                          fontSize: "12px",
                          fontWeight: 800,
                          border: "none",
                          cursor: "pointer",
                          background: isLive ? "#10b981" : "rgba(255,255,255,0.12)",
                          color: isLive ? "#042f2e" : "#e2e8f0",
                        }}
                      >
                        {isLive ? "ON" : "OFF"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </aside>

            {selectedPresentation ? (
              <section style={{ background: "#0d1629", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "16px", padding: "18px" }}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center", marginBottom: "14px" }}>
                  <span style={{ fontSize: "14px", fontWeight: 900, color: "#22d3ee" }}>
                    PRESENTATION #{selectedPresentation.number}
                  </span>
                  <input
                    type="text"
                    value={topicDraft}
                    onChange={(e) => setTopicDraft(e.target.value)}
                    placeholder="Presentation topic title"
                    style={{ flex: 1, minWidth: "180px", background: "#080f1e", border: "1px solid rgba(255,255,255,0.16)", color: "#f8fafc", padding: "9px 12px", borderRadius: "10px", fontSize: "15px", fontWeight: 700 }}
                  />
                  <button
                    type="button"
                    disabled={busyKey === "topic"}
                    onClick={saveTopic}
                    style={{ background: "#1e293b", border: "1px solid rgba(255,255,255,0.18)", color: "#f8fafc", padding: "9px 14px", borderRadius: "10px", fontSize: "13px", fontWeight: 700, cursor: "pointer" }}
                  >
                    Save Topic
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === "del-pres"}
                    onClick={handleDeletePresentation}
                    onBlur={() => setConfirmDeletePres(false)}
                    style={{
                      background: confirmDeletePres ? "#dc2626" : "rgba(239, 68, 68, 0.14)",
                      border: "1px solid rgba(248, 113, 113, 0.45)",
                      color: "#fecaca",
                      padding: "9px 12px",
                      borderRadius: "10px",
                      fontSize: "12px",
                      fontWeight: 800,
                      cursor: "pointer",
                    }}
                  >
                    {confirmDeletePres ? "Confirm Delete?" : "Delete"}
                  </button>
                </div>

                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "12px",
                    padding: "14px 16px",
                    borderRadius: "14px",
                    marginBottom: "18px",
                    background: isSelectedLive ? "rgba(16, 185, 129, 0.14)" : "rgba(255,255,255,0.04)",
                    border: isSelectedLive ? "1.5px solid #10b981" : "1px solid rgba(255,255,255,0.12)",
                  }}
                >
                  <div>
                    <div style={{ fontSize: "14px", fontWeight: 900 }}>
                      {isSelectedLive ? "ACCEPTING RESPONSES (LIVE)" : "PRESENTATION LOCKED"}
                    </div>
                    <div style={{ fontSize: "12px", color: isSelectedLive ? "#6ee7b7" : "#94a3b8", marginTop: "2px" }}>
                      {isSelectedLive
                        ? "● LIVE: Delegates can tap this presentation and answer now"
                        : "Hidden from delegates until you switch this ON"}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyKey === `live-${selectedPresentation.id}`}
                    onClick={() => togglePresentationLive(selectedPresentation.id, !isSelectedLive)}
                    style={{
                      padding: "10px 22px",
                      borderRadius: "999px",
                      fontSize: "14px",
                      fontWeight: 900,
                      border: "none",
                      cursor: "pointer",
                      background: isSelectedLive ? "#10b981" : "#334155",
                      color: isSelectedLive ? "#042f2e" : "#f8fafc",
                    }}
                  >
                    {isSelectedLive ? "ON · Turn OFF" : "OFF · Turn ON"}
                  </button>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  {drafts.map((q) => {
                    const isExpanded = expandedPos === q.position;
                    return (
                      <div
                        key={q.position}
                        style={{
                          borderRadius: "14px",
                          background: isExpanded ? "rgba(15, 31, 56, 0.9)" : "rgba(255,255,255,0.03)",
                          border: isExpanded ? "1.5px solid #38bdf8" : "1px solid rgba(255,255,255,0.1)",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          onClick={() => setExpandedPos(isExpanded ? null : q.position)}
                          style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "10px", padding: "13px 15px", cursor: "pointer" }}
                        >
                          <div style={{ flex: 1, minWidth: "180px" }}>
                            <span style={{ fontSize: "14px", fontWeight: 800, color: "#38bdf8", marginRight: "8px" }}>
                              Question {q.position}:
                            </span>
                            <span style={{ fontSize: "14px", color: q.question_text ? "#f8fafc" : "#64748b" }}>
                              {q.question_text || "Tap to add question and options"}
                            </span>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleQuestionActive(q);
                              }}
                              style={{
                                padding: "5px 11px",
                                borderRadius: "999px",
                                fontSize: "11px",
                                fontWeight: 800,
                                border: "none",
                                cursor: "pointer",
                                background: q.is_active ? "#10b981" : "#334155",
                                color: q.is_active ? "#042f2e" : "#cbd5e1",
                              }}
                            >
                              {q.is_active ? "Q ON" : "Q OFF"}
                            </button>
                            <span style={{ fontSize: "12px", color: "#94a3b8", fontWeight: 700 }}>
                              {isExpanded ? "▲ Close" : "✎ Edit"}
                            </span>
                          </div>
                        </div>

                        {isExpanded && (
                          <div style={{ padding: "4px 15px 16px", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
                            <label style={{ display: "block", fontSize: "12px", color: "#94a3b8", margin: "12px 0 6px", fontWeight: 700 }}>
                              Question Text
                            </label>
                            <input
                              type="text"
                              value={q.question_text}
                              onChange={(e) =>
                                setDrafts((prev) =>
                                  prev.map((item) =>
                                    item.position === q.position ? { ...item, question_text: e.target.value } : item
                                  )
                                )
                              }
                              placeholder={`Enter Question ${q.position}...`}
                              style={{ width: "100%", boxSizing: "border-box", background: "#080f1e", border: "1px solid rgba(255,255,255,0.16)", color: "#f8fafc", padding: "10px 12px", borderRadius: "10px", fontSize: "14px", marginBottom: "12px" }}
                            />

                            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "10px", marginBottom: "14px" }}>
                              {(["A", "B", "C", "D"] as const).map((letter, idx) => {
                                const isCorrect = q.correct_option === idx;
                                return (
                                  <div
                                    key={letter}
                                    style={{
                                      padding: "9px 10px",
                                      borderRadius: "10px",
                                      background: isCorrect ? "rgba(16, 185, 129, 0.14)" : "#080f1e",
                                      border: isCorrect ? "1.5px solid #10b981" : "1px solid rgba(255,255,255,0.12)",
                                    }}
                                  >
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                                      <span style={{ fontSize: "12px", fontWeight: 800, color: "#94a3b8" }}>Option {letter}</span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setDrafts((prev) =>
                                            prev.map((item) =>
                                              item.position === q.position ? { ...item, correct_option: idx } : item
                                            )
                                          )
                                        }
                                        style={{
                                          fontSize: "11px",
                                          fontWeight: 800,
                                          padding: "3px 8px",
                                          borderRadius: "999px",
                                          border: "none",
                                          cursor: "pointer",
                                          background: isCorrect ? "#10b981" : "rgba(255,255,255,0.1)",
                                          color: isCorrect ? "#042f2e" : "#cbd5e1",
                                        }}
                                      >
                                        {isCorrect ? "✓ Correct" : "Mark Correct"}
                                      </button>
                                    </div>
                                    <input
                                      type="text"
                                      value={q.options[idx]}
                                      onChange={(e) =>
                                        setDrafts((prev) =>
                                          prev.map((item) => {
                                            if (item.position !== q.position) return item;
                                            const nextOpts: [string, string, string, string] = [...item.options];
                                            nextOpts[idx] = e.target.value;
                                            return { ...item, options: nextOpts };
                                          })
                                        )
                                      }
                                      placeholder={`Option ${letter} text`}
                                      style={{ width: "100%", boxSizing: "border-box", background: "transparent", border: "none", borderBottom: "1px solid rgba(255,255,255,0.14)", color: "#f8fafc", padding: "5px 2px", fontSize: "14px", outline: "none" }}
                                    />
                                  </div>
                                );
                              })}
                            </div>

                            <div style={{ display: "flex", justifyContent: "flex-end" }}>
                              <button
                                type="button"
                                disabled={busyKey === `q-${q.position}`}
                                onClick={() => saveSingleQuestion(q)}
                                style={{ background: "#22d3ee", color: "#06101f", fontWeight: 800, fontSize: "13px", padding: "9px 18px", borderRadius: "10px", border: "none", cursor: "pointer" }}
                              >
                                {busyKey === `q-${q.position}` ? "Saving..." : `Save Question ${q.position}`}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "16px", paddingTop: "14px", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
                  <button
                    type="button"
                    disabled={busyKey === "save-all"}
                    onClick={saveAllQuestions}
                    style={{ background: "#22d3ee", color: "#06101f", fontWeight: 900, fontSize: "14px", padding: "11px 22px", borderRadius: "12px", border: "none", cursor: "pointer" }}
                  >
                    {busyKey === "save-all" ? "Saving..." : "Save All Questions"}
                  </button>
                </div>
              </section>
            ) : (
              <section style={{ background: "#0d1629", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "16px", padding: "24px", textAlign: "center", color: "#94a3b8" }}>
                Tap <strong>+ Add Presentation</strong> on the left to create your first presentation.
              </section>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
