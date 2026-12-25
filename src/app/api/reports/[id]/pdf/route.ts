import { NextResponse } from 'next/server';
import { requireApiRole } from '@/lib/auth/api-guard';
import { renderReportCardPdfBuffer } from '@/lib/pdf/ReportCardPDF';

export async function GET(
     _request: Request,
     context: { params: Promise<{ id: string }> }
) {
     const auth = await requireApiRole(['principal', 'admin', 'faculty']);
     if (!auth.ok) return auth.response;

     const { id } = await context.params;

     const { data: record, error } = await auth.supabase
          .from('exam_marks')
          .select(
               `
      id,
      exam_name,
      subjects_json,
      attendance_pct,
      report_pdf_url,
      students!inner (
        roll_no,
        name,
        class_section,
        parent_name
      )
    `
          )
          .eq('id', id)
          .eq('school_id', auth.school.id)
          .single();

     if (error || !record) {
          return NextResponse.json({ error: 'Report card not found.' }, { status: 404 });
     }

     const student = Array.isArray(record.students)
          ? record.students[0]
          : record.students;

     if (
          auth.user.role === 'faculty' &&
          auth.user.assigned_class &&
          student.class_section !== auth.user.assigned_class
     ) {
          return NextResponse.json({ error: 'Forbidden for this class.' }, { status: 403 });
     }

     const safeSlug = `${record.exam_name}_${student.class_section}_Roll${student.roll_no}`
          .replace(/[^a-zA-Z0-9_-]+/g, '_');

     // Always render crisp up-to-date PDF
     const pdfBuffer = await renderReportCardPdfBuffer({
          schoolName: auth.school.name,
          schoolAddress: auth.school.address || 'Main Campus',
          examName: record.exam_name,
          generatedDate: new Date().toISOString().slice(0, 10),
          studentName: student.name,
          rollNo: student.roll_no,
          classSection: student.class_section,
          parentName: student.parent_name,
          subjects: (record.subjects_json as Record<string, number>) || {},
          attendancePct:
               record.attendance_pct !== null ? Number(record.attendance_pct) : null,
     });

     return new NextResponse(new Uint8Array(pdfBuffer), {
          headers: {
               'Content-Type': 'application/pdf',
               'Content-Disposition': `attachment; filename="ReportCard_${safeSlug}.pdf"`,
               'Cache-Control': 'private, no-store',
          },
     });
}
