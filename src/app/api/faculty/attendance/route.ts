import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiRole } from '@/lib/auth/api-guard';
import { createAdminClient } from '@/lib/supabase/admin';
import { enforceRateLimit } from '@/lib/security/rate-limit';

const saveManualAttendanceSchema = z.object({
     date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format (YYYY-MM-DD).'),
     absent_student_ids: z.array(z.string().uuid()).max(300),
});

async function buildClassAttendanceSnapshot(
     schoolId: string,
     assignedClass: string,
     targetDate: string
) {
     const adminSupabase = createAdminClient();

     const { data: students, error: stuErr } = await adminSupabase
          .from('students')
          .select('id, roll_no, name, parent_name')
          .eq('school_id', schoolId)
          .eq('class_section', assignedClass);

     if (stuErr) {
          return { error: stuErr.message };
     }

     const studentList = (students ?? []).sort((a, b) =>
          a.roll_no.localeCompare(b.roll_no, undefined, { numeric: true })
     );
     const studentIds = studentList.map((s) => s.id);

     const { data: logs, error: logErr } =
          studentIds.length > 0
               ? await adminSupabase
                    .from('attendance_logs')
                    .select('student_id, date, status')
                    .eq('school_id', schoolId)
                    .in('student_id', studentIds)
                    .order('date', { ascending: false })
               : { data: [], error: null };

     if (logErr) {
          return { error: logErr.message };
     }

     const stats: Record<
          string,
          {
               present: number;
               absent: number;
               lastDate: string | null;
               lastStatus: 'P' | 'A' | null;
          }
     > = {};

     const dateAbsentIds: string[] = [];
     let dateAlreadyMarked = false;

     for (const log of logs ?? []) {
          if (!stats[log.student_id]) {
               stats[log.student_id] = {
                    present: 0,
                    absent: 0,
                    lastDate: log.date,
                    lastStatus: log.status === 'P' ? 'P' : 'A',
               };
          }

          if (log.status === 'P') stats[log.student_id].present += 1;
          else stats[log.student_id].absent += 1;

          if (log.date === targetDate) {
               dateAlreadyMarked = true;
               if (log.status === 'A') {
                    dateAbsentIds.push(log.student_id);
               }
          }
     }

     return {
          students: studentList,
          stats,
          date: targetDate,
          dateAlreadyMarked,
          dateAbsentIds,
     };
}

export async function GET(request: Request) {
     const auth = await requireApiRole(['faculty']);
     if (!auth.ok) return auth.response;

     const assignedClass = auth.user.assigned_class;
     if (!assignedClass) {
          return NextResponse.json(
               { error: 'No class is assigned to your faculty account.' },
               { status: 403 }
          );
     }

     const { searchParams } = new URL(request.url);
     const rawDate = searchParams.get('date') || new Date().toISOString().slice(0, 10);
     if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
          return NextResponse.json({ error: 'Invalid date parameter.' }, { status: 400 });
     }

     const snapshot = await buildClassAttendanceSnapshot(
          auth.school.id,
          assignedClass,
          rawDate
     );

     if ('error' in snapshot) {
          return NextResponse.json({ error: snapshot.error }, { status: 500 });
     }

     return NextResponse.json(snapshot);
}

export async function POST(request: Request) {
     const auth = await requireApiRole(['faculty']);
     if (!auth.ok) return auth.response;

     const limited = enforceRateLimit(request, {
          keyPrefix: 'faculty-attendance',
          identifier: auth.user.id,
          limit: 30,
          windowMs: 60_000,
     });
     if (limited) return limited;

     const assignedClass = auth.user.assigned_class;
     if (!assignedClass) {
          return NextResponse.json(
               { error: 'No class is assigned to your faculty account.' },
               { status: 403 }
          );
     }

     let body: unknown;
     try {
          body = await request.json();
     } catch {
          return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
     }

     const parsed = saveManualAttendanceSchema.safeParse(body);
     if (!parsed.success) {
          return NextResponse.json(
               { error: parsed.error.issues[0]?.message || 'Invalid attendance data.' },
               { status: 400 }
          );
     }

     const { date, absent_student_ids } = parsed.data;
     const adminSupabase = createAdminClient();

     // Strictly load roster belonging to this faculty's school & assigned class
     const { data: students, error: stuErr } = await adminSupabase
          .from('students')
          .select('id')
          .eq('school_id', auth.school.id)
          .eq('class_section', assignedClass);

     if (stuErr) {
          return NextResponse.json({ error: stuErr.message }, { status: 500 });
     }

     if (!students || students.length === 0) {
          return NextResponse.json(
               { error: `No students registered in Class ${assignedClass}.` },
               { status: 404 }
          );
     }

     const absentSet = new Set(absent_student_ids);
     const rows = students.map((student) => ({
          school_id: auth.school.id,
          student_id: student.id,
          date,
          status: absentSet.has(student.id) ? 'A' : 'P',
     }));

     const { error: upsertErr } = await adminSupabase
          .from('attendance_logs')
          .upsert(rows, { onConflict: 'student_id,date' });

     if (upsertErr) {
          return NextResponse.json({ error: upsertErr.message }, { status: 500 });
     }

     const presentCount = rows.filter((r) => r.status === 'P').length;
     const absentCount = rows.filter((r) => r.status === 'A').length;

     const snapshot = await buildClassAttendanceSnapshot(
          auth.school.id,
          assignedClass,
          date
     );

     if ('error' in snapshot) {
          return NextResponse.json({
               saved_count: rows.length,
               present_count: presentCount,
               absent_count: absentCount,
               date,
          });
     }

     return NextResponse.json({
          saved_count: rows.length,
          present_count: presentCount,
          absent_count: absentCount,
          ...snapshot,
     });
}
