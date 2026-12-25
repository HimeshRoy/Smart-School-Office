import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiRole } from '@/lib/auth/api-guard';
import { createAdminClient } from '@/lib/supabase/admin';
import { sanitizeCell } from '@/lib/security/sanitize';
import { enforceRateLimit } from '@/lib/security/rate-limit';

const createYearSchema = z
     .object({
          name: z.string().min(4, 'Enter a session name (e.g. 2026-27).').max(40),
          start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid start date.'),
          end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid end date.'),
          is_active: z.boolean().optional().default(false),
     })
     .refine((d) => d.end_date > d.start_date, {
          message: 'End date must be after start date.',
          path: ['end_date'],
     });

export async function GET() {
     const auth = await requireApiRole(['principal', 'admin', 'faculty']);
     if (!auth.ok) return auth.response;

     const adminSupabase = createAdminClient();
     const { data, error } = await adminSupabase
          .from('academic_years')
          .select('id, name, start_date, end_date, is_active, created_at')
          .eq('school_id', auth.school.id)
          .order('start_date', { ascending: false });

     if (error) {
          return NextResponse.json({ error: error.message }, { status: 500 });
     }

     return NextResponse.json({ academic_years: data ?? [] });
}

export async function POST(request: Request) {
     const auth = await requireApiRole(['principal']);
     if (!auth.ok) return auth.response;

     const limited = enforceRateLimit(request, {
          keyPrefix: 'principal-ay-create',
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

     const parsed = createYearSchema.safeParse(body);
     if (!parsed.success) {
          return NextResponse.json(
               { error: parsed.error.issues[0]?.message || 'Validation failed.' },
               { status: 400 }
          );
     }

     const adminSupabase = createAdminClient();
     const cleanName = sanitizeCell(parsed.data.name);

     // Auto-activate if this is the school's very first academic year
     const { count: existingCount } = await adminSupabase
          .from('academic_years')
          .select('id', { count: 'exact', head: true })
          .eq('school_id', auth.school.id);

     const shouldActivate = parsed.data.is_active || (existingCount ?? 0) === 0;

     if (shouldActivate) {
          await adminSupabase
               .from('academic_years')
               .update({ is_active: false })
               .eq('school_id', auth.school.id)
               .eq('is_active', true);
     }

     const { data: created, error } = await adminSupabase
          .from('academic_years')
          .insert({
               school_id: auth.school.id,
               name: cleanName,
               start_date: parsed.data.start_date,
               end_date: parsed.data.end_date,
               is_active: shouldActivate,
          })
          .select('id, name, start_date, end_date, is_active, created_at')
          .single();

     if (error) {
          const msg = error.message.toLowerCase().includes('unique')
               ? `Academic year "${cleanName}" already exists.`
               : error.message;
          return NextResponse.json({ error: msg }, { status: 400 });
     }

     return NextResponse.json({ academic_year: created }, { status: 201 });
}
