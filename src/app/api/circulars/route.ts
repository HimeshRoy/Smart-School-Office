import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiRole } from '@/lib/auth/api-guard';
import { sanitizeCell } from '@/lib/security/sanitize';

const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024; // 8 MB
const ALLOWED_MIME_TYPES = new Set([
     'application/pdf',
     'image/jpeg',
     'image/png',
     'image/webp',
]);

const createCircularSchema = z.object({
     title: z.string().min(3, 'Title must be at least 3 characters.').max(140),
     target_group: z.string().min(1).max(30),
     message_body: z.string().min(5, 'Message body is too short.').max(2000),
});

export async function GET() {
     const auth = await requireApiRole(['principal', 'admin', 'faculty']);
     if (!auth.ok) return auth.response;

     let query = auth.supabase
          .from('circulars')
          .select(
               `
      id,
      title,
      target_group,
      message_body,
      attachment_url,
      status,
      sent_count,
      read_count,
      created_by,
      sent_at,
      created_at
    `
          )
          .eq('school_id', auth.school.id)
          .order('created_at', { ascending: false });

     if (auth.user.role === 'faculty' && auth.user.assigned_class) {
          query = query.or(
               `created_by.eq.${auth.user.id},target_group.eq.ALL,target_group.eq.${auth.user.assigned_class}`
          );
     }

     const { data, error } = await query;
     if (error) {
          return NextResponse.json({ error: error.message }, { status: 500 });
     }

     return NextResponse.json({ circulars: data ?? [] });
}

export async function POST(request: Request) {
     const auth = await requireApiRole(['admin', 'faculty']);
     if (!auth.ok) return auth.response;

     const contentType = request.headers.get('content-type') || '';
     let title = '';
     let targetGroup = '';
     let messageBody = '';
     let attachmentFile: File | null = null;

     if (contentType.includes('multipart/form-data')) {
          const fd = await request.formData();
          title = String(fd.get('title') ?? '');
          targetGroup = String(fd.get('target_group') ?? '');
          messageBody = String(fd.get('message_body') ?? '');
          const maybeFile = fd.get('attachment');
          if (maybeFile instanceof File && maybeFile.size > 0) {
               attachmentFile = maybeFile;
          }
     } else {
          let body: Record<string, unknown>;
          try {
               body = await request.json();
          } catch {
               return NextResponse.json({ error: 'Invalid request payload' }, { status: 400 });
          }
          title = String(body.title ?? '');
          targetGroup = String(body.target_group ?? '');
          messageBody = String(body.message_body ?? '');
     }

     const parsed = createCircularSchema.safeParse({
          title: sanitizeCell(title),
          target_group: sanitizeCell(targetGroup).toUpperCase(),
          message_body: messageBody.trim(),
     });

     if (!parsed.success) {
          return NextResponse.json(
               { error: parsed.error.issues[0]?.message || 'Validation failed' },
               { status: 400 }
          );
     }

     // Faculty can only draft circulars for their own assigned class
     const finalTarget =
          auth.user.role === 'faculty' && auth.user.assigned_class
               ? auth.user.assigned_class.toUpperCase()
               : parsed.data.target_group;

     let attachmentPath: string | null = null;

     if (attachmentFile) {
          if (attachmentFile.size > MAX_ATTACHMENT_BYTES) {
               return NextResponse.json(
                    { error: 'Attachment must be 8 MB or smaller.' },
                    { status: 400 }
               );
          }
          if (!ALLOWED_MIME_TYPES.has(attachmentFile.type)) {
               return NextResponse.json(
                    { error: 'Only PDF, JPG, PNG, or WebP attachments are allowed.' },
                    { status: 400 }
               );
          }

          const ext =
               attachmentFile.type === 'application/pdf'
                    ? 'pdf'
                    : attachmentFile.type === 'image/png'
                         ? 'png'
                         : attachmentFile.type === 'image/webp'
                              ? 'webp'
                              : 'jpg';

          const buffer = Buffer.from(await attachmentFile.arrayBuffer());
          attachmentPath = `${auth.school.id}/circulars/${Date.now()}.${ext}`;

          const { error: uploadErr } = await auth.supabase.storage
               .from('school-files')
               .upload(attachmentPath, buffer, {
                    contentType: attachmentFile.type,
                    upsert: false,
               });

          if (uploadErr) {
               return NextResponse.json(
                    { error: `Attachment upload failed: ${uploadErr.message}` },
                    { status: 500 }
               );
          }
     }

     const { data: created, error: insertErr } = await auth.supabase
          .from('circulars')
          .insert({
               school_id: auth.school.id,
               title: parsed.data.title,
               target_group: finalTarget,
               message_body: parsed.data.message_body,
               attachment_url: attachmentPath,
               status: 'draft',
               created_by: auth.user.id,
          })
          .select('*')
          .single();

     if (insertErr) {
          return NextResponse.json({ error: insertErr.message }, { status: 500 });
     }

     return NextResponse.json({ circular: created });
}
