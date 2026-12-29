"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowUpRight,
  Check,
  CheckCheck,
  Clock,
  Copy,
  FileText,
  Headphones,
  ShieldCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { PortalHeroBanner } from "@/components/ui/PortalHeroBanner";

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

interface AttendancePoint {
  date: string;
  shortDate: string;
  pct: number;
  present: number;
  absent: number;
}

interface AttendanceTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: AttendancePoint }>;
}

interface FeeTooltipProps {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number }>;
  totalBilled: number;
}

function formatInr(amount: number) {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

function formatShortDate(iso: string) {
  const parts = iso.slice(0, 10).split("-");
  if (parts.length !== 3) return iso;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
}

function getInitials(name: string | null) {
  if (!name) return "PC";
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

function formatTargetLabel(target: string) {
  if (target === "ALL") return "All Parents";
  if (target === "BUS") return "Bus Only";
  return `Class ${target}`;
}

function leadStatusClasses(status: string) {
  switch (status) {
    case "Enrolled":
      return "bg-[#E7F3F2] text-[#016563] border-[#C4E1DF]";
    case "Visit Booked":
      return "bg-sky-50 text-sky-700 border-sky-200/80";
    case "Visited":
      return "bg-[#FEF5E2] text-[#9A6700] border-[#F4DFAA]";
    case "Lost":
      return "bg-rose-50 text-rose-700 border-rose-200/80";
    default:
      return "bg-[#F2F6F6] text-[#3E4E4E] border-[#DCE5E5]";
  }
}

function funnelBarColor(stage: string) {
  switch (stage) {
    case "Enrolled":
      return "bg-[#016563]";
    case "Visited":
      return "bg-[#0D9488]";
    case "Visit Booked":
      return "bg-sky-600";
    case "Lost":
      return "bg-rose-400";
    default:
      return "bg-[#EAB54F]";
  }
}

function AttendanceChartTooltip({ active, payload }: AttendanceTooltipProps) {
  if (!active || !payload?.length) return null;
  const pt = payload[0].payload;
  const total = pt.present + pt.absent;

  return (
    <div className="rounded-2xl bg-white border border-[#DCE6E6] px-3.5 py-2.5 shadow-[0_14px_30px_-10px_rgba(1,66,65,0.22)] text-xs min-w-[160px]">
      <div className="flex items-center justify-between gap-3 pb-1.5 mb-1.5 border-b border-[#EEF3F3]">
        <span className="font-bold text-[#101A1A]">{pt.shortDate}</span>
        <span className="font-mono font-extrabold text-[#016563]">
          {pt.pct}%
        </span>
      </div>
      <div className="space-y-1 text-[11px]">
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-[#556666]">
            <span className="h-2 w-2 rounded-full bg-[#016563]" />
            Present
          </span>
          <span className="font-mono font-bold text-[#101A1A]">
            {pt.present}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-[#556666]">
            <span className="h-2 w-2 rounded-full bg-[#EAB54F]" />
            Absent
          </span>
          <span className="font-mono font-bold text-[#B87D14]">
            {pt.absent}
          </span>
        </div>
        {total > 0 && (
          <div className="flex items-center justify-between gap-3 pt-1 border-t border-[#F1F5F5] text-[#748686]">
            <span>Marked</span>
            <span className="font-mono font-semibold">{total}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function FeeChartTooltip({ active, payload, totalBilled }: FeeTooltipProps) {
  if (!active || !payload?.length) return null;
  const item = payload[0];
  const val = Number(item.value || 0);
  const pct = totalBilled > 0 ? Math.round((val / totalBilled) * 100) : 0;
  const isCollected = item.name === "Collected";

  return (
    <div className="rounded-2xl bg-white border border-[#DCE6E6] px-3.5 py-2.5 shadow-[0_14px_30px_-10px_rgba(1,66,65,0.22)] text-xs">
      <div className="flex items-center gap-1.5 mb-1">
        <span
          className={`h-2 w-2 rounded-full ${
            isCollected ? "bg-[#016563]" : "bg-[#EAB54F]"
          }`}
        />
        <span className="font-semibold text-[#556666]">{item.name}</span>
      </div>
      <p
        className={`font-mono text-sm font-extrabold ${
          isCollected ? "text-[#016563]" : "text-[#B87D14]"
        }`}
      >
        {formatInr(val)}
      </p>
      <p className="text-[11px] text-[#748686] mt-0.5 font-mono">
        {pct}% of billed
      </p>
    </div>
  );
}

const GOVERNANCE_LINKS = [
  {
    label: "Academics & Sessions",
    sub: "Active year & class sections",
    href: "/principal/academics",
    image: "/images/icon-3d-students.png",
  },
  {
    label: "Teachers & Staff",
    sub: "Accounts, roles & passwords",
    href: "/principal/teachers",
    image: "/images/icon-3d-attendance.png",
  },
  {
    label: "Transfer Certificates",
    sub: "Dues check & A4 TC PDFs",
    href: "/principal/tc",
    image: "/images/icon-3d-certificate.png",
  },
];

export function PrincipalDashboard({
  principalName,
  schoolName,
  kpis,
  attendanceTrend,
  leadFunnel,
  recentLeads,
  recentCirculars,
}: PrincipalAnalyticsProps) {
  const [chartMode, setChartMode] = useState<"rate" | "count">("rate");
  const [stageFilter, setStageFilter] = useState<string>("ALL");
  const [copiedBrief, setCopiedBrief] = useState(false);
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
      if (e.key === "Escape") setSelectedTranscript(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const chartTrend: AttendancePoint[] = useMemo(
    () =>
      attendanceTrend.map((d) => ({
        ...d,
        shortDate: formatShortDate(d.date),
      })),
    [attendanceTrend],
  );

  const attendanceStats = useMemo(() => {
    if (chartTrend.length === 0) return { avgPct: 0, peakPct: 0, peakDay: "—" };
    const avgPct = Number(
      (
        chartTrend.reduce((acc, d) => acc + Number(d.pct || 0), 0) /
        chartTrend.length
      ).toFixed(1),
    );
    const peak = chartTrend.reduce(
      (best, cur) => (cur.pct > best.pct ? cur : best),
      chartTrend[0],
    );
    return { avgPct, peakPct: peak.pct, peakDay: peak.shortDate };
  }, [chartTrend]);

  const feePieData = [
    { name: "Collected", value: Math.max(0, kpis.totalCollected) },
    { name: "Pending", value: Math.max(0, kpis.totalPending) },
  ];
  const hasFeeData = kpis.totalBilled > 0;

  const filteredLeads = useMemo(() => {
    if (stageFilter === "ALL") return recentLeads;
    return recentLeads.filter((l) => l.status === stageFilter);
  }, [recentLeads, stageFilter]);

  const funnelTotal = useMemo(
    () => leadFunnel.reduce((acc, item) => acc + item.count, 0),
    [leadFunnel],
  );

  const avgCircularReadPct = useMemo(() => {
    const sent = recentCirculars.filter(
      (c) => c.status === "sent" && c.sent_count > 0,
    );
    if (sent.length === 0) return null;
    const totalSent = sent.reduce((acc, c) => acc + c.sent_count, 0);
    const totalRead = sent.reduce((acc, c) => acc + c.read_count, 0);
    return totalSent > 0
      ? Math.min(100, Math.round((totalRead / totalSent) * 100))
      : 0;
  }, [recentCirculars]);

  const admissionConversionPct =
    kpis.totalLeads > 0
      ? Math.min(
          100,
          Math.round(
            ((kpis.visitsBooked + kpis.enrolledLeads) / kpis.totalLeads) * 100,
          ),
        )
      : 0;

  function handleCopyBrief() {
    const attendanceLine =
      kpis.todayAttendancePct !== null
        ? `${kpis.todayAttendancePct}% (${kpis.todayPresent} Present / ${kpis.todayAbsent} Absent)`
        : "Not scanned yet";

    const summary = [
      `${schoolName} — Executive Daily Brief`,
      `• Students: ${kpis.totalStudents}`,
      `• Latest Attendance: ${attendanceLine}`,
      `• Fees Collected: ${formatInr(kpis.totalCollected)} / ${formatInr(kpis.totalBilled)} (${kpis.collectionRatePct}%) | Pending: ${formatInr(kpis.totalPending)}`,
      `• Admissions: ${kpis.totalLeads} enquiries (${kpis.visitsBooked} visits booked, ${kpis.enrolledLeads} enrolled)`,
      `• Official Circulars Sent: ${kpis.circularsSent}`,
    ].join("\n");

    navigator.clipboard
      .writeText(summary)
      .then(() => {
        setCopiedBrief(true);
        toast.success("Executive daily brief copied to clipboard.");
        setTimeout(() => setCopiedBrief(false), 2000);
      })
      .catch(() => toast.error("Could not access clipboard."));
  }

  return (
    <div className="space-y-5 min-w-0">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <PortalHeroBanner
          className="lg:col-span-8 shadow-[0_18px_36px_-14px_rgba(1,56,55,0.45),inset_0_1.5px_2px_rgba(255,255,255,0.22)]"
          imageSrc="/images/hero-principal-campus.png"
          imageAlt={`${schoolName} campus`}
          eyebrow={`${schoolName} · Executive Governance`}
          title="Principal Command Center"
          subtitle={
            <>
              Signed in as{" "}
              <strong className="text-white">{principalName}</strong> · Tracking{" "}
              <strong className="text-white">
                {kpis.totalStudents} students
              </strong>
              ,{" "}
              <strong className="text-[#FDE68A]">
                {kpis.collectionRatePct}% fee recovery
              </strong>
              , and{" "}
              <strong className="text-white">
                {kpis.totalLeads} admission enquiries
              </strong>
              .
            </>
          }
          leading={
            <div className="hidden sm:flex h-13 w-13 rounded-2xl bg-white p-1.5 items-center justify-center shadow-[0_10px_24px_rgba(0,0,0,0.28)] shrink-0">
              <Image
                src="/images/school-crest.png"
                alt="School crest"
                width={42}
                height={42}
                className="h-full w-full object-contain"
              />
            </div>
          }
          actions={
            <>
              <button
                type="button"
                onClick={handleCopyBrief}
                className="inline-flex items-center gap-2 rounded-xl bg-white text-[#016563] hover:bg-[#EBF6F5] px-4 py-2.5 text-xs sm:text-sm font-semibold shadow-[inset_0_-2px_4px_rgba(1,101,99,0.12),0_6px_14px_-4px_rgba(0,0,0,0.25)] transition-all hover:-translate-y-0.5 cursor-pointer"
              >
                {copiedBrief ? (
                  <Check className="h-4 w-4 text-emerald-600" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                <span>{copiedBrief ? "Brief Copied" : "Copy Daily Brief"}</span>
              </button>

              <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/14 border border-white/25 px-3.5 py-2.5 text-xs font-semibold text-[#EAF7F6] shadow-[inset_0_1px_1px_rgba(255,255,255,0.2)]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#EAB54F]" />
                Read-Only Audit View
              </span>
            </>
          }
        />

        <section className="lg:col-span-4 rounded-[24px] clay-card p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#4C5D5D]">
              Governance Desk
            </h2>
            <span className="text-[11px] font-medium text-[#7C8C8C]">
              Direct Controls
            </span>
          </div>

          <div className="space-y-2 flex-1 flex flex-col justify-center">
            {GOVERNANCE_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group flex items-center justify-between gap-3 rounded-2xl clay-tile px-3 py-2.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Image
                    src={item.image}
                    alt={item.label}
                    width={34}
                    height={34}
                    className="h-8 w-8 object-contain shrink-0 drop-shadow-[0_5px_6px_rgba(1,66,65,0.16)]"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#101A1A] group-hover:text-[#016563] truncate transition-colors">
                      {item.label}
                    </p>
                    <p className="text-[11px] text-[#5F7070] truncate">
                      {item.sub}
                    </p>
                  </div>
                </div>
                <ArrowUpRight className="h-4 w-4 text-[#7C8C8C] group-hover:text-[#016563] shrink-0 transition-colors" />
              </Link>
            ))}
          </div>
        </section>
      </div>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="rounded-[22px] clay-card clay-card-hover p-4 sm:p-5 min-w-0 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#647474] truncate">
              Latest Attendance
            </p>
            <Image
              src="/images/icon-3d-attendance.png"
              alt="Attendance"
              width={42}
              height={42}
              className="h-10 w-10 object-contain shrink-0 -mt-1 drop-shadow-[0_6px_8px_rgba(1,66,65,0.16)]"
            />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#101A1A] font-mono tracking-tight truncate">
            {kpis.todayAttendancePct !== null
              ? `${kpis.todayAttendancePct}%`
              : "—"}
          </p>
          <div className="mt-2.5 space-y-1.5">
            <div className="h-2 w-full rounded-full clay-inset overflow-hidden p-[1px]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#027A77] to-[#015D5B]"
                style={{ width: `${kpis.todayAttendancePct ?? 0}%` }}
              />
            </div>
            <p className="text-[11px] text-[#5F7070] truncate">
              {kpis.todayAttendancePct !== null
                ? `${kpis.todayPresent} Present · ${kpis.todayAbsent} Absent`
                : `${kpis.totalStudents} students enrolled`}
            </p>
          </div>
        </div>

        <div className="rounded-[22px] clay-card clay-card-hover p-4 sm:p-5 min-w-0 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#647474] truncate">
              Fee Collected
            </p>
            <Image
              src="/images/icon-3d-fees.png"
              alt="Fee collected"
              width={42}
              height={42}
              className="h-10 w-10 object-contain shrink-0 -mt-1 drop-shadow-[0_6px_8px_rgba(1,66,65,0.16)]"
            />
          </div>
          <p className="mt-2 text-xl sm:text-2xl font-extrabold text-[#016563] font-mono tracking-tight truncate">
            {formatInr(kpis.totalCollected)}
          </p>
          <div className="mt-2.5 space-y-1.5">
            <div className="h-2 w-full rounded-full clay-inset overflow-hidden p-[1px]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#027A77] to-[#015D5B]"
                style={{ width: `${Math.min(100, kpis.collectionRatePct)}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-1 text-[11px] text-[#5F7070]">
              <span className="truncate">
                {formatInr(kpis.totalPending)} due
              </span>
              <span className="font-mono font-semibold text-[#016563] shrink-0">
                {kpis.collectionRatePct}%
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-[22px] clay-card clay-card-hover p-4 sm:p-5 min-w-0 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#647474] truncate">
              Admission Leads
            </p>
            <Image
              src="/images/icon-3d-calls.png"
              alt="Admission leads"
              width={42}
              height={42}
              className="h-10 w-10 object-contain shrink-0 -mt-1 drop-shadow-[0_6px_8px_rgba(1,66,65,0.16)]"
            />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#101A1A] font-mono tracking-tight truncate">
            {kpis.totalLeads}
          </p>
          <div className="mt-2.5 space-y-1.5">
            <div className="h-2 w-full rounded-full clay-inset overflow-hidden p-[1px]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-500 to-sky-600"
                style={{ width: `${admissionConversionPct}%` }}
              />
            </div>
            <p className="text-[11px] text-[#5F7070] truncate">
              {kpis.visitsBooked} visits · {kpis.enrolledLeads} enrolled
            </p>
          </div>
        </div>

        <div className="rounded-[22px] clay-card clay-card-hover p-4 sm:p-5 min-w-0 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#647474] truncate">
              Students &amp; Notices
            </p>
            <Image
              src="/images/icon-3d-circulars.png"
              alt="Students and circulars"
              width={42}
              height={42}
              className="h-10 w-10 object-contain shrink-0 -mt-1 drop-shadow-[0_6px_8px_rgba(1,66,65,0.16)]"
            />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#101A1A] font-mono tracking-tight truncate">
            {kpis.totalStudents}
          </p>
          <div className="mt-2.5 pt-2 border-t border-[#EEF4F4] flex items-center justify-between gap-2 text-[11px] text-[#5F7070]">
            <span className="truncate">
              {kpis.circularsSent} circular(s) sent
            </span>
            {avgCircularReadPct !== null && (
              <span className="font-mono font-semibold text-[#016563] shrink-0">
                {avgCircularReadPct}% read
              </span>
            )}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 rounded-[24px] clay-card p-5 sm:p-6 min-w-0 flex flex-col justify-between">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-[#101A1A]">
                School-Wide Attendance Trend
              </h3>
              <p className="text-xs text-[#647474] mt-0.5">
                Confirmed daily records from register scans &amp; class roll
                calls
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {chartTrend.length > 0 && (
                <div className="hidden sm:inline-flex items-center gap-2 rounded-xl clay-tile px-3 py-1.5 text-[11px]">
                  <span className="text-[#647474]">Avg</span>
                  <span className="font-mono font-bold text-[#016563]">
                    {attendanceStats.avgPct}%
                  </span>
                  <span className="text-[#CBD8D8]">|</span>
                  <span className="text-[#647474]">Peak</span>
                  <span className="font-mono font-bold text-[#101A1A]">
                    {attendanceStats.peakPct}%
                  </span>
                </div>
              )}

              <div className="inline-flex items-center gap-1 rounded-xl clay-inset p-1">
                <button
                  type="button"
                  onClick={() => setChartMode("rate")}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                    chartMode === "rate"
                      ? "clay-pill-brand text-white"
                      : "text-[#556666] hover:text-[#101A1A]"
                  }`}
                >
                  % Rate
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode("count")}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                    chartMode === "count"
                      ? "clay-pill-brand text-white"
                      : "text-[#556666] hover:text-[#101A1A]"
                  }`}
                >
                  Headcount
                </button>
              </div>
            </div>
          </div>

          {chartTrend.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center gap-2.5 rounded-2xl clay-inset px-4">
              <Image
                src="/images/icon-3d-attendance.png"
                alt="No attendance logs"
                width={46}
                height={46}
                className="h-11 w-11 object-contain opacity-90 drop-shadow-[0_6px_8px_rgba(1,66,65,0.15)]"
              />
              <p className="text-xs text-[#647474]">
                No confirmed attendance logs recorded yet.
              </p>
            </div>
          ) : (
            <div className="h-64 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                {chartMode === "rate" ? (
                  <AreaChart
                    data={chartTrend}
                    margin={{ top: 10, right: 12, left: -8, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient
                        id="principalAttArea"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="0%"
                          stopColor="#016563"
                          stopOpacity={0.32}
                        />
                        <stop
                          offset="95%"
                          stopColor="#016563"
                          stopOpacity={0.02}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="4 4"
                      stroke="#E9F0F0"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="shortDate"
                      tick={{ fontSize: 11, fill: "#5F7070" }}
                      axisLine={false}
                      tickLine={false}
                      dy={6}
                    />
                    <YAxis
                      domain={[0, 100]}
                      width={42}
                      tick={{ fontSize: 11, fill: "#5F7070" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${v}%`}
                    />
                    <Tooltip
                      content={<AttendanceChartTooltip />}
                      cursor={{
                        stroke: "#016563",
                        strokeWidth: 1,
                        strokeDasharray: "4 4",
                      }}
                    />
                    {attendanceStats.avgPct > 0 && (
                      <ReferenceLine
                        y={attendanceStats.avgPct}
                        stroke="#D99B26"
                        strokeDasharray="4 4"
                        strokeWidth={1.5}
                      />
                    )}
                    <Area
                      type="monotone"
                      dataKey="pct"
                      stroke="#016563"
                      strokeWidth={2.75}
                      fill="url(#principalAttArea)"
                      dot={{
                        r: 4,
                        fill: "#FFFFFF",
                        stroke: "#016563",
                        strokeWidth: 2.25,
                      }}
                      activeDot={{
                        r: 6,
                        fill: "#016563",
                        stroke: "#FFFFFF",
                        strokeWidth: 2.5,
                      }}
                    />
                  </AreaChart>
                ) : (
                  <BarChart
                    data={chartTrend}
                    margin={{ top: 10, right: 12, left: -8, bottom: 0 }}
                    barCategoryGap="24%"
                  >
                    <CartesianGrid
                      strokeDasharray="4 4"
                      stroke="#E9F0F0"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="shortDate"
                      tick={{ fontSize: 11, fill: "#5F7070" }}
                      axisLine={false}
                      tickLine={false}
                      dy={6}
                    />
                    <YAxis
                      width={42}
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: "#5F7070" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      content={<AttendanceChartTooltip />}
                      cursor={{ fill: "#F3F8F8" }}
                    />
                    <Bar
                      dataKey="present"
                      stackId="att"
                      fill="#016563"
                      radius={[0, 0, 5, 5]}
                      maxBarSize={34}
                    />
                    <Bar
                      dataKey="absent"
                      stackId="att"
                      fill="#EAB54F"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={34}
                    />
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>
          )}

          {chartTrend.length > 0 && (
            <div className="mt-4 pt-3 border-t border-[#EEF3F3] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#647474]">
              <div className="flex items-center gap-4">
                {chartMode === "rate" ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <span className="h-2 w-2 rounded-full bg-[#016563]" />
                      Daily Presence %
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <span className="w-3 border-t-2 border-dashed border-[#D99B26]" />
                      Period Avg ({attendanceStats.avgPct}%)
                    </span>
                  </>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <span className="h-2.5 w-2.5 rounded-xs bg-[#016563]" />
                      Present
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <span className="h-2.5 w-2.5 rounded-xs bg-[#EAB54F]" />
                      Absent
                    </span>
                  </>
                )}
              </div>
              <span className="font-mono">
                {chartTrend.length} active day(s) · Peak{" "}
                {attendanceStats.peakDay}
              </span>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 rounded-[24px] clay-card p-5 sm:p-6 flex flex-col justify-between min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-[#101A1A]">
                Fee Recovery &amp; Balance
              </h3>
              <p className="text-xs text-[#647474] mt-0.5">
                Counter collections verified via receipt ledger
              </p>
            </div>
            <span className="rounded-xl clay-tile px-2.5 py-1 text-[11px] font-mono font-bold text-[#016563] shrink-0">
              {formatInr(kpis.totalBilled)}
            </span>
          </div>

          {!hasFeeData ? (
            <div className="h-56 my-3 flex flex-col items-center justify-center text-center gap-2.5 rounded-2xl clay-inset px-4">
              <Image
                src="/images/icon-3d-fees.png"
                alt="No fee bills"
                width={46}
                height={46}
                className="h-11 w-11 object-contain opacity-90 drop-shadow-[0_6px_8px_rgba(1,66,65,0.15)]"
              />
              <p className="text-xs text-[#647474]">No term fees billed yet.</p>
            </div>
          ) : (
            <>
              <div className="relative h-52 my-2 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <defs>
                      <linearGradient
                        id="feeCollectedGrad"
                        x1="0"
                        y1="0"
                        x2="1"
                        y2="1"
                      >
                        <stop offset="0%" stopColor="#02827E" />
                        <stop offset="100%" stopColor="#015351" />
                      </linearGradient>
                      <linearGradient
                        id="feePendingGrad"
                        x1="0"
                        y1="0"
                        x2="1"
                        y2="1"
                      >
                        <stop offset="0%" stopColor="#F4C768" />
                        <stop offset="100%" stopColor="#D69722" />
                      </linearGradient>
                    </defs>
                    <Pie
                      data={feePieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      startAngle={90}
                      endAngle={-270}
                      innerRadius={58}
                      outerRadius={82}
                      paddingAngle={4}
                      cornerRadius={8}
                      strokeWidth={0}
                    >
                      <Cell fill="url(#feeCollectedGrad)" />
                      <Cell fill="url(#feePendingGrad)" />
                    </Pie>
                    <Tooltip
                      content={
                        <FeeChartTooltip totalBilled={kpis.totalBilled} />
                      }
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-extrabold text-[#101A1A] font-mono tracking-tight">
                    {kpis.collectionRatePct}%
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#647474] mt-0.5">
                    Recovered
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-[#EEF3F3]">
                <div className="rounded-2xl clay-tile px-3.5 py-2.5">
                  <p className="text-[11px] font-medium text-[#556666] flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#016563]" />
                    Collected
                  </p>
                  <p className="text-sm font-mono font-extrabold text-[#016563] mt-0.5 truncate">
                    {formatInr(kpis.totalCollected)}
                  </p>
                </div>
                <div className="rounded-2xl bg-gradient-to-b from-[#FFFBF2] to-[#FEF3DC] border border-white/85 shadow-[inset_0_1.5px_2px_rgba(255,255,255,0.9),inset_0_-2px_4px_rgba(184,125,20,0.08),0_5px_12px_-6px_rgba(184,125,20,0.18)] px-3.5 py-2.5">
                  <p className="text-[11px] font-medium text-[#7A5B1F] flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#EAB54F]" />
                    Pending
                  </p>
                  <p className="text-sm font-mono font-extrabold text-[#B87D14] mt-0.5 truncate">
                    {formatInr(kpis.totalPending)}
                  </p>
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-7 rounded-[24px] clay-card overflow-hidden min-w-0">
          <div className="p-4 sm:p-5 border-b border-[#EEF3F3] space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <Image
                  src="/images/icon-3d-calls.png"
                  alt="Admissions"
                  width={30}
                  height={30}
                  className="h-7 w-7 object-contain shrink-0 drop-shadow-[0_4px_6px_rgba(1,66,65,0.14)]"
                />
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-[#101A1A] truncate">
                    Admission Pipeline &amp; Call Audit
                  </h3>
                </div>
              </div>
              <span className="rounded-full clay-tile px-2.5 py-0.5 text-[11px] font-mono font-semibold text-[#016563] shrink-0">
                {filteredLeads.length} shown
              </span>
            </div>

            {funnelTotal > 0 && (
              <div className="h-2.5 w-full rounded-full clay-inset overflow-hidden flex p-[1px] gap-0.5">
                {leadFunnel
                  .filter((f) => f.count > 0)
                  .map((item) => (
                    <div
                      key={item.stage}
                      title={`${item.stage}: ${item.count}`}
                      className={`h-full rounded-full transition-all ${funnelBarColor(item.stage)}`}
                      style={{
                        width: `${Math.max(4, (item.count / funnelTotal) * 100)}%`,
                      }}
                    />
                  ))}
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setStageFilter("ALL")}
                className={`rounded-xl px-3 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                  stageFilter === "ALL"
                    ? "clay-pill-brand text-white"
                    : "clay-tile text-[#556666]"
                }`}
              >
                All ({kpis.totalLeads})
              </button>
              {leadFunnel.map((item) => (
                <button
                  key={item.stage}
                  type="button"
                  onClick={() => setStageFilter(item.stage)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                    stageFilter === item.stage
                      ? "clay-pill-brand text-white"
                      : "clay-tile text-[#556666]"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      stageFilter === item.stage
                        ? "bg-white"
                        : funnelBarColor(item.stage)
                    }`}
                  />
                  <span>{item.stage}</span>
                  <span className="font-mono font-bold">{item.count}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-[#EEF3F3]">
            {filteredLeads.length === 0 ? (
              <div className="p-8 flex flex-col items-center text-center gap-2">
                <Image
                  src="/images/icon-3d-calls.png"
                  alt="No admission calls"
                  width={40}
                  height={40}
                  className="h-10 w-10 object-contain opacity-85"
                />
                <p className="text-xs text-[#647474]">
                  {recentLeads.length === 0
                    ? "No admission calls logged yet."
                    : `No recent leads in "${stageFilter}" stage.`}
                </p>
              </div>
            ) : (
              filteredLeads.map((lead) => (
                <div
                  key={lead.id}
                  className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F7FBFB] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="h-9 w-9 rounded-full clay-tile text-[#016563] text-xs font-bold flex items-center justify-center shrink-0">
                      {getInitials(lead.parent_name)}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#101A1A] truncate">
                        {lead.parent_name || "Parent Caller"}{" "}
                        <span className="text-xs font-medium text-[#647474]">
                          · {lead.grade_interested}
                        </span>
                      </p>
                      <p className="text-xs text-[#647474] font-mono truncate mt-0.5">
                        +{lead.parent_phone}
                        {lead.visit_date
                          ? ` · Visit ${formatShortDate(lead.visit_date)}`
                          : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 shrink-0 pl-12 sm:pl-0">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${leadStatusClasses(
                        lead.status,
                      )}`}
                    >
                      {lead.status}
                    </span>
                    {lead.transcript && (
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedTranscript({
                            name: lead.parent_name || "Parent Caller",
                            phone: lead.parent_phone,
                            grade: lead.grade_interested,
                            status: lead.status,
                            visitDate: lead.visit_date,
                            text: lead.transcript!,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-xl clay-tile px-2.5 py-1.5 text-xs font-semibold text-[#3E4E4E] hover:text-[#016563] cursor-pointer"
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

        <section className="lg:col-span-5 rounded-[24px] clay-card overflow-hidden min-w-0">
          <div className="p-4 sm:p-5 border-b border-[#EEF3F3] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <Image
                src="/images/icon-3d-circulars.png"
                alt="Circulars"
                width={30}
                height={30}
                className="h-7 w-7 object-contain shrink-0 drop-shadow-[0_4px_6px_rgba(1,66,65,0.14)]"
              />
              <h3 className="text-sm sm:text-base font-bold text-[#101A1A] truncate">
                Circular Delivery Audit
              </h3>
            </div>
            <span className="rounded-full clay-tile px-2.5 py-0.5 text-[11px] font-mono font-semibold text-[#016563] shrink-0">
              {avgCircularReadPct !== null
                ? `${avgCircularReadPct}% avg read`
                : `${recentCirculars.length} total`}
            </span>
          </div>

          <div className="divide-y divide-[#EEF3F3]">
            {recentCirculars.length === 0 ? (
              <div className="p-8 flex flex-col items-center text-center gap-2">
                <Image
                  src="/images/icon-3d-circulars.png"
                  alt="No circulars"
                  width={40}
                  height={40}
                  className="h-10 w-10 object-contain opacity-85"
                />
                <p className="text-xs text-[#647474]">
                  No circulars created yet.
                </p>
              </div>
            ) : (
              recentCirculars.map((c) => {
                const isSent = c.status === "sent";
                const readPct =
                  c.sent_count > 0
                    ? Math.min(
                        100,
                        Math.round((c.read_count / c.sent_count) * 100),
                      )
                    : 0;

                return (
                  <div
                    key={c.id}
                    className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F7FBFB] transition-colors"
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
                      <div className="w-22 shrink-0 text-right">
                        <span className="text-[11px] font-mono font-bold text-[#016563]">
                          {readPct}%
                        </span>
                        <div className="mt-1 h-2 w-full rounded-full clay-inset overflow-hidden p-[1px]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#027A77] to-[#015D5B]"
                            style={{ width: `${readPct}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF5E2] border border-[#F4DFAA] px-2.5 py-0.5 text-[11px] font-semibold text-[#9A6700] shrink-0">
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

      {selectedTranscript && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="principal-transcript-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#101A1A]/50"
          onClick={() => setSelectedTranscript(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[560px] max-h-[88vh] flex flex-col rounded-[26px] bg-white border border-[#DCE4E4] card-3d overflow-hidden"
          >
            <div className="px-6 py-5 border-b border-[#EDF2F2] bg-[#FAFDFD] flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="h-10 w-10 rounded-2xl clay-tile text-[#016563] flex items-center justify-center shrink-0">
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
                    </span>{" "}
                    · {selectedTranscript.grade}
                    {selectedTranscript.visitDate
                      ? ` · Visit ${formatShortDate(selectedTranscript.visitDate)}`
                      : ""}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTranscript(null)}
                aria-label="Close transcript"
                className="h-9 w-9 rounded-full clay-tile text-[#556666] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-2.5 overflow-y-auto">
              {selectedTranscript.text
                .split("\n")
                .filter((line) => line.trim())
                .map((line, idx) => {
                  const isDesk =
                    line.toLowerCase().startsWith("school") ||
                    line.toLowerCase().startsWith("ai") ||
                    line.toLowerCase().startsWith("assistant");
                  return (
                    <div
                      key={idx}
                      className={`rounded-2xl px-4 py-3 text-xs sm:text-[13px] leading-relaxed ${
                        isDesk
                          ? "bg-[#E7F3F2] text-[#014645] ml-4"
                          : "clay-tile text-[#101A1A] mr-4"
                      }`}
                    >
                      {line}
                    </div>
                  );
                })}
            </div>

            <div className="px-6 py-4 border-t border-[#EDF2F2] bg-[#FAFDFD] flex items-center justify-between gap-2.5">
              <span
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${leadStatusClasses(
                  selectedTranscript.status,
                )}`}
              >
                Stage: {selectedTranscript.status}
              </span>
              <button
                type="button"
                onClick={() => setSelectedTranscript(null)}
                className="rounded-xl clay-tile px-4 py-2 text-xs font-semibold text-[#3E4E4E] cursor-pointer"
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
