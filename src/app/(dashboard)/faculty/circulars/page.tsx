import { requireAuth } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  CircularsManager,
  type CircularRow,
} from "@/components/circulars/CircularsManager";

export default async function FacultyCircularsPage() {
  const { user, school } = await requireAuth(["faculty"]);
  const supabase = await createClient();
  const assignedClass = user.assigned_class || "7A";

  const { data } = await supabase
    .from("circulars")
    .select(
      "id, title, target_group, message_body, attachment_url, status, sent_count, read_count, sent_at, created_at",
    )
    .eq("school_id", school.id)
    .or(
      `created_by.eq.${user.id},target_group.eq.ALL,target_group.eq.${assignedClass}`,
    )
    .order("created_at", { ascending: false });

  return (
    <CircularsManager
      role="faculty"
      assignedClass={assignedClass}
      classes={[assignedClass]}
      initialCirculars={(data ?? []) as CircularRow[]}
    />
  );
}
