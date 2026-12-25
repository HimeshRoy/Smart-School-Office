import { requireAuth } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { AttendanceScanner } from "@/components/admin/AttendanceScanner";

export default async function AdminAttendancePage() {
  const { school } = await requireAuth(["admin"]);
  const supabase = await createClient();

  const { data } = await supabase
    .from("students")
    .select("class_section")
    .eq("school_id", school.id);

  const classes = Array.from(
    new Set((data ?? []).map((row) => row.class_section)),
  ).sort();

  return <AttendanceScanner classes={classes} />;
}
