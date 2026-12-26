import { requireAuth } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  ReportCardsManager,
  type ExamMarkRow,
  type ReportStudentLite,
} from "@/components/reports/ReportCardsManager";
import { UnassignedClassNotice } from "@/components/faculty/UnassignedClassNotice";

export default async function FacultyMarksPage() {
  const { user, school } = await requireAuth(["faculty"]);
  const supabase = await createClient();
  const assignedClass = user.assigned_class?.trim();
  if (!assignedClass) {
    return (
      <UnassignedClassNotice
        teacherName={user.full_name}
        schoolName={school.name}
      />
    );
  }
  const [marksRes, studentsRes] = await Promise.all([
    supabase
      .from("exam_marks")
      .select(
        `
        id,
        student_id,
        exam_name,
        subjects_json,
        percentage,
        grade,
        attendance_pct,
        report_pdf_url,
        wa_sent,
        students!inner (
          id,
          roll_no,
          name,
          class_section,
          parent_name,
          parent_whatsapp
        )
      `,
      )
      .eq("school_id", school.id)
      .eq("students.class_section", assignedClass)
      .order("created_at", { ascending: false }),
    supabase
      .from("students")
      .select("id, roll_no, name, class_section")
      .eq("school_id", school.id)
      .eq("class_section", assignedClass)
      .order("roll_no", { ascending: true }),
  ]);

  const initialMarks: ExamMarkRow[] = (marksRes.data ?? []).map((row) => ({
    ...(row as unknown as ExamMarkRow),
    students: Array.isArray(row.students) ? row.students[0] : row.students,
  }));

  const students = (studentsRes.data ?? []) as ReportStudentLite[];

  return (
    <ReportCardsManager
      role="faculty"
      assignedClass={assignedClass}
      initialMarks={initialMarks}
      students={students}
      classes={[assignedClass]}
    />
  );
}
