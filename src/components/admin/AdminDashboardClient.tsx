"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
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
} from "recharts";
import {
  ArrowRight,
  BellRing,
  Calendar as CalendarIcon,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileSpreadsheet,
  IndianRupee,
  Megaphone,
  PhoneCall,
  Sparkles,
  Users,
} from "lucide-react";
import { toast } from "sonner";

export interface AdminDashboardProps {
  userName: string;
  schoolName: string;
  kpis: {
    studentCount: number;
    classCount: number;
    todayPresent: number;
    todayAbsent: number;
    todayAttendancePct: number | null;
    totalBilled: number;
    totalCollected: number;
    totalPending: number;
    overdueCount: number;
    leadsCount: number;
    visitsBooked: number;
    pendingDraftsCount: number;
  };
  feeByClass: { label: string; collected: number; pending: number }[];
  topPerformers: {
    id: string;
    name: string;
    classSection: string;
    rollNo: string;
    examName: string;
    percentage: number;
    grade: string;
  }[];
  recentLeads: {
    id: string;
    parentName: string;
    grade: string;
    phone: string;
    visitDate: string | null;
    status: string;
  }[];
  pendingDrafts: {
    id: string;
    title: string;
    targetGroup: string;
  }[];
  calendarEvents: {
    date: string; // YYYY-MM-DD
    title: string;
    type: "visit" | "fee";
  }[];
}

function formatInr(amount: number) {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

function toLocalIsoDate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function MiniSparkline({ color, points }: { color: string; points: string }) {
  return (
    <svg
      viewBox="0 0 80 24"
      className="w-12 sm:w-14 h-5 shrink-0 overflow-visible"
      fill="none"
      aria-hidden
    >
      <polyline
        points={points}
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export function AdminDashboardClient({
  userName,
  schoolName,
  kpis,
  feeByClass,
  topPerformers,
  recentLeads,
  pendingDrafts,
  calendarEvents,
}: AdminDashboardProps) {
  const [todayIso, setTodayIso] = useState<string>(() =>
    toLocalIsoDate(new Date()),
  );
  const [greeting, setGreeting] = useState<string>("Welcome back");
  const [calMonth, setCalMonth] = useState<Date>(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    toLocalIsoDate(new Date()),
  );
  const [sendingReminders, setSendingReminders] = useState(false);

  // Sync greeting & local calendar date on client (prevents IST/UTC mismatch)
  useEffect(() => {
    const timer = setTimeout(() => {
      const now = new Date();
      const localIso = toLocalIsoDate(now);
      setTodayIso(localIso);
      setSelectedDate(localIso);
      setCalMonth(new Date(now.getFullYear(), now.getMonth(), 1));
      const h = now.getHours();
      setGreeting(
        h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening",
      );
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const firstName = userName.split(" ")[0] || userName;

  const calendarDays = useMemo(() => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const firstDayIdx = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: { iso: string | null; day: number | null }[] = [];
    for (let i = 0; i < firstDayIdx; i++) cells.push({ iso: null, day: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(month + 1).padStart(2, "0");
      const dd = String(d).padStart(2, "0");
      cells.push({ iso: `${year}-${mm}-${dd}`, day: d });
    }
    return cells;
  }, [calMonth]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, { title: string; type: "visit" | "fee" }[]>();
    for (const ev of calendarEvents) {
      const list = map.get(ev.date) || [];
      list.push({ title: ev.title, type: ev.type });
      map.set(ev.date, list);
    }
    return map;
  }, [calendarEvents]);

  const selectedDateEvents = eventsByDate.get(selectedDate) ?? [];

  const attendanceDonut = [
    {
      name: "Present",
      value: Math.max(0, kpis.todayPresent),
      color: "#016563",
    },
    { name: "Absent", value: Math.max(0, kpis.todayAbsent), color: "#EAB54F" },
  ];
  const hasAttendanceToday = kpis.todayPresent + kpis.todayAbsent > 0;

  async function handleQuickFeeReminders() {
    setSendingReminders(true);
    const toastId = toast.loading("Running scheduled fee reminders...");
    try {
      const res = await fetch("/api/fees/cron", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ include_all_unpaid: false }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Reminder run failed", { id: toastId });
        return;
      }
      toast.success(
        `Checked ${data.checked_unpaid} unpaid fees · dispatched ${data.reminders_sent} WhatsApp reminders.`,
        { id: toastId },
      );
    } catch {
      toast.error("Network error running fee reminders", { id: toastId });
    } finally {
      setSendingReminders(false);
    }
  }

  const quickLinks = [
    {
      label: "Scan Register",
      href: "/admin/attendance",
      icon: Camera,
      bg: "bg-[#E7F3F2] text-[#016563]",
    },
    {
      label: "Collect Fee",
      href: "/admin/fees",
      icon: IndianRupee,
      bg: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Students",
      href: "/admin/students",
      icon: Users,
      bg: "bg-sky-50 text-sky-700",
    },
    {
      label: "Report Cards",
      href: "/admin/reports",
      icon: FileSpreadsheet,
      bg: "bg-amber-50 text-amber-700",
    },
    {
      label: "Circulars",
      href: "/admin/circulars",
      icon: Megaphone,
      bg: "bg-teal-50 text-teal-700",
    },
    {
      label: "Voice CRM",
      href: "/admin/leads",
      icon: PhoneCall,
      bg: "bg-slate-100 text-slate-700",
    },
  ];

  const monthTitle = calMonth.toLocaleString("en-IN", {
    month: "long",
    year: "numeric",
  });

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start min-w-0">
      {/* LEFT + CENTER MAIN WORKSPACE (8 cols on xl) */}
      <div className="xl:col-span-8 space-y-5 min-w-0">
        {/* Welcome Hero Banner + 2 Quick Utility Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-8 relative overflow-hidden rounded-[22px] bg-gradient-to-br from-[#027673] via-[#016563] to-[#014645] text-white p-6 sm:p-7 shadow-[0_14px_30px_-14px_rgba(1,70,69,0.5)]">
            <div
              aria-hidden
              className="pointer-events-none absolute -right-12 -bottom-12 h-48 w-48 rounded-full border-[26px] border-white/8"
            />
            <div
              aria-hidden
              className="pointer-events-none absolute right-14 -top-10 h-28 w-28 rounded-full bg-white/6"
            />

            <div className="relative z-10 flex flex-col justify-between h-full gap-5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/75">
                  Front-Office Desk · {schoolName}
                </p>
                <h2 className="text-2xl sm:text-[26px] font-bold tracking-tight mt-1.5">
                  {greeting}, {firstName}!
                </h2>
                <p className="text-sm text-white/82 mt-1.5 max-w-md leading-relaxed">
                  You have{" "}
                  <strong className="text-white">
                    {kpis.studentCount} active students
                  </strong>
                  ,{" "}
                  <strong className="text-white">
                    {kpis.pendingDraftsCount} draft notice(s)
                  </strong>
                  , and{" "}
                  <strong className="text-white">
                    {formatInr(kpis.totalPending)}
                  </strong>{" "}
                  in pending fees to track today.
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <Link
                  href="/admin/attendance"
                  className="inline-flex items-center gap-2 rounded-xl bg-white text-[#016563] hover:bg-[#E7F3F2] px-4 py-2.5 text-xs sm:text-sm font-semibold shadow-sm transition-colors"
                >
                  <Camera className="h-4 w-4" />
                  Scan Attendance
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/admin/fees"
                  className="inline-flex items-center gap-2 rounded-xl bg-white/14 hover:bg-white/22 border border-white/20 text-white px-4 py-2.5 text-xs sm:text-sm font-medium transition-colors"
                >
                  <IndianRupee className="h-4 w-4" />
                  Collect Counter Fee
                </Link>
              </div>
            </div>
          </section>

          {/* 2 Stacked Smart Action Cards beside Hero */}
          <div className="lg:col-span-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3.5">
            <div className="rounded-[22px] surface-card p-4 flex flex-col justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="h-9 w-9 rounded-xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center shrink-0">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#101A1A]">
                    Auto Fee Reminders
                  </p>
                  <p className="text-[11px] text-[#647474] mt-0.5 leading-snug">
                    Send -3d / Due / +7d WhatsApp reminders in 1 click.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={sendingReminders}
                onClick={handleQuickFeeReminders}
                className="w-full inline-flex items-center justify-between rounded-xl bg-[#EEF6F6] hover:bg-[#E0F0EF] px-3.5 py-2 text-xs font-semibold text-[#016563] transition cursor-pointer disabled:opacity-50"
              >
                <span>
                  {sendingReminders ? "Dispatching..." : "Run Reminder Cron"}
                </span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="rounded-[22px] surface-card p-4 flex flex-col justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="h-9 w-9 rounded-xl bg-[#FEF5E2] text-[#B87D14] flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#101A1A]">
                    Auto-PDF Report Cards
                  </p>
                  <p className="text-[11px] text-[#647474] mt-0.5 leading-snug">
                    Upload class CSV &amp; deliver branded marksheets.
                  </p>
                </div>
              </div>
              <Link
                href="/admin/reports"
                className="w-full inline-flex items-center justify-between rounded-xl bg-[#F4F7F7] hover:bg-[#E9EFEF] px-3.5 py-2 text-xs font-semibold text-[#101A1A] transition"
              >
                <span>Open Report Studio</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* 4 Sparkline KPI Stat Cards — Zero Overflow Architecture */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
          {/* Card 1: Students */}
          <div className="rounded-[22px] surface-card p-4 overflow-hidden min-w-0 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#647474] truncate">
                Total Students
              </p>
              <span className="h-8 w-8 rounded-xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center shrink-0">
                <Users className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2.5 text-xl sm:text-2xl font-bold text-[#101A1A] font-mono tracking-tight truncate">
              {kpis.studentCount}
            </p>
            <div className="mt-1.5 flex items-end justify-between gap-2 min-w-0">
              <p className="text-[11px] text-[#7C8C8C] truncate">
                Across {kpis.classCount || 1} class(es)
              </p>
              <MiniSparkline
                color="#016563"
                points="2,18 16,14 30,16 46,9 62,11 78,4"
              />
            </div>
          </div>

          {/* Card 2: Fees Collected */}
          <div className="rounded-[22px] surface-card p-4 overflow-hidden min-w-0 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#647474] truncate">
                Fees Collected
              </p>
              <span className="h-8 w-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <IndianRupee className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2.5 text-xl sm:text-2xl font-bold text-emerald-700 font-mono tracking-tight truncate">
              {formatInr(kpis.totalCollected)}
            </p>
            <div className="mt-1.5 flex items-end justify-between gap-2 min-w-0">
              <p className="text-[11px] text-[#7C8C8C] truncate">
                {formatInr(kpis.totalPending)} left
              </p>
              <MiniSparkline
                color="#059669"
                points="2,20 18,16 34,12 50,13 64,7 78,4"
              />
            </div>
          </div>

          {/* Card 3: Today Attendance */}
          <div className="rounded-[22px] surface-card p-4 overflow-hidden min-w-0 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#647474] truncate">
                Today Attendance
              </p>
              <span className="h-8 w-8 rounded-xl bg-[#FEF5E2] text-[#B87D14] flex items-center justify-center shrink-0">
                <Camera className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2.5 text-xl sm:text-2xl font-bold text-[#101A1A] font-mono tracking-tight truncate">
              {kpis.todayAttendancePct !== null
                ? `${kpis.todayAttendancePct}%`
                : "—"}
            </p>
            <div className="mt-1.5 flex items-end justify-between gap-2 min-w-0">
              <p className="text-[11px] text-[#7C8C8C] truncate">
                {hasAttendanceToday
                  ? `${kpis.todayPresent} P · ${kpis.todayAbsent} A`
                  : "Pending scan"}
              </p>
              <MiniSparkline
                color="#D97706"
                points="2,13 18,15 34,9 50,11 64,8 78,10"
              />
            </div>
          </div>

          {/* Card 4: Admission Calls */}
          <div className="rounded-[22px] surface-card p-4 overflow-hidden min-w-0 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#647474] truncate">
                Admission Calls
              </p>
              <span className="h-8 w-8 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
                <PhoneCall className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2.5 text-xl sm:text-2xl font-bold text-[#101A1A] font-mono tracking-tight truncate">
              {kpis.leadsCount}
            </p>
            <div className="mt-1.5 flex items-end justify-between gap-2 min-w-0">
              <p className="text-[11px] text-[#7C8C8C] truncate">
                {kpis.visitsBooked} campus visit(s)
              </p>
              <MiniSparkline
                color="#0284C7"
                points="2,18 18,13 34,15 50,8 64,10 78,5"
              />
            </div>
          </div>
        </section>

        {/* Compact Quick Links Row */}
        <section className="rounded-[22px] surface-card p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#526161]">
              Quick Links
            </h2>
            <span className="text-[11px] text-[#839494]">
              1-Click Desk Shortcuts
            </span>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
            {quickLinks.map((q) => {
              const Icon = q.icon;
              return (
                <Link
                  key={q.href}
                  href={q.href}
                  className="group flex flex-col items-center justify-center gap-2 rounded-2xl bg-[#F6F9F9] hover:bg-[#EBF4F3] hover:-translate-y-0.5 p-3 transition-all text-center"
                >
                  <span
                    className={`h-9 w-9 rounded-xl flex items-center justify-center ${q.bg}`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="text-[11.5px] font-semibold text-[#1E2C2C] group-hover:text-[#016563] leading-tight">
                    {q.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Analytics Row: Fee Collection Bar Chart + Attendance Donut */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Fee Collection Bar Chart */}
          <section className="lg:col-span-7 rounded-[22px] surface-card p-5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-bold text-[#101A1A]">
                  Fee Collection Overview
                </h2>
                <p className="text-xs text-[#647474]">
                  Collected vs. pending balance by class
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#556666]">
                  <span className="h-2 w-2 rounded-full bg-[#016563]" />
                  Paid
                </span>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#556666]">
                  <span className="h-2 w-2 rounded-full bg-[#EAB54F]" />
                  Due
                </span>
                <Link
                  href="/admin/fees"
                  className="text-xs font-semibold text-[#016563] hover:underline"
                >
                  View Ledger
                </Link>
              </div>
            </div>

            {feeByClass.length === 0 ? (
              <div className="h-56 flex flex-col items-center justify-center text-center text-xs text-[#7C8C8C] gap-2">
                <IndianRupee className="h-6 w-6 text-[#B8DCDA]" />
                <p>
                  No fee entries billed yet. Assign a term fee to see live
                  charts.
                </p>
              </div>
            ) : (
              <div className="h-56 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={feeByClass} barGap={6}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#EEF3F3"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: "#647474" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      width={44}
                      tick={{ fontSize: 11, fill: "#647474" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) =>
                        v >= 1000 ? `₹${Math.round(v / 1000)}k` : `₹${v}`
                      }
                    />
                    <Tooltip
                      cursor={{ fill: "#F4F8F8" }}
                      formatter={(val, name) => [
                        formatInr(Number(val)),
                        name === "collected" ? "Collected" : "Pending",
                      ]}
                      contentStyle={{
                        borderRadius: "14px",
                        border: "none",
                        boxShadow: "0 10px 28px -8px rgba(16,26,26,0.16)",
                        fontSize: "12px",
                      }}
                    />
                    <Bar
                      dataKey="collected"
                      fill="#016563"
                      radius={[8, 8, 0, 0]}
                      maxBarSize={26}
                    />
                    <Bar
                      dataKey="pending"
                      fill="#EAB54F"
                      radius={[8, 8, 0, 0]}
                      maxBarSize={26}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          {/* Attendance Ring Chart */}
          <section className="lg:col-span-5 rounded-[22px] surface-card p-5 flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between mb-2">
              <div>
                <h2 className="text-sm font-bold text-[#101A1A]">
                  Attendance Today
                </h2>
                <p className="text-xs text-[#647474]">Verified register scan</p>
              </div>
              <Link
                href="/admin/attendance"
                className="text-xs font-semibold text-[#016563] hover:underline"
              >
                Scan Now
              </Link>
            </div>

            {!hasAttendanceToday ? (
              <div className="h-44 flex flex-col items-center justify-center text-center gap-2.5">
                <div className="h-24 w-24 rounded-full border-[10px] border-[#EDF2F2] flex items-center justify-center">
                  <span className="text-xs font-bold text-[#7C8C8C]">0%</span>
                </div>
                <p className="text-xs text-[#647474]">
                  No Period-1 register scanned today yet.
                </p>
              </div>
            ) : (
              <div className="h-44 relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={attendanceDonut}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={68}
                      paddingAngle={3}
                      strokeWidth={0}
                    >
                      {attendanceDonut.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-xl font-bold text-[#101A1A] font-mono">
                    {kpis.todayAttendancePct}%
                  </span>
                  <span className="text-[10px] font-medium text-[#647474]">
                    Present
                  </span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-[#EEF3F3] text-center">
              <div className="rounded-xl bg-[#F2F8F8] py-2">
                <p className="text-[11px] text-[#647474]">Present</p>
                <p className="text-sm font-bold text-[#016563] font-mono">
                  {kpis.todayPresent}
                </p>
              </div>
              <div className="rounded-xl bg-[#FEF7E8] py-2">
                <p className="text-[11px] text-[#647474]">Absent</p>
                <p className="text-sm font-bold text-[#B87D14] font-mono">
                  {kpis.todayAbsent}
                </p>
              </div>
            </div>
          </section>
        </div>

        {/* Bottom Tables: Top Performers + Recent Voice AI Leads */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Top Performers */}
          <section className="lg:col-span-6 rounded-[22px] surface-card overflow-hidden min-w-0">
            <div className="px-5 py-4 border-b border-[#EEF3F3] flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#101A1A]">
                Top Performers
              </h2>
              <Link
                href="/admin/reports"
                className="text-xs font-semibold text-[#016563] hover:underline"
              >
                All Reports
              </Link>
            </div>
            <div className="divide-y divide-[#EEF3F3]">
              {topPerformers.length === 0 ? (
                <p className="p-6 text-xs text-[#7C8C8C] text-center">
                  Upload exam marks in Report Cards to highlight top students
                  here.
                </p>
              ) : (
                topPerformers.map((stu, idx) => (
                  <div
                    key={stu.id}
                    className="px-5 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="h-7 w-7 rounded-full bg-[#E7F3F2] text-[#016563] text-xs font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#101A1A] truncate">
                          {stu.name}
                        </p>
                        <p className="text-[11px] text-[#647474] truncate">
                          Class {stu.classSection} · Roll #{stu.rollNo}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0 w-24">
                      <p className="text-xs font-bold text-[#016563] font-mono">
                        {stu.percentage}% ({stu.grade})
                      </p>
                      <div className="mt-1 h-1.5 w-full rounded-full bg-[#E7EEEE] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#016563]"
                          style={{ width: `${Math.min(100, stu.percentage)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Recent Admission Enquiries */}
          <section className="lg:col-span-6 rounded-[22px] surface-card overflow-hidden min-w-0">
            <div className="px-5 py-4 border-b border-[#EEF3F3] flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#101A1A]">
                Recent Admission Calls
              </h2>
              <Link
                href="/admin/leads"
                className="text-xs font-semibold text-[#016563] hover:underline"
              >
                Open CRM
              </Link>
            </div>
            <div className="divide-y divide-[#EEF3F3]">
              {recentLeads.length === 0 ? (
                <p className="p-6 text-xs text-[#7C8C8C] text-center">
                  No admission enquiries logged yet.
                </p>
              ) : (
                recentLeads.map((lead) => (
                  <div
                    key={lead.id}
                    className="px-5 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#101A1A] truncate">
                        {lead.parentName}
                      </p>
                      <p className="text-[11px] text-[#647474] truncate">
                        {lead.grade}
                        {lead.visitDate ? ` · Visit ${lead.visitDate}` : ""}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#E7F3F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#016563]">
                      {lead.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>

      {/* RIGHT UTILITY RAIL (4 cols on xl): Live Interactive Calendar + Smart Reminders */}
      <aside className="xl:col-span-4 space-y-5 min-w-0">
        {/* Interactive School Calendar */}
        <section className="rounded-[22px] surface-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-[#101A1A] flex items-center gap-2">
              <CalendarIcon className="h-4 w-4 text-[#016563]" />
              Office Calendar
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  setCalMonth(
                    new Date(
                      calMonth.getFullYear(),
                      calMonth.getMonth() - 1,
                      1,
                    ),
                  )
                }
                className="h-7 w-7 rounded-full hover:bg-[#EFF3F3] text-[#526161] flex items-center justify-center cursor-pointer"
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-xs font-semibold text-[#101A1A] min-w-[104px] text-center">
                {monthTitle}
              </span>
              <button
                type="button"
                onClick={() =>
                  setCalMonth(
                    new Date(
                      calMonth.getFullYear(),
                      calMonth.getMonth() + 1,
                      1,
                    ),
                  )
                }
                className="h-7 w-7 rounded-full hover:bg-[#EFF3F3] text-[#526161] flex items-center justify-center cursor-pointer"
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center mb-1.5">
            {WEEKDAYS.map((w) => (
              <span
                key={w}
                className="text-[10px] font-semibold uppercase text-[#839494] py-1"
              >
                {w}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {calendarDays.map((cell, i) => {
              if (!cell.iso || !cell.day) {
                return <span key={`empty-${i}`} className="h-9" />;
              }
              const isToday = cell.iso === todayIso;
              const isSelected = cell.iso === selectedDate;
              const dayEvents = eventsByDate.get(cell.iso) ?? [];
              const hasVisit = dayEvents.some((e) => e.type === "visit");
              const hasFee = dayEvents.some((e) => e.type === "fee");

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setSelectedDate(cell.iso!)}
                  className={`relative h-9 rounded-xl text-xs font-medium flex flex-col items-center justify-center transition cursor-pointer ${
                    isSelected
                      ? "bg-[#016563] text-white font-bold shadow-sm"
                      : isToday
                        ? "bg-[#E7F3F2] text-[#016563] font-bold"
                        : "text-[#1E2C2C] hover:bg-[#EFF3F3]"
                  }`}
                >
                  <span>{cell.day}</span>
                  {(hasVisit || hasFee) && (
                    <span className="flex gap-0.5 mt-0.5">
                      {hasVisit && (
                        <span
                          className={`h-1 w-1 rounded-full ${
                            isSelected ? "bg-white" : "bg-[#016563]"
                          }`}
                        />
                      )}
                      {hasFee && (
                        <span
                          className={`h-1 w-1 rounded-full ${
                            isSelected ? "bg-amber-300" : "bg-amber-500"
                          }`}
                        />
                      )}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Events for Selected Date */}
          <div className="mt-4 pt-4 border-t border-[#EEF3F3] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#101A1A]">
                Schedule · {selectedDate}
              </span>
              <span className="text-[11px] text-[#839494]">
                {selectedDateEvents.length} item(s)
              </span>
            </div>

            {selectedDateEvents.length === 0 ? (
              <p className="text-xs text-[#7C8C8C] py-1.5">
                No campus visits or fee deadlines on this date.
              </p>
            ) : (
              <div className="space-y-1.5">
                {selectedDateEvents.slice(0, 4).map((ev, idx) => (
                  <div
                    key={idx}
                    className={`rounded-xl px-3 py-2 text-xs flex items-center gap-2 ${
                      ev.type === "visit"
                        ? "bg-[#EEF6F6] text-[#014C4A]"
                        : "bg-[#FEF7E8] text-[#8A5A00]"
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full shrink-0 ${
                        ev.type === "visit" ? "bg-[#016563]" : "bg-[#EAB54F]"
                      }`}
                    />
                    <span className="truncate font-medium">{ev.title}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Smart Office Reminders */}
        <section className="rounded-[22px] surface-card p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#101A1A] flex items-center gap-2">
              <BellRing className="h-4 w-4 text-[#016563]" />
              Smart Reminders
            </h2>
            <span className="text-[11px] text-[#839494]">Live Desk</span>
          </div>

          <div className="space-y-2.5">
            {!hasAttendanceToday && (
              <Link
                href="/admin/attendance"
                className="flex items-center justify-between gap-3 rounded-2xl bg-[#EEF6F6] hover:bg-[#E2F1F0] p-3 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="h-8 w-8 rounded-xl bg-white text-[#016563] flex items-center justify-center shrink-0 shadow-2xs">
                    <Camera className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#101A1A] truncate">
                      Period-1 Register Scan Pending
                    </p>
                    <p className="text-[11px] text-[#647474]">
                      Upload photo to alert absent parents
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#016563] shrink-0" />
              </Link>
            )}

            {kpis.overdueCount > 0 && (
              <Link
                href="/admin/fees"
                className="flex items-center justify-between gap-3 rounded-2xl bg-[#FEF7E8] hover:bg-[#FDEFD1] p-3 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="h-8 w-8 rounded-xl bg-white text-[#B87D14] flex items-center justify-center shrink-0 shadow-2xs">
                    <IndianRupee className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#101A1A] truncate">
                      {kpis.overdueCount} Overdue Fee Account(s)
                    </p>
                    <p className="text-[11px] text-[#647474]">
                      Send polite WhatsApp counter reminders
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#B87D14] shrink-0" />
              </Link>
            )}

            {pendingDrafts.length > 0 ? (
              pendingDrafts.slice(0, 2).map((d) => (
                <Link
                  key={d.id}
                  href="/admin/circulars"
                  className="flex items-center justify-between gap-3 rounded-2xl bg-[#F6F9F9] hover:bg-[#ECF3F3] p-3 transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="h-8 w-8 rounded-xl bg-white text-[#016563] flex items-center justify-center shrink-0 shadow-2xs">
                      <Clock className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#101A1A] truncate">
                        Approve: {d.title}
                      </p>
                      <p className="text-[11px] text-[#647474]">
                        Target: {d.targetGroup}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[#7C8C8C] shrink-0" />
                </Link>
              ))
            ) : (
              <div className="flex items-center gap-2.5 rounded-2xl bg-[#F6F9F9] p-3 text-xs text-[#526161]">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                All faculty circular drafts are cleared.
              </div>
            )}
          </div>
        </section>
      </aside>
    </div>
  );
}
