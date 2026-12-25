import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiRole } from '@/lib/auth/api-guard';
import { createAdminClient } from '@/lib/supabase/admin';
import { sanitizeCell } from '@/lib/security/sanitize';

const updateStaffSchema = z.object({
     full_name: z.string().min(2).max(120).optional(),
     role: z.enum(['faculty', 'admin']).optional(),
     assigned_class: z.string().max(20).nullable().optional(),
     subject: z.string().max(80).nullable().optional(),
     phone: z.string().max(20).nullable().optional(),
     new_password: z.string().min(8).max(72).optional(),
});

export async function PATCH(
     request: Request,
     context: { params: Promise<{ id: string }> }
) {
     const auth = await requireApiRole(['principal']);
     if (!auth.ok) return auth.response;

     const { id } = await context.params;
     if (id === auth.user.id) {
          return NextResponse.json(
               { error: 'Principal account cannot be modified here.' },
               { status: 400 }
          );
     }

     let body: unknown;
     try {
          body = await request.json();
     } catch {
          return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
     }

     const parsed = updateStaffSchema.safeParse(body);
     if (!parsed.success) {
          return NextResponse.json(
               { error: parsed.error.issues[0]?.message || 'Validation failed.' },
               { status: 400 }
          );
     }

     const adminSupabase = createAdminClient();

     const { data: existing, error: fetchErr } = await adminSupabase
          .from('users')
          .select('id, role')
          .eq('id', id)
          .eq('school_id', auth.school.id)
          .single();

     if (fetchErr || !existing) {
          return NextResponse.json({ error: 'Staff member not found.' }, { status: 404 });
     }

     if (existing.role === 'principal') {
          return NextResponse.json(
               { error: 'Cannot modify another Principal account.' },
               { status: 403 }
          );
     }

     const updates: Record<string, unknown> = {};
     const nextRole = parsed.data.role ?? existing.role;

     if (parsed.data.full_name !== undefined) {
          updates.full_name = sanitizeCell(parsed.data.full_name);
     }
     if (parsed.data.role !== undefined) {
          updates.role = parsed.data.role;
          if (parsed.data.role === 'admin') {
               updates.assigned_class = null;
          }
     }
     if (parsed.data.assigned_class !== undefined) {
          updates.assigned_class =
               nextRole === 'faculty' && parsed.data.assigned_class?.trim()
                    ? sanitizeCell(parsed.data.assigned_class).toUpperCase()
                    : null;
     }
     if (parsed.data.subject !== undefined) {
          updates.subject = parsed.data.subject?.trim()
               ? sanitizeCell(parsed.data.subject)
               : null;
     }
     if (parsed.data.phone !== undefined) {
          updates.phone = parsed.data.phone?.trim()
               ? parsed.data.phone.replace(/[^\d+]/g, '').slice(0, 16)
               : null;
     }

     if (parsed.data.new_password) {
          const { error: pwErr } = await adminSupabase.auth.admin.updateUserById(id, {
               password: parsed.data.new_password,
          });
          if (pwErr) {
               return NextResponse.json(
                    { error: `Password reset failed: ${pwErr.message}` },
                    { status: 500 }
               );
          }
     }

     if (Object.keys(updates).length > 0) {
          const { error: updateErr } = await adminSupabase
               .from('users')
               .update(updates)
               .eq('id', id)
               .eq('school_id', auth.school.id);

          if (updateErr) {
               return NextResponse.json({ error: updateErr.message }, { status: 500 });
          }
     }

     return NextResponse.json({ updated: true });
}

export async function DELETE(
     _request: Request,
     context: { params: Promise<{ id: string }> }
) {
     const auth = await requireApiRole(['principal']);
     if (!auth.ok) return auth.response;

     const { id } = await context.params;
     if (id === auth.user.id) {
          return NextResponse.json(
               { error: 'You cannot delete your own Principal account.' },
               { status: 400 }
          );
     }

     const adminSupabase = createAdminClient();

     const { data: existing, error: fetchErr } = await adminSupabase
          .from('users')
          .select('id, role')
          .eq('id', id)
          .eq('school_id', auth.school.id)
          .single();

     if (fetchErr || !existing) {
          return NextResponse.json({ error: 'Staff member not found.' }, { status: 404 });
     }

     if (existing.role === 'principal') {
          return NextResponse.json(
               { error: 'Cannot delete a Principal account.' },
               { status: 403 }
          );
     }

     const { error: delProfileErr } = await adminSupabase
          .from('users')
          .delete()
          .eq('id', id)
          .eq('school_id', auth.school.id);

     if (delProfileErr) {
          return NextResponse.json({ error: delProfileErr.message }, { status: 500 });
     }

     const { error: delAuthErr } = await adminSupabase.auth.admin.deleteUser(id);
     if (delAuthErr) {
          return NextResponse.json({ error: delAuthErr.message }, { status: 500 });
     }

     return NextResponse.json({ deleted: true });
}
