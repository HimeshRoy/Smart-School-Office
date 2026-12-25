import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { verifyHmacSha256 } from '@/lib/security/webhooks';

// Meta Webhook Verification Handshake
export async function GET(request: Request) {
     const { searchParams } = new URL(request.url);
     const mode = searchParams.get('hub.mode');
     const token = searchParams.get('hub.verify_token');
     const challenge = searchParams.get('hub.challenge');

     if (
          mode === 'subscribe' &&
          token &&
          process.env.META_WA_VERIFY_TOKEN &&
          token === process.env.META_WA_VERIFY_TOKEN
     ) {
          return new NextResponse(challenge || '', { status: 200 });
     }

     return NextResponse.json({ error: 'Verification failed' }, { status: 403 });
}

// Meta Delivery / Read Status Callback
export async function POST(request: Request) {
     const rawBody = await request.text();
     const signature = request.headers.get('x-hub-signature-256');

     if (
          !verifyHmacSha256(rawBody, signature, process.env.META_APP_SECRET, 'sha256=')
     ) {
          return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 401 });
     }

     let payload: {
          entry?: {
               changes?: {
                    value?: {
                         metadata?: { phone_number_id?: string };
                         statuses?: { status?: string }[];
                    };
               }[];
          }[];
     };

     try {
          payload = JSON.parse(rawBody);
     } catch {
          return NextResponse.json({ error: 'Malformed JSON' }, { status: 400 });
     }

     const adminSupabase = createAdminClient();

     for (const entry of payload.entry ?? []) {
          for (const change of entry.changes ?? []) {
               const phoneId = change.value?.metadata?.phone_number_id;
               const readEvents = (change.value?.statuses ?? []).filter(
                    (s) => s.status === 'read'
               ).length;

               if (!phoneId || readEvents === 0) continue;

               const { data: school } = await adminSupabase
                    .from('schools')
                    .select('id')
                    .eq('wa_phone_id', phoneId)
                    .single();

               if (!school) continue;

               // Increment read_count on the school's latest sent circular (capped at sent_count)
               const { data: latestCircular } = await adminSupabase
                    .from('circulars')
                    .select('id, sent_count, read_count')
                    .eq('school_id', school.id)
                    .eq('status', 'sent')
                    .order('sent_at', { ascending: false })
                    .limit(1)
                    .single();

               if (latestCircular) {
                    const nextRead = Math.min(
                         latestCircular.sent_count,
                         latestCircular.read_count + readEvents
                    );
                    await adminSupabase
                         .from('circulars')
                         .update({ read_count: nextRead })
                         .eq('id', latestCircular.id);
               }
          }
     }

     return NextResponse.json({ received: true });
}
