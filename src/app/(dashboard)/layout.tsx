import { requireAuth } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { DashboardShell, type ShellAlerts } from '@/components/DashboardShell';
import type { Metadata } from 'next';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, school } = await requireAuth();
  const supabase = await createClient();

  let alerts: ShellAlerts = {
    pendingDrafts: 0,
    overdueFees: 0,
    newLeads: 0,
  };

  if (user.role === 'admin' || user.role === 'principal') {
    const [draftsRes, overdueRes, leadsRes] = await Promise.all([
      supabase
        .from('circulars')
        .select('id', { count: 'exact', head: true })
        .eq('school_id', school.id)
        .eq('status', 'draft'),
      supabase
        .from('fee_ledger')
        .select('id', { count: 'exact', head: true })
        .eq('school_id', school.id)
        .eq('status', 'Overdue'),
      supabase
        .from('admission_leads')
        .select('id', { count: 'exact', head: true })
        .eq('school_id', school.id)
        .eq('status', 'New'),
    ]);

    alerts = {
      pendingDrafts: draftsRes.count ?? 0,
      overdueFees: overdueRes.count ?? 0,
      newLeads: leadsRes.count ?? 0,
    };
  }

  return (
    <DashboardShell user={user} school={school} alerts={alerts}>
      {children}
    </DashboardShell>
  );
}

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};
