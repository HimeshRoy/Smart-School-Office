import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { verifySharedSecret } from '@/lib/security/webhooks';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { normalizeWhatsAppNumber, sanitizeCell } from '@/lib/security/sanitize';
import { sendWhatsAppTemplate } from '@/lib/whatsapp/client';

const voiceWebhookSchema = z
     .object({
          school_id: z.string().uuid().optional(),
          voice_agent_id: z.string().trim().min(1).max(120).optional(),
          parent_name: z.string().trim().max(120).optional(),
          parent_phone: z.string().trim().min(10).max(20),
          grade_interested: z.string().trim().min(1).max(40).default('General Enquiry'),
          call_recording_url: z
               .string()
               .trim()
               .url()
               .refine((url) => /^https?:\/\//i.test(url), 'Recording URL must use http or https.')
               .optional()
               .nullable(),
          transcript: z.string().max(10000).optional().nullable(),
          visit_date: z
               .string()
               .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid visit_date format (YYYY-MM-DD).')
               .optional()
               .nullable(),
     })
     .refine(
          (data) => Boolean(data.school_id || data.voice_agent_id),
          { message: 'Either school_id or voice_agent_id is required.' }
     );

export async function POST(request: Request) {
     const limited = enforceRateLimit(request, {
          keyPrefix: 'voice-webhook',
          limit: 60,
          windowMs: 60_000,
     });
     if (limited) return limited;

     const secretHeader =
          request.headers.get('x-webhook-secret') ||
          request.headers.get('authorization');

     if (!verifySharedSecret(secretHeader, process.env.VOICE_WEBHOOK_SECRET)) {
          return NextResponse.json(
               { error: 'Unauthorized voice webhook' },
               { status: 401 }
          );
     }

     let parsedJson: unknown;
     try {
          parsedJson = await request.json();
     } catch {
          return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
     }

     if (
          typeof parsedJson !== 'object' ||
          parsedJson === null ||
          Array.isArray(parsedJson)
     ) {
          return NextResponse.json({ error: 'JSON object payload required' }, { status: 400 });
     }

     const raw = parsedJson as Record<string, unknown>;

     // Normalize flat payload or Vapi/Retell nested call object
     const callObj =
          typeof raw.call === 'object' && raw.call !== null && !Array.isArray(raw.call)
               ? (raw.call as Record<string, unknown>)
               : raw;
     const analysis =
          typeof callObj.analysis === 'object' && callObj.analysis !== null
               ? (callObj.analysis as Record<string, unknown>)
               : undefined;
     const customer =
          typeof callObj.customer === 'object' && callObj.customer !== null
               ? (callObj.customer as Record<string, unknown>)
               : undefined;

     const extracted = {
          school_id: raw.school_id || undefined,
          voice_agent_id:
               raw.voice_agent_id || callObj.assistantId || callObj.agent_id || undefined,
          parent_name: raw.parent_name || analysis?.parent_name || undefined,
          parent_phone: raw.parent_phone || customer?.number || callObj.from_number,
          grade_interested:
               raw.grade_interested || analysis?.grade_interested || 'General Enquiry',
          call_recording_url:
               raw.call_recording_url || callObj.recordingUrl || callObj.recording_url || null,
          transcript: raw.transcript || callObj.transcript || null,
          visit_date: raw.visit_date || null,
     };

     const parsed = voiceWebhookSchema.safeParse(extracted);
     if (!parsed.success) {
          return NextResponse.json(
               { error: parsed.error.issues[0]?.message || 'Invalid call payload' },
               { status: 400 }
          );
     }

     const normalizedPhone = normalizeWhatsAppNumber(parsed.data.parent_phone);
     if (normalizedPhone.length < 10 || normalizedPhone.length > 15) {
          return NextResponse.json(
               { error: 'Invalid parent_phone number.' },
               { status: 400 }
          );
     }

     const adminSupabase = createAdminClient();

     // Strictly resolve target school by school_id or voice_agent_id (never fall back to an arbitrary school)
     let schoolQuery = adminSupabase.from('schools').select('*').limit(1);
     if (parsed.data.school_id) {
          schoolQuery = schoolQuery.eq('id', parsed.data.school_id);
     } else if (parsed.data.voice_agent_id) {
          schoolQuery = schoolQuery.eq('voice_agent_id', parsed.data.voice_agent_id);
     }

     const { data: schools, error: schoolErr } = await schoolQuery;
     const school = schools?.[0];
     if (schoolErr || !school) {
          return NextResponse.json(
               { error: 'Target school not found' },
               { status: 404 }
          );
     }

     const status = parsed.data.visit_date ? 'Visit Booked' : 'New';

     const { data: lead, error: insertErr } = await adminSupabase
          .from('admission_leads')
          .insert({
               school_id: school.id,
               parent_name: parsed.data.parent_name
                    ? sanitizeCell(parsed.data.parent_name)
                    : null,
               parent_phone: normalizedPhone,
               grade_interested: sanitizeCell(parsed.data.grade_interested),
               call_recording_url: parsed.data.call_recording_url ?? null,
               transcript: parsed.data.transcript ?? null,
               visit_date: parsed.data.visit_date ?? null,
               status,
          })
          .select('*')
          .single();

     if (insertErr || !lead) {
          return NextResponse.json(
               { error: insertErr?.message || 'Failed to save lead' },
               { status: 500 }
          );
     }

     // Send instant WhatsApp brochure + Google Maps campus pin
     const wa = await sendWhatsAppTemplate({
          to: normalizedPhone,
          templateName: 'admission_brochure_v1',
          bodyParams: [
               lead.parent_name || 'Parent',
               school.name,
               lead.grade_interested,
               school.maps_url || 'Contact school office for campus directions',
          ],
          documentUrl: school.brochure_url || undefined,
          documentFilename: `${school.name.replace(/[^a-zA-Z0-9_-]+/g, '_')}_Brochure.pdf`,
          phoneNumberId: school.wa_phone_id,
     });

     if (wa.delivered) {
          await adminSupabase
               .from('admission_leads')
               .update({ wa_brochure_sent: true })
               .eq('id', lead.id)
               .eq('school_id', school.id);
     }

     return NextResponse.json({
          lead_id: lead.id,
          status: lead.status,
          whatsapp_brochure: wa,
     });
}
