import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiRole } from '@/lib/auth/api-guard';
import { createAdminClient } from '@/lib/supabase/admin';
import { sanitizeCell } from '@/lib/security/sanitize';

const updateStudentSchema = z.object({
     admission_no: z.string().max(40).optional().nullable(),
     roll_no: z.string().min(1).max(20).optional(),
     name: z.string().min(2).max(120).optional(),
     class_section: z.string().min(1).max(20).optional(),
     date_of_birth: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date of birth.')
          .optional()
          .nullable()
          .or(z.literal('')),
     gender: z
          .enum(['Male', 'Female', 'Other'])
          .optional()
          .nullable()
          .or(z.literal('')),
     blood_group: z.string().max(10).optional().nullable(),
     admission_date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid admission date.')
          .optional()
          .nullable()
          .or(z.literal('')),
     parent_name: z.string().min(2).max(120).optional(),
     parent_whatsapp: z.string().min(10).max(20).optional(),
     address: z.string().max(300).optional().nullable(),
     uses_bus: z.boolean().optional(),
});

function normalizeWhatsApp(raw: string): string {
     const digits = raw.replace(/\D/g, '');
     if (digits.length === 10) return `91${digits}`;
     return digits;
}

export async function PATCH(
     request: Request,
     context: { params: Promise<{ id: string }> }
) {
     const auth = await requireApiRole(['admin', 'principal']);
     if (!auth.ok) return auth.response;

     const { id } = await context.params;

     let body: unknown;
     try {
          body = await request.json();
     } catch {
          return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
     }

     const parsed = updateStudentSchema.safeParse(body);
     if (!parsed.success) {
          return NextResponse.json(
               { error: parsed.error.issues[0]?.message || 'Validation failed.' },
               { status: 400 }
          );
     }

     const d = parsed.data;
     const updates: Record<string, unknown> = {};

     if (d.admission_no !== undefined) {
          updates.admission_no = d.admission_no?.trim()
               ? sanitizeCell(d.admission_no).toUpperCase()
               : null;
     }
     if (d.roll_no !== undefined) updates.roll_no = sanitizeCell(d.roll_no);
     if (d.name !== undefined) updates.name = sanitizeCell(d.name);
     if (d.class_section !== undefined) {
          updates.class_section = sanitizeCell(d.class_section).toUpperCase();
     }
     if (d.date_of_birth !== undefined) updates.date_of_birth = d.date_of_birth || null;
     if (d.gender !== undefined) updates.gender = d.gender || null;
     if (d.blood_group !== undefined) {
          updates.blood_group = d.blood_group?.trim()
               ? sanitizeCell(d.blood_group).toUpperCase()
               : null;
     }
     if (d.admission_date !== undefined) {
          updates.admission_date = d.admission_date || null;
     }
     if (d.parent_name !== undefined) updates.parent_name = sanitizeCell(d.parent_name);
     if (d.parent_whatsapp !== undefined) {
          updates.parent_whatsapp = normalizeWhatsApp(d.parent_whatsapp);
     }
     if (d.address !== undefined) {
          updates.address = d.address?.trim() ? sanitizeCell(d.address) : null;
     }
     if (d.uses_bus !== undefined) updates.uses_bus = d.uses_bus;

     const adminSupabase = createAdminClient();
     const { data: updated, error } = await adminSupabase
          .from('students')
          .update(updates)
          .eq('id', id)
          .eq('school_id', auth.school.id)
          .select('*')
          .single();

     if (error) {
          const msg = error.message.toLowerCase().includes('admission_no')
               ? 'This Admission Number is already assigned to another student.'
               : error.message;
          return NextResponse.json({ error: msg }, { status: 400 });
     }

     if (!updated) {
          return NextResponse.json({ error: 'Student not found.' }, { status: 404 });
     }

     return NextResponse.json({ student: updated });
}

export async function DELETE(
     _request: Request,
     context: { params: Promise<{ id: string }> }
) {
     const auth = await requireApiRole(['admin', 'principal']);
     if (!auth.ok) return auth.response;

     const { id } = await context.params;
     const adminSupabase = createAdminClient();

     const { error } = await adminSupabase
          .from('students')
          .delete()
          .eq('id', id)
          .eq('school_id', auth.school.id);

     if (error) {
          return NextResponse.json({ error: error.message }, { status: 500 });
     }

     return NextResponse.json({ deleted: true });
}
