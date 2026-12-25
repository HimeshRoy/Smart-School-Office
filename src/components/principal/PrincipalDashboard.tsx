'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CalendarCheck,
  CheckCheck,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  Headphones,
  IndianRupee,
  Megaphone,
  PhoneCall,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

export interface PrincipalAnalyticsProps {
  principalName: string;
  schoolName: string;
  kpis: {
    totalStudents: number;
    todayAttendancePct: number | null;
    todayPresent: number;
    todayAbsent: number;
    totalBilled: number;
    totalCollected: number;
    totalPending: number;
    collectionRatePct: number;
    totalLeads: number;
    visitsBooked: number;
    enrolledLeads: number;
    circularsSent: number;
  };
  attendanceTrend: {
    date: string;
    pct: number;
    present: number;
    absent: number;
  }[];
  leadFunnel: { stage: string; count: number }[];
  recentLeads: {
    id: string;
    parent_name: string | null;
    parent_phone: string;
    grade_interested: string;
    visit_date: string | null;
    status: string;
    transcript: string | null;
    created_at: string;
  }[];
  recentCirculars: {
    id: string;
    title: string;
    target_group: string;
    status: string;
    sent_count: number;
    read_count: number;
    sent_at: string | null;
  }[];
}

function formatInr(amount: number) {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function getInitials(name: string | null) {
  if (!name) return 'PC';
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
}

function formatTargetLabel(target: string) {
  if (target === 'ALL') return 'All Parents';
  if (target === 'BUS') return 'Bus Only';
  return `Class ${target}`;
}

function leadStatusClasses(status: string) {
  switch (status) {
    case 'Enrolled':
      return 'bg-[#E7F3F2] text-[#016563]';
    case 'Visit Booked':
      return 'bg-sky-50 text-sky-700';
    case 'Visited':
      return 'bg-[#FEF5E2] text-[#9A6700]';
    case 'Lost':
      return 'bg-rose-50 text-rose-700';
    default:
      return 'bg-[#F2F6F6] text-[#3E4E4E]';
  }
}

const FEE_COLORS = ['#016563', '#EAB54F'];

export function PrincipalDashboard({
  principalName,
  schoolName,
  kpis,
  attendanceTrend,
  leadFunnel,
  recentLeads,
  recentCirculars,
}: PrincipalAnalyticsProps) {
  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [selectedTranscript, setSelectedTranscript] = useState<{
    name: string;
    phone: string;
    grade: string;
    status: string;
    visitDate: string | null;
    text: string;
  } | null>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setSelectedTranscript(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const feePieData = [
    { name: 'Collected', value: Math.max(0, kpis.totalCollected) },
    { name: 'Pending', value: Math.max(0, kpis.totalPending) },
  ];
  const hasFeeData = kpis.totalBilled > 0;

  const filteredLeads = useMemo(() => {
    if (stageFilter === 'ALL') return recentLeads;
    return recentLeads.filter((l) => l.status === stageFilter);
  }, [recentLeads, stageFilter]);

  function handleCopyBrief() {
    const attendanceLine =
      kpis.todayAttendancePct !== null
        ? `${kpis.todayAttendancePct}% (${kpis.todayPresent} Present / ${kpis.todayAbsent} Absent)`
        : 'Not scanned yet';

    const summary = [
      `${schoolName} — Executive Daily Brief`,
      `• Students: ${kpis.totalStudents}`,
      `• Latest Attendance: ${attendanceLine}`,
      `• Fees Collected: ${formatInr(kpis.totalCollected)} / ${formatInr(kpis.totalBilled)} (${kpis.collectionRatePct}%) | Pending: ${formatInr(kpis.totalPending)}`,
      `• Admissions: ${kpis.totalLeads} enquiries (${kpis.visitsBooked} visits booked, ${kpis.enrolledLeads} enrolled)`,
      `• Official Circulars Sent: ${kpis.circularsSent}`,
    ].join('\n');

    navigator.clipboard
      .writeText(summary)
      .then(() => toast.success('Executive daily brief copied to clipboard.'))
      .catch(() => toast.error('Could not access clipboard.'));
  }

  return (
    <div className="space-y-5 min-w-0">
      {/* Executive Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#101A1A]">
            Principal Command Center
          </h2>
          <p className="text-xs sm:text-sm text-[#556666] mt-0.5 truncate">
            {principalName} · {schoolName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#E7F3F2] px-3 py-2 text-xs font-semibold text-[#016563]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Read-Only Executive View
          </span>

          <button
            type="button"
            onClick={handleCopyBrief}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white hover:bg-[#F3F7F7] px-3.5 py-2 text-xs font-semibold text-[#556666] surface-card transition cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5 text-[#016563]" />
            <span>Copy Daily Brief</span>
          </button>
        </div>
      </div>

      {/* 4 Borderless Executive KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="rounded-[20px] surface-card p-4 sm:p-5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Latest Attendance
            </p>
            <span className="h-8 w-8 rounded-xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center shrink-0">
              <CalendarCheck className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2.5 text-xl sm:text-2xl font-bold text-[#101A1A] font-mono tracking-tight truncate">
            {kpis.todayAttendancePct !== null
              ? `${kpis.todayAttendancePct}%`
              : '—'}
          </p>
          <p className="text-[11px] text-[#647474] mt-1 truncate">
            {kpis.todayAttendancePct !== null
              ? `${kpis.todayPresent} Present · ${kpis.todayAbsent} Absent`
              : `${kpis.totalStudents} students enrolled`}
          </p>
        </div>

        <div className="rounded-[20px] surface-card p-4 sm:p-5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Fee Collected
            </p>
            <span className="h-8 w-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <IndianRupee className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2.5 text-xl sm:text-2xl font-bold text-[#016563] font-mono tracking-tight truncate">
            {formatInr(kpis.totalCollected)}
          </p>
          <p className="text-[11px] text-[#647474] mt-1 truncate">
            {kpis.collectionRatePct}% of {formatInr(kpis.totalBilled)} ·{' '}
            {formatInr(kpis.totalPending)} due
          </p>
        </div>

        <div className="rounded-[20px] surface-card p-4 sm:p-5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Admission Leads
            </p>
            <span className="h-8 w-8 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
              <PhoneCall className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2.5 text-xl sm:text-2xl font-bold text-[#101A1A] font-mono tracking-tight truncate">
            {kpis.totalLeads}
          </p>
          <p className="text-[11px] text-[#647474] mt-1 truncate">
            {kpis.visitsBooked} visits · {kpis.enrolledLeads} enrolled
          </p>
        </div>

        <div className="rounded-[20px] surface-card p-4 sm:p-5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Students &amp; Circulars
            </p>
            <span className="h-8 w-8 rounded-xl bg-[#FEF5E2] text-[#B87D14] flex items-center justify-center shrink-0">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2.5 text-xl sm:text-2xl font-bold text-[#101A1A] font-mono tracking-tight truncate">
            {kpis.totalStudents}
          </p>
          <p className="text-[11px] text-[#647474] mt-1 truncate">
            {kpis.circularsSent} official circular(s) sent
          </p>
        </div>
      </section>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Attendance Trend Bar Chart */}
        <section className="lg:col-span-7 rounded-[22px] surface-card p-5 sm:p-6 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-[#101A1A]">
                School-Wide Attendance Trend
              </h3>
              <p className="text-xs text-[#647474] mt-0.5">
                Daily confirmed percentages from Front-Office scans &amp; faculty roll calls.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E7F3F2] px-2.5 py-1 text-[11px] font-semibold text-[#016563]">
              <span className="h-2 w-2 rounded-full bg-[#016563]" />
              Last {attendanceTrend.length} Active Day(s)
            </span>
          </div>

          {attendanceTrend.length === 0 ? (
            <div className="h-60 flex flex-col items-center justify-center text-center gap-2 text-xs text-[#839494]">
              <CalendarCheck className="h-6 w-6 text-[#B8DCDA]" />
              <p>No attendance logs recorded yet.</p>
            </div>
          ) : (
            <div className="h-60 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={attendanceTrend}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#EEF3F3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: '#647474' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    width={36}
                    tick={{ fontSize: 11, fill: '#647474' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    cursor={{ fill: '#F4F8F8' }}
                    formatter={(val) => [`${val}%`, 'Attendance']}
                    contentStyle={{
                      borderRadius: '14px',
                      border: 'none',
                      boxShadow: '0 10px 28px -8px rgba(16,26,26,0.16)',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey="pct"
                    fill="#016563"
                    radius={[8, 8, 0, 0]}
                    maxBarSize={38}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Fee Collection Donut Breakdown */}
        <section className="lg:col-span-5 rounded-[22px] surface-card p-5 sm:p-6 flex flex-col justify-between min-w-0">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-[#101A1A]">
              Fee Collection vs. Pending
            </h3>
            <p className="text-xs text-[#647474] mt-0.5">
              Counter collections verified via automated receipt ledger.
            </p>
          </div>

          {!hasFeeData ? (
            <div className="h-52 flex flex-col items-center justify-center text-center gap-2 text-xs text-[#839494]">
              <IndianRupee className="h-6 w-6 text-[#B8DCDA]" />
              <p>No fee bills created yet.</p>
            </div>
          ) : (
            <>
              <div className="relative h-48 my-2 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={feePieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={54}
                      outerRadius={76}
                      paddingAngle={3}
                      strokeWidth={0}
                    >
                      {feePieData.map((_, idx) => (
                        <Cell key={idx} fill={FEE_COLORS[idx]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val) => formatInr(Number(val))}
                      contentStyle={{
                        borderRadius: '14px',
                        border: 'none',
                        boxShadow: '0 10px 28px -8px rgba(16,26,26,0.16)',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-bold text-[#101A1A] font-mono">
                    {kpis.collectionRatePct}%
                  </span>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#647474]">
                    Collected
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-[#EEF3F3]">
                <div className="rounded-2xl bg-[#EEF6F6] px-3.5 py-2.5">
                  <p className="text-[11px] font-medium text-[#556666] flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#016563]" />
                    Collected
                  </p>
                  <p className="text-sm font-mono font-bold text-[#016563] mt-0.5 truncate">
                    {formatInr(kpis.totalCollected)}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#FEF7E8] px-3.5 py-2.5">
                  <p className="text-[11px] font-medium text-[#556666] flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#EAB54F]" />
                    Pending
                  </p>
                  <p className="text-sm font-mono font-bold text-[#B87D14] mt-0.5 truncate">
                    {formatInr(kpis.totalPending)}
                  </p>
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Bottom Audit Row: Admission Pipeline + Circular Delivery */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Recent Voice AI Calls & Interactive Funnel Filter */}
        <section className="lg:col-span-7 rounded-[22px] surface-card overflow-hidden min-w-0">
          <div className="p-4 sm:p-5 border-b border-[#EEF3F3] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-bold text-[#101A1A] flex items-center gap-2">
                <PhoneCall className="h-4 w-4 text-[#016563]" />
                Admission Calls &amp; Pipeline
              </h3>
              <span className="text-xs text-[#7C8C8C]">
                {filteredLeads.length} shown
              </span>
            </div>

            {/* Interactive Funnel Pills */}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setStageFilter('ALL')}
                className={`rounded-xl px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                  stageFilter === 'ALL'
                    ? 'bg-[#016563] text-white'
                    : 'bg-[#F4F7F7] text-[#556666] hover:bg-[#E7F3F2]'
                }`}
              >
                All ({kpis.totalLeads})
              </button>
              {leadFunnel.map((item) => (
                <button
                  key={item.stage}
                  type="button"
                  onClick={() => setStageFilter(item.stage)}
                  className={`rounded-xl px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                    stageFilter === item.stage
                      ? 'bg-[#016563] text-white'
                      : 'bg-[#F4F7F7] text-[#556666] hover:bg-[#E7F3F2]'
                  }`}
                >
                  {item.stage}:{' '}
                  <span className="font-mono">{item.count}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-[#EEF3F3]">
            {filteredLeads.length === 0 ? (
              <p className="p-8 text-xs text-[#839494] text-center">
                {recentLeads.length === 0
                  ? 'No admission calls logged yet.'
                  : `No recent leads in "${stageFilter}" stage.`}
              </p>
            ) : (
              filteredLeads.map((lead) => (
                <div
                  key={lead.id}
                  className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F7FAFA] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="h-9 w-9 rounded-full bg-[#E7F3F2] text-[#016563] text-xs font-bold flex items-center justify-center shrink-0">
                      {getInitials(lead.parent_name)}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#101A1A] truncate">
                        {lead.parent_name || 'Parent Caller'}{' '}
                        <span className="text-xs font-medium text-[#647474]">
                          · {lead.grade_interested}
                        </span>
                      </p>
                      <p className="text-xs text-[#647474] font-mono truncate mt-0.5">
                        +{lead.parent_phone}
                        {lead.visit_date ? ` · Visit ${lead.visit_date}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 shrink-0 pl-12 sm:pl-0">
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${leadStatusClasses(
                        lead.status
                      )}`}
                    >
                      {lead.status}
                    </span>
                    {lead.transcript && (
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedTranscript({
                            name: lead.parent_name || 'Parent Caller',
                            phone: lead.parent_phone,
                            grade: lead.grade_interested,
                            status: lead.status,
                            visitDate: lead.visit_date,
                            text: lead.transcript!,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-xl bg-[#F3F7F7] hover:bg-[#E7F3F2] px-2.5 py-1.5 text-xs font-semibold text-[#3E4E4E] hover:text-[#016563] transition cursor-pointer"
                      >
                        <FileText className="h-3.5 w-3.5 text-[#016563]" />
                        <span>Transcript</span>
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Official Circulars & Delivery Audit */}
        <section className="lg:col-span-5 rounded-[22px] surface-card overflow-hidden min-w-0">
          <div className="p-4 sm:p-5 border-b border-[#EEF3F3] flex items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-bold text-[#101A1A] flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-[#016563]" />
              Circular Delivery Audit
            </h3>
            <span className="text-xs text-[#7C8C8C]">
              Latest {recentCirculars.length}
            </span>
          </div>

          <div className="divide-y divide-[#EEF3F3]">
            {recentCirculars.length === 0 ? (
              <p className="p-8 text-xs text-[#839494] text-center">
                No circulars created yet.
              </p>
            ) : (
              recentCirculars.map((c) => {
                const isSent = c.status === 'sent';
                const readPct =
                  c.sent_count > 0
                    ? Math.min(100, Math.round((c.read_count / c.sent_count) * 100))
                    : 0;

                return (
                  <div
                    key={c.id}
                    className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F7FAFA] transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#101A1A] truncate">
                        {c.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <span className="rounded-md bg-[#E7F3F2] px-2 py-0.5 text-[10px] font-semibold text-[#016563]">
                          {formatTargetLabel(c.target_group)}
                        </span>
                        {isSent ? (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#647474] font-mono">
                            <CheckCheck className="h-3 w-3 text-[#016563]" />
                            {c.read_count}/{c.sent_count} read
                          </span>
                        ) : (
                          <span className="text-[11px] text-[#839494]">
                            Awaiting office broadcast
                          </span>
                        )}
                      </div>
                    </div>

                    {isSent ? (
                      <div className="w-20 shrink-0 text-right">
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-[#016563]">
                          <CheckCircle2 className="h-3 w-3" />
                          {readPct}%
                        </span>
                        <div className="mt-1 h-1.5 w-full rounded-full bg-[#E5EEEE] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#016563]"
                            style={{ width: `${readPct}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF5E2] px-2.5 py-1 text-[11px] font-semibold text-[#9A6700] shrink-0">
                        <Clock className="h-3 w-3" />
                        Draft
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Centered Voice AI Transcript Modal */}
      {selectedTranscript && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="principal-transcript-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#101A1A]/50 backdrop-blur-[3px]"
          onClick={() => setSelectedTranscript(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[560px] max-h-[88vh] flex flex-col rounded-[26px] bg-white border border-[#DCE4E4] card-3d overflow-hidden"
          >
            <div className="px-6 py-5 border-b border-[#EDF2F2] bg-[#FAFDFD] flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="h-10 w-10 rounded-2xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center shrink-0">
                  <Headphones className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="principal-transcript-title"
                    className="text-base font-bold text-[#101A1A] truncate"
                  >
                    {selectedTranscript.name}
                  </h3>
                  <p className="text-xs text-[#647474] mt-0.5 truncate">
                    <span className="font-mono">
                      +{selectedTranscript.phone}
                    </span>{' '}
                    · {selectedTranscript.grade}
                    {selectedTranscript.visitDate
                      ? ` · Visit ${selectedTranscript.visitDate}`
                      : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTranscript(null)}
                aria-label="Close transcript"
                className="h-9 w-9 rounded-full bg-[#F2F6F6] hover:bg-[#E5EEEE] text-[#556666] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-2.5 overflow-y-auto">
              {selectedTranscript.text
                .split('\n')
                .filter((line) => line.trim())
                .map((line, idx) => {
                  const isAi =
                    line.toLowerCase().startsWith('school') ||
                    line.toLowerCase().startsWith('ai') ||
                    line.toLowerCase().startsWith('assistant');
                  return (
                    <div
                      key={idx}
                      className={`rounded-2xl px-4 py-3 text-xs sm:text-[13px] leading-relaxed ${
                        isAi
                          ? 'bg-[#E7F3F2] text-[#014645] ml-4'
                          : 'bg-[#F4F7F7] text-[#101A1A] mr-4'
                      }`}
                    >
                      {line}
                    </div>
                  );
                })}
            </div>

            <div className="px-6 py-4 border-t border-[#EDF2F2] bg-[#FAFDFD] flex items-center justify-between gap-2.5">
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${leadStatusClasses(
                  selectedTranscript.status
                )}`}
              >
                Stage: {selectedTranscript.status}
              </span>
              <button
                type="button"
                onClick={() => setSelectedTranscript(null)}
                className="rounded-xl bg-white hover:bg-[#EFF4F4] border border-[#DCE4E4] px-4 py-2 text-xs font-semibold text-[#556666] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
