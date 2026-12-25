import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiRole } from '@/lib/auth/api-guard';
import { normalizeWhatsAppNumber, sanitizeCell } from '@/lib/security/sanitize';
import { sendWhatsAppTemplate } from '@/lib/whatsapp/client';

const createLeadSchema = z.object({
     parent_name: z.string().min(2).max(120),
     parent_phone: z.string().min(10).max(20),
     grade_interested: z.string().min(1).max(40),
     visit_date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional()
          .nullable(),
     transcript: z.string().max(5000).optional().nullable(),
     send_brochure: z.boolean().optional().default(true),
});

export async function GET() {
     const auth = await requireApiRole(['principal', 'admin']);
     if (!auth.ok) return auth.response;

     const { data, error } = await auth.supabase
          .from('admission_leads')
          .select('*')
          .eq('school_id', auth.school.id)
          .order('created_at', { ascending: false });

     if (error) {
          return NextResponse.json({ error: error.message }, { status: 500 });
     }

     return NextResponse.json({ leads: data ?? [] });
}

export async function POST(request: Request) {
     const auth = await requireApiRole(['admin']);
     if (!auth.ok) return auth.response;

     let body: unknown;
     try {
          body = await request.json();
     } catch {
          return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
     }

     const parsed = createLeadSchema.safeParse(body);
     if (!parsed.success) {
          return NextResponse.json(
               { error: parsed.error.issues[0]?.message || 'Validation failed' },
               { status: 400 }
          );
     }

     const phone = normalizeWhatsAppNumber(parsed.data.parent_phone);
     const visitDate = parsed.data.visit_date || null;

     const { data: lead, error: insertErr } = await auth.supabase
          .from('admission_leads')
          .insert({
               school_id: auth.school.id,
               parent_name: sanitizeCell(parsed.data.parent_name),
               parent_phone: phone,
               grade_interested: sanitizeCell(parsed.data.grade_interested),
               visit_date: visitDate,
               transcript: parsed.data.transcript || null,
               status: visitDate ? 'Visit Booked' : 'New',
          })
          .select('*')
          .single();

     if (insertErr || !lead) {
          return NextResponse.json(
               { error: insertErr?.message || 'Could not create lead' },
               { status: 500 }
          );
     }

     let waSent = false;
     if (parsed.data.send_brochure) {
          const wa = await sendWhatsAppTemplate({
               to: phone,
               templateName: 'admission_brochure_v1',
               bodyParams: [
                    lead.parent_name || 'Parent',
                    auth.school.name,
                    lead.grade_interested,
                    auth.school.maps_url || 'Campus Main Gate',
               ],
               documentUrl: auth.school.brochure_url || undefined,
               phoneNumberId: auth.school.wa_phone_id,
          });
          if (wa.delivered) {
               waSent = true;
               await auth.supabase
                    .from('admission_leads')
                    .update({ wa_brochure_sent: true })
                    .eq('id', lead.id);
          }
     }

     return NextResponse.json({ lead: { ...lead, wa_brochure_sent: waSent } });
}
