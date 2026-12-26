import { NextResponse } from 'next/server';
import { requireApiRole } from '@/lib/auth/api-guard';

export async function GET(request: Request) {
     const auth = await requireApiRole(['principal', 'admin', 'faculty']);
     if (!auth.ok) return auth.response;

     const { searchParams } = new URL(request.url);
     const examName = searchParams.get('exam_name');
     const classSection = searchParams.get('class_section');

     let query = auth.supabase
          .from('exam_marks')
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
      created_at,
      students!inner (
        id,
        roll_no,
        name,
        class_section,
        parent_name,
        parent_whatsapp
      )
    `
          )
          .eq('school_id', auth.school.id)
          .order('created_at', { ascending: false });

     if (examName && examName !== 'ALL') {
          query = query.eq('exam_name', examName);
     }

     if (auth.user.role === 'faculty') {
          if (!auth.user.assigned_class) {
               return NextResponse.json({ marks: [] });
          }
          query = query.eq('students.class_section', auth.user.assigned_class);
     } else if (classSection && classSection !== 'ALL') {
          query = query.eq('students.class_section', classSection);
     }

     const { data, error } = await query;
     if (error) {
          return NextResponse.json({ error: error.message }, { status: 500 });
     }

     const normalized = (data ?? []).map((row) => ({
          ...row,
          students: Array.isArray(row.students) ? row.students[0] : row.students,
     }));

     return NextResponse.json({ marks: normalized });
}
