import { requireAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  TeachersManager,
  type StaffMemberRow,
} from "@/components/principal/TeachersManager";

export default async function PrincipalTeachersPage() {
  const { school } = await requireAuth(["principal"]);
  const adminSupabase = createAdminClient();

  const [staffRes, studentsRes] = await Promise.all([
    adminSupabase
      .from("users")
      .select(
        "id, full_name, email, role, assigned_class, subject, phone, created_at",
      )
      .eq("school_id", school.id)
      .in("role", ["faculty", "admin"])
      .order("created_at", { ascending: false }),
    adminSupabase
      .from("students")
      .select("class_section")
      .eq("school_id", school.id),
  ]);

  const classCounts: Record<string, number> = {};
  for (const s of studentsRes.data ?? []) {
    classCounts[s.class_section] = (classCounts[s.class_section] || 0) + 1;
  }
  const classes = Object.keys(classCounts).sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true }),
  );

  return (
    <TeachersManager
      schoolName={school.name}
      initialTeachers={(staffRes.data ?? []) as StaffMemberRow[]}
      initialClasses={classes}
      initialClassCounts={classCounts}
    />
  );
}
