import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiRole } from '@/lib/auth/api-guard';
import { renderReceiptPdfBuffer } from '@/lib/pdf/ReceiptPDF';
import { sendWhatsAppTemplate } from '@/lib/whatsapp/client';
import { createAdminClient } from '@/lib/supabase/admin';

const recordPaymentSchema = z.object({
     fee_id: z.string().uuid(),
     payment_amount: z.number().positive().max(1000000).optional(),
});

export async function POST(request: Request) {
     const auth = await requireApiRole(['admin']);
     if (!auth.ok) return auth.response;

     let body: unknown;
     try {
          body = await request.json();
     } catch {
          return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
     }

     const parsed = recordPaymentSchema.safeParse(body);
     if (!parsed.success) {
          return NextResponse.json(
               { error: parsed.error.issues[0]?.message || 'Valid fee_id is required.' },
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
        term_name,
        total_due,
        paid_amount,
        due_date,
        status,
        receipt_no,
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
               .eq('id', parsed.data.fee_id)
               .eq('school_id', auth.school.id)
               .single(),
          adminSupabase
               .from('academic_years')
               .select('name')
               .eq('school_id', auth.school.id)
               .eq('is_active', true)
               .limit(1)
               .single(),
     ]);

     if (feeRes.error || !feeRes.data) {
          return NextResponse.json({ error: 'Fee record not found.' }, { status: 404 });
     }

     const fee = feeRes.data;
     const totalDue = Number(fee.total_due);
     const currentPaid = Number(fee.paid_amount);
     const remainingBefore = Number(Math.max(0, totalDue - currentPaid).toFixed(2));

     if (remainingBefore <= 0) {
          return NextResponse.json(
               { error: 'This fee record is already paid in full.' },
               { status: 409 }
          );
     }

     const paymentNow =
          parsed.data.payment_amount !== undefined
               ? Number(parsed.data.payment_amount.toFixed(2))
               : remainingBefore;

     if (paymentNow > remainingBefore) {
          return NextResponse.json(
               {
                    error: `Payment Rs. ${paymentNow} exceeds remaining balance of Rs. ${remainingBefore}.`,
               },
               { status: 400 }
          );
     }

     const newPaidTotal = Number((currentPaid + paymentNow).toFixed(2));
     const balanceAfter = Number(Math.max(0, totalDue - newPaidTotal).toFixed(2));
     const newStatus = balanceAfter <= 0 ? 'Paid' : 'Partial';

     const student = Array.isArray(fee.students) ? fee.students[0] : fee.students;
     const paidAtIso = new Date().toISOString();
     const paidDateLabel = paidAtIso.slice(0, 10);
     const receiptNo =
          fee.receipt_no ||
          `REC-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;

     const pdfBuffer = await renderReceiptPdfBuffer({
          receiptNo,
          paidAt: paidDateLabel,
          schoolName: auth.school.name,
          schoolAddress: auth.school.address || 'Main Campus',
          studentName: student.name,
          admissionNo: student.admission_no ?? null,
          rollNo: student.roll_no,
          classSection: student.class_section,
          parentName: student.parent_name,
          parentWhatsApp: student.parent_whatsapp,
          termName: fee.term_name,
          totalDue,
          paidAmount: newPaidTotal,
          latestPayment: paymentNow,
          dueDate: fee.due_date,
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

     const { error: updateErr } = await adminSupabase
          .from('fee_ledger')
          .update({
               paid_amount: newPaidTotal,
               status: newStatus,
               paid_at: paidAtIso,
               receipt_no: receiptNo,
               receipt_pdf_url: storagePath,
          })
          .eq('id', fee.id)
          .eq('school_id', auth.school.id);

     if (updateErr) {
          return NextResponse.json({ error: updateErr.message }, { status: 500 });
     }

     const { data: signed } = await adminSupabase.storage
          .from('school-files')
          .createSignedUrl(storagePath, 86400);

     const waResult = await sendWhatsAppTemplate({
          to: student.parent_whatsapp,
          templateName: 'fee_payment_receipt',
          bodyParams: [
               student.parent_name,
               student.name,
               fee.term_name,
               `Rs. ${paymentNow.toLocaleString('en-IN')} (Balance: Rs. ${balanceAfter.toLocaleString('en-IN')})`,
               receiptNo,
               auth.school.name,
          ],
          documentUrl: signed?.signedUrl,
          documentFilename: `${receiptNo}.pdf`,
          phoneNumberId: auth.school.wa_phone_id,
     });

     return NextResponse.json({
          fee_id: fee.id,
          status: newStatus,
          payment_received: paymentNow,
          paid_total: newPaidTotal,
          balance_left: balanceAfter,
          receipt_no: receiptNo,
          download_url: `/api/fees/${fee.id}/receipt`,
          whatsapp: waResult,
     });
}
