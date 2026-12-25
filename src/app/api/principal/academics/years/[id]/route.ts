import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiRole } from '@/lib/auth/api-guard';
import { createAdminClient } from '@/lib/supabase/admin';
import { sanitizeCell } from '@/lib/security/sanitize';

const updateYearSchema = z.object({
  name: z.string().min(4).max(40).optional(),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  set_active: z.boolean().optional(),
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

  const parsed = updateYearSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Validation failed.' },
      { status: 400 }
    );
  }

  const adminSupabase = createAdminClient();
  const { data: existing, error: fetchErr } = await adminSupabase
    .from('academic_years')
    .select('*')
    .eq('id', id)
    .eq('school_id', auth.school.id)
    .single();

  if (fetchErr || !existing) {
    return NextResponse.json({ error: 'Academic year not found.' }, { status: 404 });
  }

  const nextStart = parsed.data.start_date ?? existing.start_date;
  const nextEnd = parsed.data.end_date ?? existing.end_date;
  if (nextEnd <= nextStart) {
    return NextResponse.json(
      { error: 'End date must be after start date.' },
      { status: 400 }
    );
  }

  if (parsed.data.set_active) {
    await adminSupabase
      .from('academic_years')
      .update({ is_active: false })
      .eq('school_id', auth.school.id)
      .eq('is_active', true);
  }

  const updates: Record<string, unknown> = {};
  if (parsed.data.name !== undefined) updates.name = sanitizeCell(parsed.data.name);
  if (parsed.data.start_date !== undefined) updates.start_date = parsed.data.start_date;
  if (parsed.data.end_date !== undefined) updates.end_date = parsed.data.end_date;
  if (parsed.data.set_active) updates.is_active = true;

  const { data: updated, error: updateErr } = await adminSupabase
    .from('academic_years')
    .update(updates)
    .eq('id', id)
    .eq('school_id', auth.school.id)
    .select('id, name, start_date, end_date, is_active, created_at')
    .single();

  if (updateErr) {
    return NextResponse.json({ error: updateErr.message }, { status: 500 });
  }

  return NextResponse.json({ academic_year: updated });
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
    .from('academic_years')
    .select('id, is_active')
    .eq('id', id)
    .eq('school_id', auth.school.id)
    .single();

  if (fetchErr || !existing) {
    return NextResponse.json({ error: 'Academic year not found.' }, { status: 404 });
  }

  if (existing.is_active) {
    return NextResponse.json(
      { error: 'Activate another academic year before deleting the current active session.' },
      { status: 400 }
    );
  }

  const { error: delErr } = await adminSupabase
    .from('academic_years')
    .delete()
    .eq('id', id)
    .eq('school_id', auth.school.id);

  if (delErr) {
    return NextResponse.json({ error: delErr.message }, { status: 500 });
  }

  return NextResponse.json({ deleted: true });
}
