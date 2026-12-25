import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiRole } from '@/lib/auth/api-guard';
import { createAdminClient } from '@/lib/supabase/admin';
import { sanitizeCell } from '@/lib/security/sanitize';
import { enforceRateLimit } from '@/lib/security/rate-limit';

const createStaffSchema = z.object({
     full_name: z.string().min(2, 'Full name must be at least 2 characters.').max(120),
     email: z.string().email('Enter a valid email address.').max(160),
     password: z.string().min(8, 'Password must be at least 8 characters.').max(72),
     role: z.enum(['faculty', 'admin']).default('faculty'),
     assigned_class: z.string().max(20).optional().nullable(),
     subject: z.string().max(80).optional().nullable(),
     phone: z.string().max(20).optional().nullable(),
});

export async function GET() {
     const auth = await requireApiRole(['principal']);
     if (!auth.ok) return auth.response;

     const adminSupabase = createAdminClient();

     const [staffRes, studentsRes] = await Promise.all([
          adminSupabase
               .from('users')
               .select('id, full_name, email, role, assigned_class, subject, phone, created_at')
               .eq('school_id', auth.school.id)
               .in('role', ['faculty', 'admin'])
               .order('created_at', { ascending: false }),
          adminSupabase
               .from('students')
               .select('class_section')
               .eq('school_id', auth.school.id),
     ]);

     if (staffRes.error) {
          return NextResponse.json({ error: staffRes.error.message }, { status: 500 });
     }

     const classCounts: Record<string, number> = {};
     for (const s of studentsRes.data ?? []) {
          classCounts[s.class_section] = (classCounts[s.class_section] || 0) + 1;
     }

     return NextResponse.json({
          teachers: staffRes.data ?? [],
          class_counts: classCounts,
          classes: Object.keys(classCounts).sort((a, b) =>
               a.localeCompare(b, undefined, { numeric: true })
          ),
     });
}

export async function POST(request: Request) {
     const auth = await requireApiRole(['principal']);
     if (!auth.ok) return auth.response;

     const limited = enforceRateLimit(request, {
          keyPrefix: 'principal-create-teacher',
          identifier: auth.user.id,
          limit: 20,
          windowMs: 60_000,
     });
     if (limited) return limited;

     let body: unknown;
     try {
          body = await request.json();
     } catch {
          return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
     }

     const parsed = createStaffSchema.safeParse(body);
     if (!parsed.success) {
          return NextResponse.json(
               { error: parsed.error.issues[0]?.message || 'Validation failed.' },
               { status: 400 }
          );
     }

     const cleanName = sanitizeCell(parsed.data.full_name);
     const cleanEmail = parsed.data.email.trim().toLowerCase();
     const cleanClass =
          parsed.data.role === 'faculty' && parsed.data.assigned_class?.trim()
               ? sanitizeCell(parsed.data.assigned_class).toUpperCase()
               : null;
     const cleanSubject = parsed.data.subject?.trim()
          ? sanitizeCell(parsed.data.subject)
          : null;
     const cleanPhone = parsed.data.phone?.trim()
          ? parsed.data.phone.replace(/[^\d+]/g, '').slice(0, 16)
          : null;

     const adminSupabase = createAdminClient();

     // 1. Create Supabase Auth login account
     const { data: authCreated, error: authErr } =
          await adminSupabase.auth.admin.createUser({
               email: cleanEmail,
               password: parsed.data.password,
               email_confirm: true,
               user_metadata: {
                    full_name: cleanName,
                    role: parsed.data.role,
               },
          });

     if (authErr || !authCreated.user) {
          const msg = authErr?.message?.toLowerCase().includes('already')
               ? 'An account with this email already exists.'
               : authErr?.message || 'Could not create staff login.';
          return NextResponse.json({ error: msg }, { status: 400 });
     }

     // 2. Insert staff profile bound to Principal's school
     const { data: profile, error: insertErr } = await adminSupabase
          .from('users')
          .insert({
               id: authCreated.user.id,
               school_id: auth.school.id,
               full_name: cleanName,
               email: cleanEmail,
               role: parsed.data.role,
               assigned_class: cleanClass,
               subject: cleanSubject,
               phone: cleanPhone,
          })
          .select('id, full_name, email, role, assigned_class, subject, phone, created_at')
          .single();

     if (insertErr || !profile) {
          // Roll back Auth user so no orphaned login exists
          await adminSupabase.auth.admin.deleteUser(authCreated.user.id);
          return NextResponse.json(
               { error: insertErr?.message || 'Could not save staff profile.' },
               { status: 500 }
          );
     }

     return NextResponse.json({ teacher: profile }, { status: 201 });
}
