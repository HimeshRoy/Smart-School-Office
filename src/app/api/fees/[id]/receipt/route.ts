import { NextResponse } from 'next/server';
import { requireApiRole } from '@/lib/auth/api-guard';
import { createAdminClient } from '@/lib/supabase/admin';
import { isValidUuid } from '@/lib/security/sanitize';
import { renderReceiptPdfBuffer } from '@/lib/pdf/ReceiptPDF';

export async function GET(
     _request: Request,
     context: { params: Promise<{ id: string }> }
) {
     const auth = await requireApiRole(['admin', 'principal']);
     if (!auth.ok) return auth.response;

     const { id } = await context.params;
     if (!isValidUuid(id)) {
          return NextResponse.json({ error: 'Invalid receipt ID.' }, { status: 400 });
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
        receipt_pdf_url,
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
          return NextResponse.json({ error: 'Receipt not found.' }, { status: 404 });
     }

     const fee = feeRes.data;
     if (Number(fee.paid_amount) <= 0) {
          return NextResponse.json(
               { error: 'Receipt is available once at least a partial payment is recorded.' },
               { status: 400 }
          );
     }

     const receiptNo = fee.receipt_no || `REC-${fee.id.slice(0, 8).toUpperCase()}`;

     if (fee.receipt_pdf_url) {
          const { data: fileBlob } = await adminSupabase.storage
               .from('school-files')
               .download(fee.receipt_pdf_url);

          if (fileBlob) {
               const arrayBuffer = await fileBlob.arrayBuffer();
               return new NextResponse(arrayBuffer, {
                    headers: {
                         'Content-Type': 'application/pdf',
                         'Content-Disposition': `attachment; filename="${receiptNo}.pdf"`,
                         'Cache-Control': 'private, no-store',
                    },
               });
          }
     }

     const student = Array.isArray(fee.students) ? fee.students[0] : fee.students;
     const pdfBuffer = await renderReceiptPdfBuffer({
          receiptNo,
          paidAt: (fee.paid_at || new Date().toISOString()).slice(0, 10),
          schoolName: auth.school.name,
          schoolAddress: auth.school.address || 'Main Campus',
          studentName: student.name,
          admissionNo: student.admission_no ?? null,
          rollNo: student.roll_no,
          classSection: student.class_section,
          parentName: student.parent_name,
          parentWhatsApp: student.parent_whatsapp,
          termName: fee.term_name,
          totalDue: Number(fee.total_due),
          paidAmount: Number(fee.paid_amount),
          dueDate: fee.due_date,
          session: ayRes.data?.name ?? undefined,
     });

     return new NextResponse(new Uint8Array(pdfBuffer), {
          headers: {
               'Content-Type': 'application/pdf',
               'Content-Disposition': `attachment; filename="${receiptNo}.pdf"`,
               'Cache-Control': 'private, no-store',
          },
     });
}
