import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiRole } from '@/lib/auth/api-guard';
import { createAdminClient } from '@/lib/supabase/admin';
import { sanitizeCell } from '@/lib/security/sanitize';
import { enforceRateLimit } from '@/lib/security/rate-limit';

const studentInputSchema = z.object({
  admission_no: z.string().max(40).optional().nullable(),
  roll_no: z.string().min(1, 'Roll number is required.').max(20),
  name: z.string().min(2, 'Student name is required.').max(120),
  class_section: z.string().min(1, 'Class & section is required.').max(20),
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
  parent_name: z.string().min(2, 'Parent name is required.').max(120),
  parent_whatsapp: z.string().min(10, 'Enter a valid WhatsApp number.').max(20),
  address: z.string().max(300).optional().nullable(),
  uses_bus: z.boolean().optional().default(false),
});

const bulkStudentsSchema = z.object({
  students: z.array(studentInputSchema).min(1).max(500),
});

function normalizeWhatsApp(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export async function GET() {
  const auth = await requireApiRole(['admin', 'principal', 'faculty']);
  if (!auth.ok) return auth.response;

  const adminSupabase = createAdminClient();
  let query = adminSupabase
    .from('students')
    .select('*')
    .eq('school_id', auth.school.id);

  if (auth.user.role === 'faculty') {
    if (!auth.user.assigned_class) {
      return NextResponse.json({ students: [] });
    }
    query = query.eq('class_section', auth.user.assigned_class);
  }


  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const sorted = (data ?? []).sort((a, b) => {
    const clsCmp = a.class_section.localeCompare(b.class_section, undefined, {
      numeric: true,
    });
    if (clsCmp !== 0) return clsCmp;
    return a.roll_no.localeCompare(b.roll_no, undefined, { numeric: true });
  });

  return NextResponse.json({ students: sorted });
}

export async function POST(request: Request) {
  const auth = await requireApiRole(['admin', 'principal']);
  if (!auth.ok) return auth.response;

  const limited = enforceRateLimit(request, {
    keyPrefix: 'students-create',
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

  const isBulk =
    typeof body === 'object' &&
    body !== null &&
    'students' in body &&
    Array.isArray((body as { students: unknown }).students);

  const parsedItems = isBulk
    ? bulkStudentsSchema.safeParse(body)
    : studentInputSchema.safeParse(body);

  if (!parsedItems.success) {
    return NextResponse.json(
      { error: parsedItems.error.issues[0]?.message || 'Validation failed.' },
      { status: 400 }
    );
  }

  const rawList = isBulk
    ? (parsedItems.data as z.infer<typeof bulkStudentsSchema>).students
    : [parsedItems.data as z.infer<typeof studentInputSchema>];

  const adminSupabase = createAdminClient();

  // Compute next sequential admission number base for auto-generation
  const { data: existingRows } = await adminSupabase
    .from('students')
    .select('admission_no')
    .eq('school_id', auth.school.id);

  let maxSeq = existingRows?.length ?? 0;
  for (const row of existingRows ?? []) {
    const match = row.admission_no?.match(/(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }

  const yearTag = new Date().getFullYear();
  const todayIso = new Date().toISOString().slice(0, 10);

  const records = rawList.map((item) => {
    const cleanAdm = item.admission_no?.trim()
      ? sanitizeCell(item.admission_no).toUpperCase()
      : (() => {
        maxSeq += 1;
        return `ADM-${yearTag}-${String(maxSeq).padStart(4, '0')}`;
      })();

    return {
      school_id: auth.school.id,
      admission_no: cleanAdm,
      roll_no: sanitizeCell(item.roll_no),
      name: sanitizeCell(item.name),
      class_section: sanitizeCell(item.class_section).toUpperCase(),
      date_of_birth: item.date_of_birth || null,
      gender: item.gender || null,
      blood_group: item.blood_group?.trim()
        ? sanitizeCell(item.blood_group).toUpperCase()
        : null,
      admission_date: item.admission_date || todayIso,
      parent_name: sanitizeCell(item.parent_name),
      parent_whatsapp: normalizeWhatsApp(item.parent_whatsapp),
      address: item.address?.trim() ? sanitizeCell(item.address) : null,
      uses_bus: Boolean(item.uses_bus),
    };
  });

  const { data: inserted, error } = await adminSupabase
    .from('students')
    .insert(records)
    .select('*');

  if (error) {
    const msg = error.message.toLowerCase().includes('admission_no')
      ? 'A student with this Admission Number already exists.'
      : error.message.toLowerCase().includes('unique')
        ? 'Duplicate Roll Number or Admission Number found in this class.'
        : error.message;
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  return NextResponse.json(
    {
      inserted: inserted?.length ?? 0,
      students: inserted ?? [],
    },
    { status: 201 }
  );
}
