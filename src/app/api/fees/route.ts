import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiRole } from '@/lib/auth/api-guard';
import { sanitizeCell } from '@/lib/security/sanitize';

const createFeeSchema = z.object({
     mode: z.enum(['single', 'bulk_class']),
     student_id: z.string().uuid().optional(),
     class_section: z.string().optional(),
     term_name: z.string().min(2).max(100),
     total_due: z.number().positive().max(1000000),
     due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function GET() {
     const auth = await requireApiRole(['admin', 'principal']);
     if (!auth.ok) return auth.response;

     const { data, error } = await auth.supabase
          .from('fee_ledger')
          .select(
               `
      id,
      student_id,
      term_name,
      total_due,
      paid_amount,
      due_date,
      status,
      receipt_no,
      receipt_pdf_url,
      paid_at,
      last_reminder_at,
      created_at,
      students!inner (
        id,
        roll_no,
        name,
        class_section,
        parent_name,
        parent_whatsapp
      )
    `
          )
          .eq('school_id', auth.school.id)
          .order('due_date', { ascending: true })
          .order('created_at', { ascending: false });

     if (error) {
          return NextResponse.json({ error: error.message }, { status: 500 });
     }

     return NextResponse.json({ fees: data ?? [] });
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

     const parsed = createFeeSchema.safeParse(body);
     if (!parsed.success) {
          return NextResponse.json(
               { error: parsed.error.issues[0]?.message || 'Validation failed' },
               { status: 400 }
          );
     }

     const { mode, student_id, class_section, term_name, total_due, due_date } = parsed.data;
     const cleanTerm = sanitizeCell(term_name);
     const today = new Date().toISOString().slice(0, 10);
     const initialStatus = due_date < today ? 'Overdue' : 'Pending';

     let targetStudentIds: string[] = [];

     if (mode === 'single') {
          if (!student_id) {
               return NextResponse.json(
                    { error: 'student_id is required.' },
                    { status: 400 }
               );
          }

          const { data: ownedStudent, error: ownErr } = await auth.supabase
               .from('students')
               .select('id')
               .eq('id', student_id)
               .eq('school_id', auth.school.id)
               .single();

          if (ownErr || !ownedStudent) {
               return NextResponse.json(
                    { error: 'Student not found in your school.' },
                    { status: 404 }
               );
          }

          targetStudentIds = [ownedStudent.id];
     } else {

          let query = auth.supabase
               .from('students')
               .select('id')
               .eq('school_id', auth.school.id);

          if (class_section && class_section !== 'ALL') {
               query = query.eq('class_section', class_section.toUpperCase());
          }

          const { data: students, error: stuErr } = await query;
          if (stuErr || !students || students.length === 0) {
               return NextResponse.json(
                    { error: 'No students found for the selected target.' },
                    { status: 404 }
               );
          }
          targetStudentIds = students.map((s) => s.id);
     }

     // Prevent duplicate entries for the exact same student + term
     const { data: existing } = await auth.supabase
          .from('fee_ledger')
          .select('student_id')
          .eq('school_id', auth.school.id)
          .eq('term_name', cleanTerm)
          .in('student_id', targetStudentIds);

     const existingSet = new Set((existing ?? []).map((e) => e.student_id));
     const toInsert = targetStudentIds
          .filter((id) => !existingSet.has(id))
          .map((id) => ({
               school_id: auth.school.id,
               student_id: id,
               term_name: cleanTerm,
               total_due,
               paid_amount: 0,
               due_date,
               status: initialStatus,
          }));

     if (toInsert.length === 0) {
          return NextResponse.json(
               { error: `All selected students already have a ledger entry for "${cleanTerm}".` },
               { status: 409 }
          );
     }

     const { data: inserted, error: insertErr } = await auth.supabase
          .from('fee_ledger')
          .insert(toInsert)
          .select('id');

     if (insertErr) {
          return NextResponse.json({ error: insertErr.message }, { status: 500 });
     }

     return NextResponse.json({
          created: inserted?.length ?? 0,
          skipped: existingSet.size,
     });
}
