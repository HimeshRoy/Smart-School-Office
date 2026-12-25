import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiRole } from '@/lib/auth/api-guard';
import { sendWhatsAppTemplate } from '@/lib/whatsapp/client';
import { enforceRateLimit } from '@/lib/security/rate-limit';

const broadcastSchema = z.object({
     circular_id: z.string().uuid(),
});

export async function POST(request: Request) {
     const auth = await requireApiRole(['admin']);
     if (!auth.ok) return auth.response;

     const limited = enforceRateLimit(request, {
          keyPrefix: 'circular-broadcast',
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

     const parsed = broadcastSchema.safeParse(body);
     if (!parsed.success) {
          return NextResponse.json({ error: 'Valid circular_id is required.' }, { status: 400 });
     }

     // 1. Fetch circular under RLS
     const { data: circular, error: circErr } = await auth.supabase
          .from('circulars')
          .select('*')
          .eq('id', parsed.data.circular_id)
          .eq('school_id', auth.school.id)
          .single();

     if (circErr || !circular) {
          return NextResponse.json({ error: 'Circular not found.' }, { status: 404 });
     }

     if (circular.status === 'sent') {
          return NextResponse.json(
               { error: 'This circular has already been broadcast.' },
               { status: 409 }
          );
     }

     // 2. Query targeted parent audience (ALL / BUS / specific class)
     let stuQuery = auth.supabase
          .from('students')
          .select('id, name, parent_name, parent_whatsapp')
          .eq('school_id', auth.school.id);

     if (circular.target_group === 'BUS') {
          stuQuery = stuQuery.eq('uses_bus', true);
     } else if (circular.target_group !== 'ALL') {
          stuQuery = stuQuery.eq('class_section', circular.target_group);
     }

     const { data: recipients, error: stuErr } = await stuQuery;
     if (stuErr || !recipients || recipients.length === 0) {
          return NextResponse.json(
               { error: `No students match target group "${circular.target_group}".` },
               { status: 404 }
          );
     }

     // Deduplicate parent WhatsApp numbers (siblings share one message)
     const uniqueParents = Array.from(
          new Map(recipients.map((r) => [r.parent_whatsapp, r])).values()
     );

     let signedAttachmentUrl: string | undefined;
     if (circular.attachment_url && circular.attachment_url.endsWith('.pdf')) {
          const { data: signed } = await auth.supabase.storage
               .from('school-files')
               .createSignedUrl(circular.attachment_url, 86400);
          signedAttachmentUrl = signed?.signedUrl;
     }

     // 3. Dispatch in controlled batches of 20 msgs/wave to stay inside Meta rate limits
     const BATCH_SIZE = 20;
     let sentCount = 0;
     let mode: 'live' | 'sandbox' = 'sandbox';

     for (let i = 0; i < uniqueParents.length; i += BATCH_SIZE) {
          const batch = uniqueParents.slice(i, i + BATCH_SIZE);
          const results = await Promise.all(
               batch.map((parent) =>
                    sendWhatsAppTemplate({
                         to: parent.parent_whatsapp,
                         templateName: 'official_school_circular',
                         bodyParams: [
                              auth.school.name,
                              circular.title,
                              circular.message_body.slice(0, 900),
                         ],
                         documentUrl: signedAttachmentUrl,
                         documentFilename: `${circular.title.replace(/[^a-zA-Z0-9_-]+/g, '_')}.pdf`,
                         phoneNumberId: auth.school.wa_phone_id,
                    })
               )
          );

          for (const r of results) {
               if (r.mode === 'live') mode = 'live';
               if (r.delivered) sentCount += 1;
          }
     }

     // 4. Mark circular as sent & store delivery count
     const { error: updateErr } = await auth.supabase
          .from('circulars')
          .update({
               status: 'sent',
               sent_count: sentCount,
               sent_at: new Date().toISOString(),
          })
          .eq('id', circular.id)
          .eq('school_id', auth.school.id);

     if (updateErr) {
          return NextResponse.json({ error: updateErr.message }, { status: 500 });
     }

     return NextResponse.json({
          circular_id: circular.id,
          recipients_targeted: uniqueParents.length,
          sent_count: sentCount,
          mode,
     });
}
