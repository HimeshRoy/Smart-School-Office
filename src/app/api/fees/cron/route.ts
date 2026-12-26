import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireApiRole } from '@/lib/auth/api-guard';
import { sendWhatsAppTemplate } from '@/lib/whatsapp/client';
import { verifySharedSecret } from '@/lib/security/webhooks';
import { enforceRateLimit } from '@/lib/security/rate-limit';

const manualTriggerSchema = z.object({
     include_all_unpaid: z.boolean().optional().default(false),
});

function addDays(base: Date, days: number): string {
     const d = new Date(base);
     d.setUTCDate(d.getUTCDate() + days);
     return d.toISOString().slice(0, 10);
}

async function runFeeReminders(options: {
     schoolIdFilter?: string;
     includeAllUnpaid?: boolean;
}) {
     const adminSupabase = createAdminClient();
     const today = new Date();
     const todayStr = today.toISOString().slice(0, 10);

     // Schedule: 3 days before due (-3d), on due date (0d), and 7 days overdue (+7d)
     const targetDueDates = new Set([
          addDays(today, 3),  // due in 3 days
          todayStr,           // due today
          addDays(today, -7), // 7 days overdue
     ]);

     let query = adminSupabase
          .from('fee_ledger')
          .select(
               `
      id,
      school_id,
      term_name,
      total_due,
      paid_amount,
      due_date,
      status,
      schools!inner (id, name, wa_phone_id),
      students!inner (name, class_section, parent_name, parent_whatsapp)
    `
          )
          .neq('status', 'Paid');

     if (options.schoolIdFilter) {
          query = query.eq('school_id', options.schoolIdFilter);
     }

     const { data: unpaidFees, error } = await query;
     if (error) {
          return NextResponse.json({ error: error.message }, { status: 500 });
     }

     const rows = unpaidFees ?? [];
     const overdueIds = rows
          .filter((f) => {
               const pending = Number(f.total_due || 0) - Number(f.paid_amount || 0);
               return pending > 0 && f.due_date < todayStr && f.status !== 'Overdue';
          })
          .map((f) => f.id);

     if (overdueIds.length > 0) {
          let overdueUpdate = adminSupabase
               .from('fee_ledger')
               .update({ status: 'Overdue' })
               .in('id', overdueIds);

          if (options.schoolIdFilter) {
               overdueUpdate = overdueUpdate.eq('school_id', options.schoolIdFilter);
          }

          await overdueUpdate;
     }

     const dueForReminder = (
          options.includeAllUnpaid
               ? rows
               : rows.filter((f) => targetDueDates.has(f.due_date))
     ).filter((f) => Number(f.total_due || 0) - Number(f.paid_amount || 0) > 0);

     const results: {
          fee_id: string;
          student_name: string;
          due_date: string;
          stage: string;
          mode: 'live' | 'sandbox';
          delivered: boolean;
     }[] = [];

     const BATCH_SIZE = 15;
     const nowIso = new Date().toISOString();

     for (let i = 0; i < dueForReminder.length; i += BATCH_SIZE) {
          const batch = dueForReminder.slice(i, i + BATCH_SIZE);

          const batchResults = await Promise.all(
               batch.map(async (fee) => {
                    const student = Array.isArray(fee.students)
                         ? fee.students[0]
                         : fee.students;
                    const school = Array.isArray(fee.schools)
                         ? fee.schools[0]
                         : fee.schools;
                    const pendingAmt = Math.max(
                         0,
                         Number((Number(fee.total_due) - Number(fee.paid_amount)).toFixed(2))
                    );

                    const stage =
                         fee.due_date > todayStr
                              ? 'Upcoming (Due in 3 days)'
                              : fee.due_date === todayStr
                                   ? 'Due Today'
                                   : 'Overdue Reminder';

                    const wa = await sendWhatsAppTemplate({
                         to: student.parent_whatsapp,
                         templateName: 'fee_due_reminder',
                         bodyParams: [
                              student.parent_name,
                              student.name,
                              fee.term_name,
                              `Rs. ${pendingAmt.toLocaleString('en-IN')}`,
                              fee.due_date,
                              school.name,
                         ],
                         phoneNumberId: school.wa_phone_id,
                    });

                    if (wa.delivered) {
                         await adminSupabase
                              .from('fee_ledger')
                              .update({ last_reminder_at: nowIso })
                              .eq('id', fee.id)
                              .eq('school_id', fee.school_id);
                    }

                    return {
                         fee_id: fee.id,
                         student_name: student.name,
                         due_date: fee.due_date,
                         stage,
                         mode: wa.mode,
                         delivered: wa.delivered,
                    };
               })
          );

          results.push(...batchResults);
     }

     return NextResponse.json({
          checked_unpaid: rows.length,
          marked_overdue: overdueIds.length,
          reminders_sent: results.filter((r) => r.delivered).length,
          results,
     });
}

// External Cron Trigger (Vercel Cron / n8n at 10:00 AM daily)
export async function GET(request: Request) {
     const limited = enforceRateLimit(request, {
          keyPrefix: 'fees-cron-get',
          limit: 10,
          windowMs: 60_000,
     });
     if (limited) return limited;

     const authHeader = request.headers.get('authorization');
     if (!verifySharedSecret(authHeader, process.env.CRON_SECRET)) {
          return NextResponse.json(
               { error: 'Unauthorized cron call' },
               { status: 401 }
          );
     }

     return await runFeeReminders({});
}

// Manual Trigger from Front-Office Admin Dashboard
export async function POST(request: Request) {
     const auth = await requireApiRole(['admin']);
     if (!auth.ok) return auth.response;

     const limited = enforceRateLimit(request, {
          keyPrefix: 'fees-cron-manual',
          identifier: auth.user.id,
          limit: 5,
          windowMs: 60_000,
     });
     if (limited) return limited;

     let includeAllUnpaid = false;
     try {
          const body = await request.json();
          const parsed = manualTriggerSchema.safeParse(body);
          if (parsed.success) {
               includeAllUnpaid = parsed.data.include_all_unpaid;
          }
     } catch {
          // Empty body defaults to strict -3d / 0d / +7d schedule
     }

     return await runFeeReminders({
          schoolIdFilter: auth.school.id,
          includeAllUnpaid,
     });
}
