import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiRole } from '@/lib/auth/api-guard';
import { sendWhatsAppTemplate } from '@/lib/whatsapp/client';

const patchLeadSchema = z.object({
     status: z.enum(['New', 'Visit Booked', 'Visited', 'Enrolled', 'Lost']).optional(),
     visit_date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .nullable()
          .optional(),
     resend_brochure: z.boolean().optional(),
});

export async function PATCH(
     request: Request,
     context: { params: Promise<{ id: string }> }
) {
     const auth = await requireApiRole(['admin']);
     if (!auth.ok) return auth.response;

     const { id } = await context.params;

     let body: unknown;
     try {
          body = await request.json();
     } catch {
          return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
     }

     const parsed = patchLeadSchema.safeParse(body);
     if (!parsed.success) {
          return NextResponse.json({ error: 'Invalid update payload' }, { status: 400 });
     }

     const { data: existing, error: fetchErr } = await auth.supabase
          .from('admission_leads')
          .select('*')
          .eq('id', id)
          .eq('school_id', auth.school.id)
          .single();

     if (fetchErr || !existing) {
          return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
     }

     const updates: Record<string, unknown> = {};
     if (parsed.data.status) updates.status = parsed.data.status;
     if (parsed.data.visit_date !== undefined) updates.visit_date = parsed.data.visit_date;

     if (parsed.data.resend_brochure) {
          const wa = await sendWhatsAppTemplate({
               to: existing.parent_phone,
               templateName: 'admission_brochure_v1',
               bodyParams: [
                    existing.parent_name || 'Parent',
                    auth.school.name,
                    existing.grade_interested,
                    auth.school.maps_url || 'Campus Main Gate',
               ],
               documentUrl: auth.school.brochure_url || undefined,
               phoneNumberId: auth.school.wa_phone_id,
          });
          if (wa.delivered) {
               updates.wa_brochure_sent = true;
          }
     }

     if (Object.keys(updates).length > 0) {
          const { error: updateErr } = await auth.supabase
               .from('admission_leads')
               .update(updates)
               .eq('id', id)
               .eq('school_id', auth.school.id);

          if (updateErr) {
               return NextResponse.json({ error: updateErr.message }, { status: 500 });
          }
     }

     return NextResponse.json({ updated: true });
}
