import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiRole } from '@/lib/auth/api-guard';
import { createAdminClient } from '@/lib/supabase/admin';
import { sanitizeCell } from '@/lib/security/sanitize';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { renderTransferCertificatePdfBuffer } from '@/lib/pdf/TransferCertificatePDF';
import { sendWhatsAppTemplate } from '@/lib/whatsapp/client';

const issueTcSchema = z.object({
     student_id: z.string().uuid('Please select a valid student.'),
     admission_no: z.string().max(40).optional().nullable(),
     date_of_birth: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date of birth.')
          .optional()
          .nullable()
          .or(z.literal('')),
     date_of_leaving: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date of leaving.'),
     promotion_status: z.string().min(2).max(120),
     conduct: z.string().min(2).max(60),
     reason_for_leaving: z.string().min(2).max(160),
     remarks: z.string().max(300).optional().nullable(),
     override_pending_dues: z.boolean().optional().default(false),
     send_whatsapp: z.boolean().optional().default(true),
});

async function getActiveSessionName(schoolId: string): Promise<string> {
     const adminSupabase = createAdminClient();
     const { data } = await adminSupabase
          .from('academic_years')
          .select('name')
          .eq('school_id', schoolId)
          .eq('is_active', true)
          .limit(1)
          .single();

     if (data?.name) return data.name;
     const year = new Date().getFullYear();
     return `${year}-${String(year + 1).slice(-2)}`;
}

export async function GET() {
     const auth = await requireApiRole(['principal']);
     if (!auth.ok) return auth.response;

     const adminSupabase = createAdminClient();

     const [tcsRes, studentsRes, feesRes, sessionName] = await Promise.all([
          adminSupabase
               .from('transfer_certificates')
               .select('*')
               .eq('school_id', auth.school.id)
               .order('issued_at', { ascending: false }),
          adminSupabase
               .from('students')
               .select(
                    'id, admission_no, roll_no, name, class_section, date_of_birth, parent_name, parent_whatsapp'
               )
               .eq('school_id', auth.school.id),
          adminSupabase
               .from('fee_ledger')
               .select('student_id, total_due, paid_amount')
               .eq('school_id', auth.school.id),
          getActiveSessionName(auth.school.id),
     ]);

     if (tcsRes.error) {
          return NextResponse.json({ error: tcsRes.error.message }, { status: 500 });
     }

     const pendingByStudent = new Map<string, number>();
     for (const f of feesRes.data ?? []) {
          const dueLeft = Math.max(
               0,
               Number(f.total_due || 0) - Number(f.paid_amount || 0)
          );
          if (dueLeft > 0) {
               pendingByStudent.set(
                    f.student_id,
                    Number(((pendingByStudent.get(f.student_id) || 0) + dueLeft).toFixed(2))
               );
          }
     }

     const issuedStudentIds = new Set(
          (tcsRes.data ?? [])
               .filter((tc) => tc.status === 'Issued' && tc.student_id)
               .map((tc) => tc.student_id as string)
     );

     const students = (studentsRes.data ?? [])
          .map((s) => ({
               ...s,
               admission_no: s.admission_no ?? null,
               date_of_birth: s.date_of_birth ?? null,
               pending_fee: pendingByStudent.get(s.id) || 0,
               has_active_tc: issuedStudentIds.has(s.id),
          }))
          .sort((a, b) => {
               const clsCmp = a.class_section.localeCompare(b.class_section, undefined, {
                    numeric: true,
               });
               if (clsCmp !== 0) return clsCmp;
               return a.roll_no.localeCompare(b.roll_no, undefined, { numeric: true });
          });

     return NextResponse.json({
          certificates: tcsRes.data ?? [],
          students,
          academic_session: sessionName,
     });
}

export async function POST(request: Request) {
     const auth = await requireApiRole(['principal']);
     if (!auth.ok) return auth.response;

     const limited = enforceRateLimit(request, {
          keyPrefix: 'principal-issue-tc',
          identifier: auth.user.id,
          limit: 20,
          windowMs: 60_000,
     });
     if (limited) return limited;

     let body: unknown;
     try {
          body = await request.json();
     } catch {
          return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
     }

     const parsed = issueTcSchema.safeParse(body);
     if (!parsed.success) {
          return NextResponse.json(
               { error: parsed.error.issues[0]?.message || 'Validation failed.' },
               { status: 400 }
          );
     }

     const adminSupabase = createAdminClient();

     // 1. Verify student belongs to this school and pull master Admission No. & DOB
     const { data: student, error: stuErr } = await adminSupabase
          .from('students')
          .select(
               'id, admission_no, roll_no, name, class_section, date_of_birth, parent_name, parent_whatsapp'
          )
          .eq('id', parsed.data.student_id)
          .eq('school_id', auth.school.id)
          .single();

     if (stuErr || !student) {
          return NextResponse.json({ error: 'Student not found.' }, { status: 404 });
     }

     // 2. Prevent duplicate active TC for the same student
     const { data: activeExisting } = await adminSupabase
          .from('transfer_certificates')
          .select('id, tc_number')
          .eq('school_id', auth.school.id)
          .eq('student_id', student.id)
          .eq('status', 'Issued')
          .limit(1);

     if (activeExisting && activeExisting.length > 0) {
          return NextResponse.json(
               {
                    error: `An active Transfer Certificate (${activeExisting[0].tc_number}) is already issued for ${student.name}. Revoke it first to re-issue.`,
               },
               { status: 409 }
          );
     }

     // 3. Check live pending fee dues from fee_ledger
     const { data: feeRows } = await adminSupabase
          .from('fee_ledger')
          .select('total_due, paid_amount')
          .eq('school_id', auth.school.id)
          .eq('student_id', student.id);

     const pendingFee = Number(
          (feeRows ?? [])
               .reduce(
                    (sum, f) =>
                         sum + Math.max(0, Number(f.total_due || 0) - Number(f.paid_amount || 0)),
                    0
               )
               .toFixed(2)
     );

     if (pendingFee > 0 && !parsed.data.override_pending_dues) {
          return NextResponse.json(
               {
                    error: `${student.name} has ₹${pendingFee.toLocaleString('en-IN')} in pending fees. Clear dues in Fee Ledger or enable Principal Override to issue TC.`,
               },
               { status: 400 }
          );
     }

     // 4. Generate unique sequential TC number (e.g. TC-2026-0001)
     const yearTag = new Date().getFullYear();
     const { count: existingCount } = await adminSupabase
          .from('transfer_certificates')
          .select('id', { count: 'exact', head: true })
          .eq('school_id', auth.school.id);

     const seq = String((existingCount ?? 0) + 1).padStart(4, '0');
     const tcNumber = `TC-${yearTag}-${seq}`;

     const resolvedAdmissionNo = parsed.data.admission_no?.trim()
          ? sanitizeCell(parsed.data.admission_no).toUpperCase()
          : student.admission_no || null;

     const resolvedDob =
          parsed.data.date_of_birth?.trim() || student.date_of_birth || null;

     const { data: created, error: insertErr } = await adminSupabase
          .from('transfer_certificates')
          .insert({
               school_id: auth.school.id,
               student_id: student.id,
               tc_number: tcNumber,
               student_name: student.name,
               roll_no: student.roll_no,
               class_section: student.class_section,
               parent_name: student.parent_name,
               parent_whatsapp: student.parent_whatsapp,
               admission_no: resolvedAdmissionNo,
               date_of_birth: resolvedDob,
               date_of_leaving: parsed.data.date_of_leaving,
               promotion_status: sanitizeCell(parsed.data.promotion_status),
               fee_dues_cleared: pendingFee === 0,
               pending_fee_at_issue: pendingFee,
               conduct: sanitizeCell(parsed.data.conduct),
               reason_for_leaving: sanitizeCell(parsed.data.reason_for_leaving),
               remarks: parsed.data.remarks?.trim()
                    ? sanitizeCell(parsed.data.remarks)
                    : null,
               status: 'Issued',
               wa_sent: false,
               issued_by: auth.user.id,
          })
          .select('*')
          .single();

     if (insertErr || !created) {
          return NextResponse.json(
               { error: insertErr?.message || 'Could not issue Transfer Certificate.' },
               { status: 500 }
          );
     }

     // 5. Optional instant WhatsApp PDF delivery
     let waDelivered = false;
     if (parsed.data.send_whatsapp) {
          try {
               const academicSession = await getActiveSessionName(auth.school.id);
               const pdfBuffer = await renderTransferCertificatePdfBuffer({
                    schoolName: auth.school.name,
                    schoolAddress: auth.school.address || 'Main Campus',
                    academicSession,
                    tcNumber: created.tc_number,
                    issuedDate: new Date(created.issued_at).toISOString().slice(0, 10),
                    status: 'Issued',
                    studentName: created.student_name,
                    rollNo: created.roll_no,
                    classSection: created.class_section,
                    parentName: created.parent_name,
                    admissionNo: created.admission_no,
                    dateOfBirth: created.date_of_birth,
                    dateOfLeaving: created.date_of_leaving,
                    promotionStatus: created.promotion_status,
                    feeDuesCleared: created.fee_dues_cleared,
                    pendingFeeAtIssue: Number(created.pending_fee_at_issue || 0),
                    conduct: created.conduct,
                    reasonForLeaving: created.reason_for_leaving,
                    remarks: created.remarks,
                    principalName: auth.user.full_name,
               });

               const storagePath = `${auth.school.id}/tc/${created.tc_number}_${Date.now()}.pdf`;
               const { error: uploadErr } = await adminSupabase.storage
                    .from('school-files')
                    .upload(storagePath, pdfBuffer, {
                         contentType: 'application/pdf',
                         upsert: false,
                    });

               const signed = !uploadErr
                    ? await adminSupabase.storage
                         .from('school-files')
                         .createSignedUrl(storagePath, 86400)
                    : null;

               const wa = await sendWhatsAppTemplate({
                    to: created.parent_whatsapp,
                    templateName: 'transfer_certificate_issued',
                    bodyParams: [
                         created.parent_name,
                         created.student_name,
                         created.tc_number,
                         auth.school.name,
                    ],
                    documentUrl: signed?.data?.signedUrl,
                    documentFilename: `TransferCertificate_${created.tc_number}.pdf`,
                    phoneNumberId: auth.school.wa_phone_id,
               });

               if (wa.delivered) {
                    waDelivered = true;
                    await adminSupabase
                         .from('transfer_certificates')
                         .update({ wa_sent: true })
                         .eq('id', created.id)
                         .eq('school_id', auth.school.id);
               }
          } catch {
               // TC is still issued cleanly even if WhatsApp dispatch fails
          }
     }

     return NextResponse.json(
          { certificate: { ...created, wa_sent: waDelivered } },
          { status: 201 }
     );
}
