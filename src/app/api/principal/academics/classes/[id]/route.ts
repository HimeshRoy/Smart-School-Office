import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiRole } from '@/lib/auth/api-guard';
import { createAdminClient } from '@/lib/supabase/admin';
import { sanitizeCell } from '@/lib/security/sanitize';

const updateClassSchema = z.object({
     room_no: z.string().max(30).nullable().optional(),
     capacity: z.number().int().min(1).max(200).optional(),
     class_teacher_id: z.string().uuid().nullable().optional(),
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

     const parsed = updateClassSchema.safeParse(body);
     if (!parsed.success) {
          return NextResponse.json(
               { error: parsed.error.issues[0]?.message || 'Validation failed.' },
               { status: 400 }
          );
     }

     const adminSupabase = createAdminClient();
     const { data: existing, error: fetchErr } = await adminSupabase
          .from('school_classes')
          .select('id, class_section, class_teacher_id')
          .eq('id', id)
          .eq('school_id', auth.school.id)
          .single();

     if (fetchErr || !existing) {
          return NextResponse.json({ error: 'Class section not found.' }, { status: 404 });
     }

     const updates: Record<string, unknown> = {};
     if (parsed.data.room_no !== undefined) {
          updates.room_no = parsed.data.room_no?.trim()
               ? sanitizeCell(parsed.data.room_no)
               : null;
     }
     if (parsed.data.capacity !== undefined) {
          updates.capacity = parsed.data.capacity;
     }
     if (parsed.data.class_teacher_id !== undefined) {
          updates.class_teacher_id = parsed.data.class_teacher_id;
     }

     const { data: updated, error: updateErr } = await adminSupabase
          .from('school_classes')
          .update(updates)
          .eq('id', id)
          .eq('school_id', auth.school.id)
          .select('*')
          .single();

     if (updateErr) {
          return NextResponse.json({ error: updateErr.message }, { status: 500 });
     }

     // Keep users.assigned_class synced with the class teacher change
     if (parsed.data.class_teacher_id !== undefined) {
          if (
               existing.class_teacher_id &&
               existing.class_teacher_id !== parsed.data.class_teacher_id
          ) {
               await adminSupabase
                    .from('users')
                    .update({ assigned_class: null })
                    .eq('id', existing.class_teacher_id)
                    .eq('school_id', auth.school.id)
                    .eq('assigned_class', existing.class_section);
          }

          if (parsed.data.class_teacher_id) {
               await adminSupabase
                    .from('users')
                    .update({ assigned_class: existing.class_section })
                    .eq('id', parsed.data.class_teacher_id)
                    .eq('school_id', auth.school.id)
                    .eq('role', 'faculty');
          }
     }

     return NextResponse.json({ school_class: updated });
}

export async function DELETE(
     _request: Request,
     context: { params: Promise<{ id: string }> }
) {
     const auth = await requireApiRole(['principal']);
     if (!auth.ok) return auth.response;

     const { id } = await context.params;
     const adminSupabase = createAdminClient();

     const { data: existing, error: fetchErr } = await adminSupabase
          .from('school_classes')
          .select('id, class_section, class_teacher_id')
          .eq('id', id)
          .eq('school_id', auth.school.id)
          .single();

     if (fetchErr || !existing) {
          return NextResponse.json({ error: 'Class section not found.' }, { status: 404 });
     }

     // Prevent deleting a class that still has enrolled students
     const { count: stuCount } = await adminSupabase
          .from('students')
          .select('id', { count: 'exact', head: true })
          .eq('school_id', auth.school.id)
          .eq('class_section', existing.class_section);

     if ((stuCount ?? 0) > 0) {
          return NextResponse.json(
               {
                    error: `Cannot delete Class ${existing.class_section} while ${stuCount} student(s) are enrolled in it.`,
               },
               { status: 400 }
          );
     }

     const { error: delErr } = await adminSupabase
          .from('school_classes')
          .delete()
          .eq('id', id)
          .eq('school_id', auth.school.id);

     if (delErr) {
          return NextResponse.json({ error: delErr.message }, { status: 500 });
     }

     if (existing.class_teacher_id) {
          await adminSupabase
               .from('users')
               .update({ assigned_class: null })
               .eq('id', existing.class_teacher_id)
               .eq('school_id', auth.school.id)
               .eq('assigned_class', existing.class_section);
     }

     return NextResponse.json({ deleted: true });
}
