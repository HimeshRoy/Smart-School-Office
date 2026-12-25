import { requireAuth } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  AcademicsSetupManager,
  type AcademicYearRow,
  type FacultyLite,
  type SchoolClassRow,
} from '@/components/principal/AcademicsSetupManager';

export default async function PrincipalAcademicsPage() {
  const { school } = await requireAuth(['principal']);
  const adminSupabase = createAdminClient();

  const [yearsRes, classesRes, studentsRes, facultyRes] = await Promise.all([
    adminSupabase
      .from('academic_years')
      .select('id, name, start_date, end_date, is_active, created_at')
      .eq('school_id', school.id)
      .order('start_date', { ascending: false }),
    adminSupabase
      .from('school_classes')
      .select(
        'id, academic_year_id, grade, section, class_section, room_no, capacity, class_teacher_id, created_at'
      )
      .eq('school_id', school.id),
    adminSupabase
      .from('students')
      .select('class_section')
      .eq('school_id', school.id),
    adminSupabase
      .from('users')
      .select('id, full_name, email, assigned_class, subject')
      .eq('school_id', school.id)
      .eq('role', 'faculty')
      .order('full_name', { ascending: true }),
  ]);

  const studentCounts: Record<string, number> = {};
  for (const s of studentsRes.data ?? []) {
    studentCounts[s.class_section] = (studentCounts[s.class_section] || 0) + 1;
  }

  const sortedClasses = ((classesRes.data ?? []) as SchoolClassRow[]).sort(
    (a, b) =>
      a.class_section.localeCompare(b.class_section, undefined, {
        numeric: true,
      })
  );

  return (
    <AcademicsSetupManager
      initialYears={(yearsRes.data ?? []) as AcademicYearRow[]}
      initialClasses={sortedClasses}
      initialStudentCounts={studentCounts}
      initialFaculty={(facultyRes.data ?? []) as FacultyLite[]}
    />
  );
}
