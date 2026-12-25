import { requireAuth } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  CircularsManager,
  type CircularRow,
} from "@/components/circulars/CircularsManager";

export default async function AdminCircularsPage() {
  const { school } = await requireAuth(["admin"]);
  const supabase = await createClient();

  const [circRes, stuRes] = await Promise.all([
    supabase
      .from("circulars")
      .select(
        "id, title, target_group, message_body, attachment_url, status, sent_count, read_count, sent_at, created_at",
      )
      .eq("school_id", school.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("students")
      .select("class_section")
      .eq("school_id", school.id),
  ]);

  const classes = Array.from(
    new Set((stuRes.data ?? []).map((s) => s.class_section)),
  ).sort();

  return (
    <CircularsManager
      role="admin"
      classes={classes}
      initialCirculars={(circRes.data ?? []) as CircularRow[]}
    />
  );
}
