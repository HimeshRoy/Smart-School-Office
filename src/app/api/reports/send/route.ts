import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiRole } from '@/lib/auth/api-guard';
import { createAdminClient } from '@/lib/supabase/admin';
import { renderReportCardPdfBuffer } from '@/lib/pdf/ReportCardPDF';
import { sendWhatsAppTemplate } from '@/lib/whatsapp/client';
import { enforceRateLimit } from '@/lib/security/rate-limit';

const sendSchema = z.object({
     exam_name: z.string().min(2).max(100),
     class_section: z.string().optional(),
     mark_ids: z.array(z.string().uuid()).optional(),
});

export async function POST(request: Request) {
     const auth = await requireApiRole(['admin']);
     if (!auth.ok) return auth.response;

     const limited = enforceRateLimit(request, {
          keyPrefix: 'reports-send',
          identifier: auth.user.id,
          limit: 5,
          windowMs: 60_000,
     });
     if (limited) return limited;

     let body: unknown;
     try {
          body = await request.json();
     } catch {
          return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
     }

     const parsed = sendSchema.safeParse(body);
     if (!parsed.success) {
          return NextResponse.json(
               { error: 'Invalid dispatch parameters.' },
               { status: 400 }
          );
     }

     const adminSupabase = createAdminClient();

     let query = adminSupabase
          .from('exam_marks')
          .select(
               `
      id,
      exam_name,
      subjects_json,
      percentage,
      grade,
      attendance_pct,
      students!inner (
        admission_no,
        roll_no,
        name,
        class_section,
        date_of_birth,
        gender,
        parent_name,
        parent_whatsapp
      )
    `
          )
          .eq('school_id', auth.school.id)
          .eq('exam_name', parsed.data.exam_name);

     if (parsed.data.mark_ids && parsed.data.mark_ids.length > 0) {
          query = query.in('id', parsed.data.mark_ids);
     } else if (parsed.data.class_section && parsed.data.class_section !== 'ALL') {
          query = query.eq('students.class_section', parsed.data.class_section);
     }

     const [recordsRes, ayRes, classesRes, staffRes] = await Promise.all([
          query,
          adminSupabase
               .from('academic_years')
               .select('name')
               .eq('school_id', auth.school.id)
               .eq('is_active', true)
               .limit(1)
               .maybeSingle(),
          adminSupabase
               .from('school_classes')
               .select('class_section, grade, section, class_teacher_id')
               .eq('school_id', auth.school.id),
          adminSupabase
               .from('users')
               .select('id, full_name, role, assigned_class')
               .eq('school_id', auth.school.id)
               .in('role', ['faculty', 'principal']),
     ]);

     const records = recordsRes.data;
     if (recordsRes.error || !records || records.length === 0) {
          return NextResponse.json(
               { error: 'No marks records found to generate report cards.' },
               { status: 404 }
          );
     }

     const staffList = staffRes.data ?? [];
     const staffById = new Map(staffList.map((u) => [u.id, u.full_name]));
     const facultyByClass = new Map<string, string>();
     let principalName: string | null = null;

     for (const member of staffList) {
          if (member.role === 'principal' && !principalName) {
               principalName = member.full_name;
          }
          if (member.role === 'faculty' && member.assigned_class) {
               facultyByClass.set(member.assigned_class, member.full_name);
          }
     }

     const classMetaMap = new Map(
          (classesRes.data ?? []).map((c) => [c.class_section, c])
     );

     const activeSession = ayRes.data?.name ?? null;
     const todayStr = new Date().toISOString().slice(0, 10);
     const results = [];

     for (const record of records) {
          const student = Array.isArray(record.students)
               ? record.students[0]
               : record.students;

          const classMeta = classMetaMap.get(student.class_section);
          const classTeacherName =
               (classMeta?.class_teacher_id
                    ? staffById.get(classMeta.class_teacher_id)
                    : null) ||
               facultyByClass.get(student.class_section) ||
               null;

          const pdfBuffer = await renderReportCardPdfBuffer({
               schoolName: auth.school.name,
               schoolAddress: auth.school.address || 'Main Campus',
               examName: record.exam_name,
               generatedDate: todayStr,
               studentName: student.name,
               rollNo: student.roll_no,
               classSection: student.class_section,
               grade: classMeta?.grade ?? null,
               section: classMeta?.section ?? null,
               session: activeSession,
               admissionNo: student.admission_no ?? null,
               dateOfBirth: student.date_of_birth ?? null,
               gender: student.gender ?? null,
               parentName: student.parent_name,
               subjects: (record.subjects_json as Record<string, number>) || {},
               attendancePct:
                    record.attendance_pct !== null ? Number(record.attendance_pct) : null,
               classTeacherName,
               principalName,
          });

          const safeSlug =
               `${record.exam_name}_${student.class_section}_R${student.roll_no}`.replace(
                    /[^a-zA-Z0-9_-]+/g,
                    '_'
               );
          const storagePath = `${auth.school.id}/report-cards/${safeSlug}_${Date.now()}.pdf`;

          const { error: uploadErr } = await adminSupabase.storage
               .from('school-files')
               .upload(storagePath, pdfBuffer, {
                    contentType: 'application/pdf',
                    upsert: false,
               });

          if (uploadErr) {
               results.push({
                    studentName: student.name,
                    delivered: false,
                    mode: 'sandbox' as const,
                    error: uploadErr.message,
               });
               continue;
          }

          const { data: signed } = await adminSupabase.storage
               .from('school-files')
               .createSignedUrl(storagePath, 86400);

          const wa = await sendWhatsAppTemplate({
               to: student.parent_whatsapp,
               templateName: 'exam_report_card',
               bodyParams: [
                    student.parent_name,
                    student.name,
                    record.exam_name,
                    `${record.percentage}% (Grade ${record.grade})`,
                    auth.school.name,
               ],
               documentUrl: signed?.signedUrl,
               documentFilename: `ReportCard_${safeSlug}.pdf`,
               phoneNumberId: auth.school.wa_phone_id,
          });

          await adminSupabase
               .from('exam_marks')
               .update({
                    report_pdf_url: storagePath,
                    wa_sent: wa.delivered,
               })
               .eq('id', record.id)
               .eq('school_id', auth.school.id);

          results.push({
               studentName: student.name,
               to: student.parent_whatsapp,
               delivered: wa.delivered,
               mode: wa.mode,
               error: wa.error,
          });
     }

     return NextResponse.json({
          sent_count: results.filter((r) => r.delivered).length,
          total_count: results.length,
          results,
     });
}
