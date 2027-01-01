import { getServiceClient } from "@/lib/supabase/server";
import type { EmailEventKind } from "@/lib/types";

function db() {
  return getServiceClient();
}

export async function enqueueEmailEventRow(
  kind: EmailEventKind,
  email: string,
  data: unknown,
  delayMs: number
): Promise<void> {
  const dueAt = new Date(Date.now() + delayMs).toISOString();
  const { error } = await db().from("email_events").insert({
    kind,
    email,
    data,
    due_at: dueAt,
  });
  if (error) console.error("[flows] enqueue failed:", error);
}

export async function getPendingEmailEvents(): Promise<
  { _id: string; kind: EmailEventKind; email: string; data?: string; dueAt?: string }[]
> {
  const now = new Date().toISOString();
  const { data, error } = await db()
    .from("email_events")
    .select("*")
    .is("sent_at", null)
    .lte("due_at", now)
    .order("due_at", { ascending: true });
  if (error) return [];
  return (data ?? []).map((e) => ({
    _id: String(e.id),
    kind: e.kind as EmailEventKind,
    email: String(e.email),
    data: e.data != null ? JSON.stringify(e.data) : undefined,
    dueAt: e.due_at ? String(e.due_at) : undefined,
  }));
}

export async function markEmailSent(eventId: string, sentAt = new Date().toISOString()): Promise<void> {
  const { error } = await db().from("email_events").update({ sent_at: sentAt }).eq("id", eventId);
  if (error) console.error("[flows] mark sent failed:", error);
}

/** Which of these emails already have a win-back email queued or sent since sinceIso (100 emails per database call). */
export async function recentWinbackEmails(emails: string[], sinceIso: string): Promise<Set<string>> {
  const found = new Set<string>();
  for (let start = 0; start < emails.length; start += 100) {
    const { data, error } = await db()
      .from("email_events")
      .select("email")
      .eq("kind", "win-back")
      .in("email", emails.slice(start, start + 100))
      .gt("created_at", sinceIso);
    if (error) continue;
    for (const row of data ?? []) found.add(String(row.email));
  }
  return found;
}
