import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiRole } from '@/lib/auth/api-guard';
import { createAdminClient } from '@/lib/supabase/admin';
import { renderTransferCertificatePdfBuffer } from '@/lib/pdf/TransferCertificatePDF';
import { sendWhatsAppTemplate } from '@/lib/whatsapp/client';

const patchTcSchema = z.object({
  status: z.enum(['Issued', 'Revoked']).optional(),
  send_whatsapp: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole(['principal']);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = patchTcSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid TC update payload.' }, { status: 400 });
  }

  const adminSupabase = createAdminClient();
  const { data: existing, error: fetchErr } = await adminSupabase
    .from('transfer_certificates')
    .select('*')
    .eq('id', id)
    .eq('school_id', auth.school.id)
    .single();

  if (fetchErr || !existing) {
    return NextResponse.json(
      { error: 'Transfer Certificate not found.' },
      { status: 404 }
    );
  }

  const updates: Record<string, unknown> = {};

  if (parsed.data.status) {
    updates.status = parsed.data.status;
  }

  if (parsed.data.send_whatsapp) {
    if ((parsed.data.status ?? existing.status) === 'Revoked') {
      return NextResponse.json(
        { error: 'Cannot send a revoked Transfer Certificate on WhatsApp.' },
        { status: 400 }
      );
    }

    const { data: ay } = await adminSupabase
      .from('academic_years')
      .select('name')
      .eq('school_id', auth.school.id)
      .eq('is_active', true)
      .limit(1)
      .single();

    const year = new Date().getFullYear();
    const academicSession =
      ay?.name || `${year}-${String(year + 1).slice(-2)}`;

    const pdfBuffer = await renderTransferCertificatePdfBuffer({
      schoolName: auth.school.name,
      schoolAddress: auth.school.address || 'Main Campus',
      academicSession,
      tcNumber: existing.tc_number,
      issuedDate: new Date(existing.issued_at).toISOString().slice(0, 10),
      status: 'Issued',
      studentName: existing.student_name,
      rollNo: existing.roll_no,
      classSection: existing.class_section,
      parentName: existing.parent_name,
      admissionNo: existing.admission_no,
      dateOfBirth: existing.date_of_birth,
      dateOfLeaving: existing.date_of_leaving,
      promotionStatus: existing.promotion_status,
      feeDuesCleared: existing.fee_dues_cleared,
      pendingFeeAtIssue: Number(existing.pending_fee_at_issue || 0),
      conduct: existing.conduct,
      reasonForLeaving: existing.reason_for_leaving,
      remarks: existing.remarks,
      principalName: auth.user.full_name,
    });

    const storagePath = `${auth.school.id}/tc/${existing.tc_number}_${Date.now()}.pdf`;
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
      to: existing.parent_whatsapp,
      templateName: 'transfer_certificate_issued',
      bodyParams: [
        existing.parent_name,
        existing.student_name,
        existing.tc_number,
        auth.school.name,
      ],
      documentUrl: signed?.data?.signedUrl,
      documentFilename: `TransferCertificate_${existing.tc_number}.pdf`,
      phoneNumberId: auth.school.wa_phone_id,
    });

    if (wa.delivered) {
      updates.wa_sent = true;
    } else {
      return NextResponse.json(
        { error: wa.error || 'WhatsApp delivery failed.' },
        { status: 500 }
      );
    }
  }

  if (Object.keys(updates).length > 0) {
    const { error: updateErr } = await adminSupabase
      .from('transfer_certificates')
      .update(updates)
      .eq('id', id)
      .eq('school_id', auth.school.id);

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }
  }

  return NextResponse.json({ updated: true });
}
