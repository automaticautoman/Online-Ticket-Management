"use server";

import { redirect } from "next/navigation";
import { query } from "@/lib/db";
import { getUser } from "@/lib/auth";

// BR-29: a ticket holder of a postponed event keeps the ticket or takes a full refund.
// Setting choice = 'Refund' fires trg_choice_made, which creates the refund and voids the tickets.
export async function chooseForPostponedEvent(fd: FormData) {
  const user = await getUser();
  if (!user) redirect("/login?next=/my-tickets");

  const eventId = Number(fd.get("event_id"));
  const choice = String(fd.get("choice"));
  if (!Number.isInteger(eventId) || !["Keep", "Refund"].includes(choice)) redirect("/my-tickets?choice=invalid");

  const updated = await query<{ choice_id: number }>(
    `update user_event_choice c set choice = $3
       from event e
      where c.user_id = $1 and c.event_id = $2 and c.choice is null
        and e.event_id = c.event_id and e.status = 'Postponed'
      returning c.choice_id`,
    [user.user_id, eventId, choice],
  );
  redirect(updated.length ? `/my-tickets?choice=${choice.toLowerCase()}` : "/my-tickets?choice=closed");
}
