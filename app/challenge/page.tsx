import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import ChallengeClient from "./ui";

export default async function ChallengePage() {
  const { user, supabase } = await getUser();
  if (!user) redirect("/login");

  const [{ data: state }, { data: presentations }, { data: submissions }] = await Promise.all([
    supabase.from("event_state").select("active_presentation_id, is_accepting").eq("id", 1).maybeSingle(),
    supabase.from("presentations").select("id, number, title").order("number"),
    supabase.from("submissions").select("presentation_id").eq("user_id", user.id),
  ]);

  const isLive = Boolean(state?.is_accepting && state?.active_presentation_id);

  return (
    <ChallengeClient
      activeId={isLive ? state?.active_presentation_id ?? null : null}
      initialAccepting={isLive}
      presentations={presentations || []}
      done={(submissions || []).map((s) => s.presentation_id)}
    />
  );
}
