import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiRole } from '@/lib/auth/api-guard';
import { sanitizeCell } from '@/lib/security/sanitize';
import { computeAcademicResult } from '@/lib/academics/grading';

const uploadSchema = z.object({
     exam_name: z.string().min(2).max(100),
     class_section: z.string().min(1).max(20),
     rows: z
          .array(
               z.object({
                    roll_no: z.string().min(1).max(20),
                    subjects: z.record(z.string().min(1).max(60), z.number().min(0).max(100)),
               })
          )
          .min(1)
          .max(300),
});

export async function POST(request: Request) {
     const auth = await requireApiRole(['admin', 'faculty']);
     if (!auth.ok) return auth.response;

     let body: unknown;
     try {
          body = await request.json();
     } catch {
          return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
     }

     const parsed = uploadSchema.safeParse(body);
     if (!parsed.success) {
          return NextResponse.json(
               { error: parsed.error.issues[0]?.message || 'Invalid marks payload' },
               { status: 400 }
          );
     }

     const examName = sanitizeCell(parsed.data.exam_name);
     const classSection = sanitizeCell(parsed.data.class_section).toUpperCase();

     // Enforce Faculty can only upload marks for their own assigned class
     if (auth.user.role === 'faculty') {
          if (!auth.user.assigned_class) {
               return NextResponse.json(
                    { error: 'No class is assigned to your faculty account.' },
                    { status: 403 }
               );
          }
          if (auth.user.assigned_class.toUpperCase() !== classSection) {
               return NextResponse.json(
                    {
                         error: `You are only authorized to upload marks for Class ${auth.user.assigned_class}.`,
                    },
                    { status: 403 }
               );
          }
     }


     // 1. Fetch class roster to validate roll numbers
     const { data: students, error: stuErr } = await auth.supabase
          .from('students')
          .select('id, roll_no')
          .eq('school_id', auth.school.id)
          .eq('class_section', classSection);

     if (stuErr || !students || students.length === 0) {
          return NextResponse.json(
               { error: `No students registered in Class ${classSection}.` },
               { status: 404 }
          );
     }

     const rollToStudentId = new Map(
          students.map((s) => [String(s.roll_no).trim(), s.id])
     );

     // 2. Pull live attendance percentages from attendance_logs
     const studentIds = students.map((s) => s.id);
     const { data: logs } = await auth.supabase
          .from('attendance_logs')
          .select('student_id, status')
          .eq('school_id', auth.school.id)
          .in('student_id', studentIds);

     const attendanceMap = new Map<string, { present: number; total: number }>();
     for (const log of logs ?? []) {
          const cur = attendanceMap.get(log.student_id) || { present: 0, total: 0 };
          cur.total += 1;
          if (log.status === 'P') cur.present += 1;
          attendanceMap.set(log.student_id, cur);
     }

     // 3. Build validated upsert rows
     const unmatchedRolls: string[] = [];
     const upsertRows = [];

     for (const row of parsed.data.rows) {
          const cleanRoll = sanitizeCell(row.roll_no);
          const studentId = rollToStudentId.get(cleanRoll);
          if (!studentId) {
               unmatchedRolls.push(cleanRoll);
               continue;
          }

          const cleanSubjects: Record<string, number> = {};
          for (const [subj, score] of Object.entries(row.subjects)) {
               const cleanSubj = sanitizeCell(subj);
               if (cleanSubj) cleanSubjects[cleanSubj] = Number(score);
          }

          if (Object.keys(cleanSubjects).length === 0) continue;

          const computed = computeAcademicResult(cleanSubjects);
          const att = attendanceMap.get(studentId);
          const attendancePct =
               att && att.total > 0
                    ? Number(((att.present / att.total) * 100).toFixed(1))
                    : null;

          upsertRows.push({
               school_id: auth.school.id,
               student_id: studentId,
               exam_name: examName,
               subjects_json: cleanSubjects,
               percentage: computed.percentage,
               grade: computed.grade,
               attendance_pct: attendancePct,
               report_pdf_url: null, // invalidate old cached PDF when marks change
               wa_sent: false,
          });
     }

     if (upsertRows.length === 0) {
          return NextResponse.json(
               {
                    error: `No roll numbers matched Class ${classSection}. Check roll_no values in your CSV.`,
               },
               { status: 400 }
          );
     }

     const { data: saved, error: saveErr } = await auth.supabase
          .from('exam_marks')
          .upsert(upsertRows, { onConflict: 'student_id,exam_name' })
          .select('id');

     if (saveErr) {
          return NextResponse.json({ error: saveErr.message }, { status: 500 });
     }

     return NextResponse.json({
          saved_count: saved?.length ?? 0,
          unmatched_rolls: unmatchedRolls,
     });
}
