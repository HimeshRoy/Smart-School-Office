import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiRole } from '@/lib/auth/api-guard';
import { createAdminClient } from '@/lib/supabase/admin';
import { isValidUuid, sanitizeCell } from '@/lib/security/sanitize';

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

     const { data: existing, error: fetchErr } = await adminSupabase
          .from('fee_ledger')
          .select('id, receipt_no, paid_at')
          .eq('id', id)
          .eq('school_id', auth.school.id)
          .single();

     if (fetchErr || !existing) {
          return NextResponse.json({ error: 'Fee record not found.' }, { status: 404 });
     }

     const today = new Date().toISOString().slice(0, 10);
     const status =
          paidAmount >= totalDue
               ? 'Paid'
               : paidAmount > 0
                    ? 'Partial'
                    : dueDate < today
                         ? 'Overdue'
                         : 'Pending';

     const receiptNo =
          paidAmount > 0
               ? existing.receipt_no ||
               `REC-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`
               : null;

     const paidAt =
          paidAmount > 0 ? existing.paid_at || new Date().toISOString() : null;

     const { error: updateErr } = await adminSupabase
          .from('fee_ledger')
          .update({
               term_name: cleanTerm,
               total_due: totalDue,
               paid_amount: paidAmount,
               due_date: dueDate,
               status,
               receipt_no: receiptNo,
               receipt_pdf_url: null,
               paid_at: paidAt,
          })
          .eq('id', id)
          .eq('school_id', auth.school.id);

     if (updateErr) {
          return NextResponse.json({ error: updateErr.message }, { status: 500 });
     }

     return NextResponse.json({
          updated: true,
          status,
          total_due: totalDue,
          paid_amount: paidAmount,
          receipt_no: receiptNo,
          paid_at: paidAt,
     });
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
