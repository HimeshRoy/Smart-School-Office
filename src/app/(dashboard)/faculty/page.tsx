import { requireAuth } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  FacultyWorkspaceClient,
  type FacultyStudentRow,
  type StudentAttendanceStat,
} from "@/components/faculty/FacultyWorkspaceClient";
import { UnassignedClassNotice } from "@/components/faculty/UnassignedClassNotice";

export default async function FacultyPage() {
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
  const todayIso = new Date().toISOString().slice(0, 10);

  const { data: students } = await supabase
    .from("students")
    .select("id, roll_no, name, parent_name")
    .eq("school_id", school.id)
    .eq("class_section", assignedClass);

  const studentList: FacultyStudentRow[] = (students ?? []).sort((a, b) =>
    a.roll_no.localeCompare(b.roll_no, undefined, { numeric: true }),
  );
  const studentIds = studentList.map((s) => s.id);

  const { data: logs } =
    studentIds.length > 0
      ? await supabase
          .from("attendance_logs")
          .select("student_id, date, status")
          .eq("school_id", school.id)
          .in("student_id", studentIds)
          .order("date", { ascending: false })
      : { data: [] };

  const initialStats: Record<string, StudentAttendanceStat> = {};
  const initialDateAbsentIds: string[] = [];
  let initialDateMarked = false;

  for (const log of logs ?? []) {
    if (!initialStats[log.student_id]) {
      initialStats[log.student_id] = {
        present: 0,
        absent: 0,
        lastDate: log.date,
        lastStatus: log.status === "P" ? "P" : "A",
      };
    }

    if (log.status === "P") initialStats[log.student_id].present += 1;
    else initialStats[log.student_id].absent += 1;

    if (log.date === todayIso) {
      initialDateMarked = true;
      if (log.status === "A") {
        initialDateAbsentIds.push(log.student_id);
      }
    }
  }

  return (
    <FacultyWorkspaceClient
      teacherName={user.full_name}
      schoolName={school.name}
      assignedClass={assignedClass}
      initialDate={todayIso}
      initialStudents={studentList}
      initialStats={initialStats}
      initialDateMarked={initialDateMarked}
      initialDateAbsentIds={initialDateAbsentIds}
    />
  );
}
