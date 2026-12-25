import { requireAuth } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { StudentsManager } from "@/components/admin/StudentsManager";
import type { Student } from "@/types/database";

export default async function AdminStudentsPage() {
  const { school } = await requireAuth(["admin"]);
  const supabase = await createClient();

  const [studentsRes, classesRes] = await Promise.all([
    supabase.from("students").select("*").eq("school_id", school.id),
    supabase
      .from("school_classes")
      .select("class_section")
      .eq("school_id", school.id),
  ]);

  const students = ((studentsRes.data ?? []) as Student[]).sort((a, b) => {
    const clsCmp = a.class_section.localeCompare(b.class_section, undefined, {
      numeric: true,
    });
    if (clsCmp !== 0) return clsCmp;
    return a.roll_no.localeCompare(b.roll_no, undefined, { numeric: true });
  });

  const configuredClasses = (classesRes.data ?? []).map((c) => c.class_section);

  return (
    <StudentsManager
      initialStudents={students}
      configuredClasses={configuredClasses}
    />
  );
}
