import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiRole } from '@/lib/auth/api-guard';
import { createAdminClient } from '@/lib/supabase/admin';
import { sanitizeCell } from '@/lib/security/sanitize';
import { enforceRateLimit } from '@/lib/security/rate-limit';

const createClassSchema = z.object({
     grade: z.string().min(1, 'Grade is required (e.g. 7, 10, Nursery).').max(20),
     sections: z
          .array(z.string().min(1).max(10))
          .min(1, 'Select or enter at least one section.')
          .max(12),
     academic_year_id: z.string().uuid().optional().nullable(),
     room_no: z.string().max(30).optional().nullable(),
     capacity: z.number().int().min(1).max(200).optional().default(40),
     class_teacher_id: z.string().uuid().optional().nullable(),
});

function formatClassSection(grade: string, section: string): string {
     const cleanGrade = sanitizeCell(grade).trim();
     const cleanSection = sanitizeCell(section).trim().toUpperCase();
     // Numeric grades join cleanly: "7" + "A" -> "7A"; word grades keep a hyphen: "NURSERY-A"
     if (/^\d+$/.test(cleanGrade)) {
          return `${cleanGrade}${cleanSection}`;
     }
     return `${cleanGrade.toUpperCase()}-${cleanSection}`;
}

export async function GET() {
     const auth = await requireApiRole(['principal', 'admin', 'faculty']);
     if (!auth.ok) return auth.response;

     const adminSupabase = createAdminClient();

     const [classesRes, studentsRes, facultyRes] = await Promise.all([
          adminSupabase
               .from('school_classes')
               .select(
                    'id, academic_year_id, grade, section, class_section, room_no, capacity, class_teacher_id, created_at'
               )
               .eq('school_id', auth.school.id),
          adminSupabase
               .from('students')
               .select('class_section')
               .eq('school_id', auth.school.id),
          adminSupabase
               .from('users')
               .select('id, full_name, email, assigned_class, subject')
               .eq('school_id', auth.school.id)
               .eq('role', 'faculty')
               .order('full_name', { ascending: true }),
     ]);

     if (classesRes.error) {
          return NextResponse.json({ error: classesRes.error.message }, { status: 500 });
     }

     const studentCounts: Record<string, number> = {};
     for (const s of studentsRes.data ?? []) {
          studentCounts[s.class_section] = (studentCounts[s.class_section] || 0) + 1;
     }

     const sortedClasses = (classesRes.data ?? []).sort((a, b) =>
          a.class_section.localeCompare(b.class_section, undefined, { numeric: true })
     );

     return NextResponse.json({
          classes: sortedClasses,
          student_counts: studentCounts,
          faculty: facultyRes.data ?? [],
     });
}

export async function POST(request: Request) {
     const auth = await requireApiRole(['principal']);
     if (!auth.ok) return auth.response;

     const limited = enforceRateLimit(request, {
          keyPrefix: 'principal-class-create',
          identifier: auth.user.id,
          limit: 30,
          windowMs: 60_000,
     });
     if (limited) return limited;

     let body: unknown;
     try {
          body = await request.json();
     } catch {
          return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
     }

     const parsed = createClassSchema.safeParse(body);
     if (!parsed.success) {
          return NextResponse.json(
               { error: parsed.error.issues[0]?.message || 'Validation failed.' },
               { status: 400 }
          );
     }

     const adminSupabase = createAdminClient();

     // Resolve active academic year if not explicitly passed
     let academicYearId = parsed.data.academic_year_id ?? null;
     if (!academicYearId) {
          const { data: activeAy } = await adminSupabase
               .from('academic_years')
               .select('id')
               .eq('school_id', auth.school.id)
               .eq('is_active', true)
               .single();
          academicYearId = activeAy?.id ?? null;
     }

     const cleanGrade = sanitizeCell(parsed.data.grade).trim();
     const uniqueSections = Array.from(
          new Set(
               parsed.data.sections
                    .map((s) => sanitizeCell(s).trim().toUpperCase())
                    .filter(Boolean)
          )
     );

     if (uniqueSections.length === 0) {
          return NextResponse.json(
               { error: 'Enter at least one valid section (e.g. A, B).' },
               { status: 400 }
          );
     }

     // Check existing class_sections so we skip duplicates cleanly
     const candidateLabels = uniqueSections.map((sec) =>
          formatClassSection(cleanGrade, sec)
     );

     const { data: existingRows } = await adminSupabase
          .from('school_classes')
          .select('class_section')
          .eq('school_id', auth.school.id)
          .in('class_section', candidateLabels);

     const existingSet = new Set((existingRows ?? []).map((r) => r.class_section));

     const toInsert = uniqueSections
          .map((sec) => {
               const label = formatClassSection(cleanGrade, sec);
               if (existingSet.has(label)) return null;
               return {
                    school_id: auth.school.id,
                    academic_year_id: academicYearId,
                    grade: cleanGrade,
                    section: sec,
                    class_section: label,
                    room_no: parsed.data.room_no?.trim()
                         ? sanitizeCell(parsed.data.room_no)
                         : null,
                    capacity: parsed.data.capacity,
                    class_teacher_id:
                         uniqueSections.length === 1 ? parsed.data.class_teacher_id ?? null : null,
               };
          })
          .filter((row): row is NonNullable<typeof row> => row !== null);

     if (toInsert.length === 0) {
          return NextResponse.json(
               { error: 'All selected class sections already exist.' },
               { status: 409 }
          );
     }

     const { data: created, error: insertErr } = await adminSupabase
          .from('school_classes')
          .insert(toInsert)
          .select('*');

     if (insertErr) {
          return NextResponse.json({ error: insertErr.message }, { status: 500 });
     }

     // Sync teacher's assigned_class when creating a single section with a teacher
     if (
          uniqueSections.length === 1 &&
          parsed.data.class_teacher_id &&
          created?.[0]?.class_section
     ) {
          await adminSupabase
               .from('users')
               .update({ assigned_class: created[0].class_section })
               .eq('id', parsed.data.class_teacher_id)
               .eq('school_id', auth.school.id)
               .eq('role', 'faculty');
     }

     return NextResponse.json(
          {
               created: created?.length ?? 0,
               skipped: existingSet.size,
               classes: created ?? [],
          },
          { status: 201 }
     );
}
