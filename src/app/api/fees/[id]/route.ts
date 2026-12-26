import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiRole } from '@/lib/auth/api-guard';
import { createAdminClient } from '@/lib/supabase/admin';
import { isValidUuid, sanitizeCell } from '@/lib/security/sanitize';
import { renderReceiptPdfBuffer } from '@/lib/pdf/ReceiptPDF';

const editFeeSchema = z.object({
     term_name: z.string().min(2).max(100),
     total_due: z.number().positive().max(1000000),
     paid_amount: z.number().min(0).max(1000000),
     due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function PATCH(
     request: Request,
     context: { params: Promise<{ id: string }> }
) {
     const auth = await requireApiRole(['admin']);
     if (!auth.ok) return auth.response;

     const { id } = await context.params;
     if (!isValidUuid(id)) {
          return NextResponse.json({ error: 'Invalid fee record ID.' }, { status: 400 });
     }

     let body: unknown;
     try {
          body = await request.json();
     } catch {
          return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
     }

     const parsed = editFeeSchema.safeParse(body);
     if (!parsed.success) {
          return NextResponse.json(
               { error: parsed.error.issues[0]?.message || 'Validation failed' },
               { status: 400 }
          );
     }

     const totalDue = Number(parsed.data.total_due.toFixed(2));
     const paidAmount = Number(parsed.data.paid_amount.toFixed(2));
     const cleanTerm = sanitizeCell(parsed.data.term_name);
     const dueDate = parsed.data.due_date;

     if (paidAmount > totalDue) {
          return NextResponse.json(
               { error: 'Paid amount cannot exceed Total Fee.' },
               { status: 400 }
          );
     }

     const adminSupabase = createAdminClient();

     const [feeRes, ayRes] = await Promise.all([
          adminSupabase
               .from('fee_ledger')
               .select(
                    `
        id,
        receipt_no,
        paid_at,
        students!inner (
          admission_no,
          roll_no,
          name,
          class_section,
          parent_name,
          parent_whatsapp
        )
      `
               )
               .eq('id', id)
               .eq('school_id', auth.school.id)
               .single(),
          adminSupabase
               .from('academic_years')
               .select('name')
               .eq('school_id', auth.school.id)
               .eq('is_active', true)
               .limit(1)
               .maybeSingle(),
     ]);

     if (feeRes.error || !feeRes.data) {
          return NextResponse.json({ error: 'Fee record not found.' }, { status: 404 });
     }

     const existing = feeRes.data;
     const today = new Date().toISOString().slice(0, 10);
     const status =
          paidAmount >= totalDue
               ? 'Paid'
               : paidAmount > 0
                    ? 'Partial'
                    : dueDate < today
                         ? 'Overdue'
                         : 'Pending';

     let receiptNo = existing.receipt_no;
     let receiptPdfUrl: string | null = null;
     let paidAt = existing.paid_at;

     if (paidAmount > 0) {
          receiptNo =
               receiptNo ||
               `REC-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
          paidAt = paidAt || new Date().toISOString();

          const student = Array.isArray(existing.students)
               ? existing.students[0]
               : existing.students;

          const pdfBuffer = await renderReceiptPdfBuffer({
               receiptNo,
               paidAt: paidAt.slice(0, 10),
               schoolName: auth.school.name,
               schoolAddress: auth.school.address || 'Main Campus',
               studentName: student.name,
               admissionNo: student.admission_no ?? null,
               rollNo: student.roll_no,
               classSection: student.class_section,
               parentName: student.parent_name,
               parentWhatsApp: student.parent_whatsapp,
               termName: cleanTerm,
               totalDue,
               paidAmount,
               dueDate,
               session: ayRes.data?.name ?? undefined,
          });

          const storagePath = `${auth.school.id}/receipts/${receiptNo}_${Date.now()}.pdf`;
          const { error: uploadErr } = await adminSupabase.storage
               .from('school-files')
               .upload(storagePath, pdfBuffer, {
                    contentType: 'application/pdf',
                    upsert: true,
               });

          if (uploadErr) {
               return NextResponse.json(
                    { error: `Failed to store receipt PDF: ${uploadErr.message}` },
                    { status: 500 }
               );
          }

          receiptPdfUrl = storagePath;
     } else {
          receiptNo = null;
          paidAt = null;
          receiptPdfUrl = null;
     }

     const { error: updateErr } = await adminSupabase
          .from('fee_ledger')
          .update({
               term_name: cleanTerm,
               total_due: totalDue,
               paid_amount: paidAmount,
               due_date: dueDate,
               status,
               receipt_no: receiptNo,
               receipt_pdf_url: receiptPdfUrl,
               paid_at: paidAt,
          })
          .eq('id', id)
          .eq('school_id', auth.school.id);

     if (updateErr) {
          return NextResponse.json({ error: updateErr.message }, { status: 500 });
     }

     return NextResponse.json({ updated: true, status });
}

export async function DELETE(
     _request: Request,
     context: { params: Promise<{ id: string }> }
) {
     const auth = await requireApiRole(['admin']);
     if (!auth.ok) return auth.response;

     const { id } = await context.params;
     if (!isValidUuid(id)) {
          return NextResponse.json({ error: 'Invalid fee record ID.' }, { status: 400 });
     }

     const adminSupabase = createAdminClient();
     const { error } = await adminSupabase
          .from('fee_ledger')
          .delete()
          .eq('id', id)
          .eq('school_id', auth.school.id);

     if (error) {
          return NextResponse.json({ error: error.message }, { status: 500 });
     }

     return NextResponse.json({ deleted: true });
}
