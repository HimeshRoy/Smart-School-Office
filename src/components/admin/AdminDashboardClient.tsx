"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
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
  ArrowUpRight,
  Bell,
  Calendar as CalendarIcon,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  IndianRupee,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { PortalHeroBanner } from "@/components/ui/PortalHeroBanner";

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
    date: string;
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

function getInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

function getLeadStatusStyle(status: string) {
  switch (status) {
    case "Enrolled":
      return "bg-emerald-50 text-emerald-700 border-emerald-200/80";
    case "Visit Booked":
      return "bg-[#E7F3F2] text-[#016563] border-[#C4E1DF]";
    case "Visited":
      return "bg-sky-50 text-sky-700 border-sky-200/80";
    case "Lost":
      return "bg-rose-50 text-rose-700 border-rose-200/80";
    default:
      return "bg-amber-50 text-amber-800 border-amber-200/80";
  }
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const DESK_SHORTCUTS = [
  {
    label: "Attendance",
    sub: "Register Scan",
    href: "/admin/attendance",
    image: "/images/icon-3d-attendance.png",
  },
  {
    label: "Fee Ledger",
    sub: "Counter & PDF",
    href: "/admin/fees",
    image: "/images/icon-3d-fees.png",
  },
  {
    label: "Students",
    sub: "Roster & CSV",
    href: "/admin/students",
    image: "/images/icon-3d-students.png",
  },
  {
    label: "Report Cards",
    sub: "Marks & PDFs",
    href: "/admin/reports",
    image: "/images/icon-3d-certificate.png",
  },
  {
    label: "Circulars",
    sub: "Notices & WA",
    href: "/admin/circulars",
    image: "/images/icon-3d-circulars.png",
  },
  {
    label: "Admissions",
    sub: "Calls & Visits",
    href: "/admin/leads",
    image: "/images/icon-3d-calls.png",
  },
];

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
    {
      name: "Absent",
      value: Math.max(0, kpis.todayAbsent),
      color: "#EAB54F",
    },
  ];
  const hasAttendanceToday = kpis.todayPresent + kpis.todayAbsent > 0;
  const collectionPct =
    kpis.totalBilled > 0
      ? Math.min(
          100,
          Math.round((kpis.totalCollected / kpis.totalBilled) * 100),
        )
      : 0;
  const visitRatioPct =
    kpis.leadsCount > 0
      ? Math.min(100, Math.round((kpis.visitsBooked / kpis.leadsCount) * 100))
      : 0;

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

  const monthTitle = calMonth.toLocaleString("en-IN", {
    month: "long",
    year: "numeric",
  });

  const actionCount =
    (hasAttendanceToday ? 0 : 1) +
    (kpis.overdueCount > 0 ? 1 : 0) +
    pendingDrafts.length;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start min-w-0">
      <div className="xl:col-span-8 space-y-5 min-w-0">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <PortalHeroBanner
            className="lg:col-span-8 shadow-[0_18px_36px_-14px_rgba(1,56,55,0.45),inset_0_1.5px_2px_rgba(255,255,255,0.22)]"
            imageSrc="/images/hero-admin-office.png"
            imageAlt="Front office reception desk"
            eyebrow={`Front-Office Desk · ${schoolName}`}
            title={`${greeting}, ${firstName}`}
            subtitle={
              <>
                <strong className="text-white">
                  {kpis.studentCount} active students
                </strong>{" "}
                enrolled across{" "}
                <strong className="text-white">
                  {kpis.classCount || 1} class(es)
                </strong>
                , with{" "}
                <strong className="text-[#FDE68A]">
                  {formatInr(kpis.totalPending)}
                </strong>{" "}
                outstanding in the fee ledger.
              </>
            }
            actions={
              <>
                <Link
                  href="/admin/attendance"
                  className="inline-flex items-center gap-2 rounded-xl bg-white text-[#016563] hover:bg-[#EBF6F5] px-4 py-2.5 text-xs sm:text-sm font-semibold shadow-[inset_0_-2px_4px_rgba(1,101,99,0.12),0_6px_14px_-4px_rgba(0,0,0,0.25)] transition-all hover:-translate-y-0.5"
                >
                  <Camera className="h-4 w-4" />
                  Scan Attendance
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/admin/fees"
                  className="inline-flex items-center gap-2 rounded-xl bg-white/15 hover:bg-white/24 border border-white/25 text-white px-4 py-2.5 text-xs sm:text-sm font-medium shadow-[inset_0_1px_1px_rgba(255,255,255,0.2)] transition-colors"
                >
                  <IndianRupee className="h-4 w-4" />
                  Collect Counter Fee
                </Link>
              </>
            }
          />

          <section className="lg:col-span-4 rounded-[24px] clay-card p-4 flex flex-col justify-between gap-2.5">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#4C5D5D]">
                Office Workflows
              </h2>
              <span className="text-[11px] font-medium text-[#7C8C8C]">
                Direct Run
              </span>
            </div>

            <div className="space-y-2.5 flex-1 flex flex-col justify-center">
              <button
                type="button"
                disabled={sendingReminders}
                onClick={handleQuickFeeReminders}
                className="group w-full flex items-center justify-between gap-3 rounded-2xl clay-tile p-3 text-left cursor-pointer disabled:opacity-60"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Image
                    src="/images/icon-3d-fees.png"
                    alt="Fee reminders"
                    width={36}
                    height={36}
                    className="h-9 w-9 object-contain shrink-0 drop-shadow-[0_5px_6px_rgba(1,66,65,0.16)]"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#101A1A] truncate">
                      {sendingReminders
                        ? "Sending Reminders..."
                        : "Fee Due Reminders"}
                    </p>
                    <p className="text-[11px] text-[#5F7070] truncate mt-0.5">
                      Run -3d / Today / +7d batch
                    </p>
                  </div>
                </div>
                {sendingReminders ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#016563] shrink-0" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-[#7C8C8C] group-hover:text-[#016563] shrink-0 transition-colors" />
                )}
              </button>

              <Link
                href="/admin/reports"
                className="group w-full flex items-center justify-between gap-3 rounded-2xl clay-tile p-3 text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Image
                    src="/images/icon-3d-certificate.png"
                    alt="Exam marksheets"
                    width={36}
                    height={36}
                    className="h-9 w-9 object-contain shrink-0 drop-shadow-[0_5px_6px_rgba(1,66,65,0.16)]"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#101A1A] truncate">
                      Exam Report Cards
                    </p>
                    <p className="text-[11px] text-[#5F7070] truncate mt-0.5">
                      Upload CSV &amp; issue A4 PDFs
                    </p>
                  </div>
                </div>
                <ArrowUpRight className="h-4 w-4 text-[#7C8C8C] group-hover:text-[#016563] shrink-0 transition-colors" />
              </Link>
            </div>
          </section>
        </div>

        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
          <Link
            href="/admin/students"
            className="group rounded-[22px] clay-card clay-card-hover p-4 overflow-hidden min-w-0 flex flex-col justify-between"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#647474] truncate">
                Students
              </p>
              <Image
                src="/images/icon-3d-students.png"
                alt="Students"
                width={42}
                height={42}
                className="h-10 w-10 object-contain shrink-0 -mt-1 drop-shadow-[0_6px_8px_rgba(1,66,65,0.16)] transition-transform duration-200 group-hover:scale-105"
              />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-[#101A1A] font-mono tracking-tight truncate">
              {kpis.studentCount}
            </p>
            <div className="mt-2.5 pt-2 border-t border-[#EEF4F4] flex items-center justify-between gap-2 text-[11px] text-[#5F7070]">
              <span className="truncate">
                {kpis.classCount || 1} active class(es)
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-[#8A9C9C] group-hover:text-[#016563] shrink-0 transition-colors" />
            </div>
          </Link>

          <Link
            href="/admin/fees"
            className="group rounded-[22px] clay-card clay-card-hover p-4 overflow-hidden min-w-0 flex flex-col justify-between"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#647474] truncate">
                Collected
              </p>
              <Image
                src="/images/icon-3d-fees.png"
                alt="Fee collection"
                width={42}
                height={42}
                className="h-10 w-10 object-contain shrink-0 -mt-1 drop-shadow-[0_6px_8px_rgba(1,66,65,0.16)] transition-transform duration-200 group-hover:scale-105"
              />
            </div>
            <p className="mt-2 text-xl sm:text-2xl font-extrabold text-[#016563] font-mono tracking-tight truncate">
              {formatInr(kpis.totalCollected)}
            </p>
            <div className="mt-2.5 space-y-1.5">
              <div className="h-2 w-full rounded-full clay-inset overflow-hidden p-[1px]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#027A77] to-[#015D5B]"
                  style={{ width: `${collectionPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between gap-1 text-[11px] text-[#5F7070]">
                <span className="truncate">
                  {formatInr(kpis.totalPending)} due
                </span>
                <span className="font-mono font-semibold text-[#016563] shrink-0">
                  {collectionPct}%
                </span>
              </div>
            </div>
          </Link>

          <Link
            href="/admin/attendance"
            className="group rounded-[22px] clay-card clay-card-hover p-4 overflow-hidden min-w-0 flex flex-col justify-between"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#647474] truncate">
                Attendance
              </p>
              <Image
                src="/images/icon-3d-attendance.png"
                alt="Attendance"
                width={42}
                height={42}
                className="h-10 w-10 object-contain shrink-0 -mt-1 drop-shadow-[0_6px_8px_rgba(1,66,65,0.16)] transition-transform duration-200 group-hover:scale-105"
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
                  className="h-full rounded-full bg-gradient-to-r from-[#F0C15E] to-[#D99B26]"
                  style={{
                    width: `${kpis.todayAttendancePct ?? 0}%`,
                  }}
                />
              </div>
              <p className="text-[11px] text-[#5F7070] truncate">
                {hasAttendanceToday
                  ? `${kpis.todayPresent} Present · ${kpis.todayAbsent} Absent`
                  : "Pending Period-1 scan"}
              </p>
            </div>
          </Link>

          <Link
            href="/admin/leads"
            className="group rounded-[22px] clay-card clay-card-hover p-4 overflow-hidden min-w-0 flex flex-col justify-between"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#647474] truncate">
                Admissions
              </p>
              <Image
                src="/images/icon-3d-calls.png"
                alt="Admission calls"
                width={42}
                height={42}
                className="h-10 w-10 object-contain shrink-0 -mt-1 drop-shadow-[0_6px_8px_rgba(1,66,65,0.16)] transition-transform duration-200 group-hover:scale-105"
              />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-[#101A1A] font-mono tracking-tight truncate">
              {kpis.leadsCount}
            </p>
            <div className="mt-2.5 space-y-1.5">
              <div className="h-2 w-full rounded-full clay-inset overflow-hidden p-[1px]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-500 to-sky-600"
                  style={{ width: `${visitRatioPct}%` }}
                />
              </div>
              <p className="text-[11px] text-[#5F7070] truncate">
                {kpis.visitsBooked} campus visit(s) booked
              </p>
            </div>
          </Link>
        </section>

        <section className="rounded-[24px] clay-card p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#4C5D5D]">
              Desk Modules
            </h2>
            <span className="text-[11px] text-[#7C8C8C]">
              Direct Workspace Access
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {DESK_SHORTCUTS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group flex flex-col items-center justify-center gap-2 rounded-2xl clay-tile p-3 text-center"
              >
                <Image
                  src={item.image}
                  alt={item.label}
                  width={40}
                  height={40}
                  className="h-10 w-10 object-contain drop-shadow-[0_6px_8px_rgba(1,66,65,0.15)] transition-transform duration-200 group-hover:scale-108"
                />
                <div className="min-w-0 w-full">
                  <p className="text-xs font-bold text-[#101A1A] group-hover:text-[#016563] truncate leading-tight">
                    {item.label}
                  </p>
                  <p className="text-[10px] text-[#748686] truncate mt-0.5">
                    {item.sub}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="lg:col-span-7 rounded-[24px] clay-card p-5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-bold text-[#101A1A]">
                  Fee Collection by Class
                </h2>
                <p className="text-xs text-[#647474] mt-0.5">
                  Paid vs. remaining dues across billed sections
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
                  Open Ledger
                </Link>
              </div>
            </div>

            {feeByClass.length === 0 ? (
              <div className="h-56 flex flex-col items-center justify-center text-center text-xs text-[#647474] gap-2.5 rounded-2xl clay-inset px-4">
                <Image
                  src="/images/icon-3d-fees.png"
                  alt="No fee records"
                  width={44}
                  height={44}
                  className="h-11 w-11 object-contain opacity-90 drop-shadow-[0_6px_8px_rgba(1,66,65,0.15)]"
                />
                <p className="max-w-xs">
                  No fee entries billed yet. Assign a term fee in Fee Ledger to
                  view class-wise collections.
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
                        border: "1px solid #E2EAE9",
                        boxShadow: "0 10px 24px -8px rgba(16,26,26,0.14)",
                        fontSize: "12px",
                      }}
                    />
                    <Bar
                      dataKey="collected"
                      fill="#016563"
                      radius={[7, 7, 0, 0]}
                      maxBarSize={24}
                    />
                    <Bar
                      dataKey="pending"
                      fill="#EAB54F"
                      radius={[7, 7, 0, 0]}
                      maxBarSize={24}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          <section className="lg:col-span-5 rounded-[24px] clay-card p-5 flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between mb-2">
              <div>
                <h2 className="text-sm font-bold text-[#101A1A]">
                  Today&apos;s Roll Call
                </h2>
                <p className="text-xs text-[#647474] mt-0.5">
                  Confirmed register status
                </p>
              </div>
              <Link
                href="/admin/attendance"
                className="text-xs font-semibold text-[#016563] hover:underline"
              >
                Scan Register
              </Link>
            </div>

            {!hasAttendanceToday ? (
              <div className="h-44 flex flex-col items-center justify-center text-center gap-2.5 rounded-2xl clay-inset px-4">
                <Image
                  src="/images/icon-3d-attendance.png"
                  alt="Attendance pending"
                  width={44}
                  height={44}
                  className="h-11 w-11 object-contain opacity-95 drop-shadow-[0_6px_8px_rgba(1,66,65,0.15)]"
                />
                <p className="text-xs text-[#647474]">
                  No Period-1 register has been confirmed today yet.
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
                  <span className="text-xl font-extrabold text-[#101A1A] font-mono">
                    {kpis.todayAttendancePct}%
                  </span>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#647474]">
                    Present
                  </span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-[#EEF3F3] text-center">
              <div className="rounded-xl clay-tile py-2">
                <p className="text-[11px] font-medium text-[#5F7070]">
                  Present
                </p>
                <p className="text-sm font-bold text-[#016563] font-mono">
                  {kpis.todayPresent}
                </p>
              </div>
              <div className="rounded-xl bg-gradient-to-b from-[#FFFBF2] to-[#FEF3DC] border border-white/80 shadow-[inset_0_1.5px_2px_rgba(255,255,255,0.9),inset_0_-2px_4px_rgba(184,125,20,0.08),0_5px_12px_-6px_rgba(184,125,20,0.18)] py-2">
                <p className="text-[11px] font-medium text-[#7A5B1F]">Absent</p>
                <p className="text-sm font-bold text-[#B87D14] font-mono">
                  {kpis.todayAbsent}
                </p>
              </div>
            </div>
          </section>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="lg:col-span-6 rounded-[24px] clay-card overflow-hidden min-w-0">
            <div className="px-5 py-4 border-b border-[#EEF3F3] flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#101A1A]">
                  Top Academic Performers
                </h2>
                <p className="text-[11px] text-[#748686]">
                  Latest recorded exam scores
                </p>
              </div>
              <Link
                href="/admin/reports"
                className="text-xs font-semibold text-[#016563] hover:underline"
              >
                All Reports
              </Link>
            </div>
            <div className="divide-y divide-[#EEF3F3]">
              {topPerformers.length === 0 ? (
                <div className="p-6 flex flex-col items-center text-center gap-2">
                  <Image
                    src="/images/icon-3d-certificate.png"
                    alt="No exam results"
                    width={40}
                    height={40}
                    className="h-10 w-10 object-contain opacity-90 drop-shadow-[0_5px_6px_rgba(1,66,65,0.14)]"
                  />
                  <p className="text-xs text-[#647474] max-w-xs">
                    Upload exam marks in Report Cards to surface top student
                    rankings here.
                  </p>
                </div>
              ) : (
                topPerformers.map((stu, idx) => (
                  <div
                    key={stu.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#F7FBFB] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`h-7 w-7 rounded-xl text-xs font-extrabold font-mono flex items-center justify-center shrink-0 shadow-[inset_0_1px_1px_rgba(255,255,255,0.85),inset_0_-1.5px_3px_rgba(0,0,0,0.06)] ${
                          idx === 0
                            ? "bg-gradient-to-b from-[#FFF6DF] to-[#FDE8B4] text-[#9A6506]"
                            : "bg-gradient-to-b from-[#F0F9F8] to-[#DFEFEE] text-[#016563]"
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#101A1A] truncate">
                          {stu.name}
                        </p>
                        <p className="text-[11px] text-[#647474] truncate">
                          Class {stu.classSection} · Roll #{stu.rollNo} ·{" "}
                          {stu.examName}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0 w-24">
                      <p className="text-xs font-bold text-[#016563] font-mono">
                        {stu.percentage}% ({stu.grade})
                      </p>
                      <div className="mt-1 h-2 w-full rounded-full clay-inset overflow-hidden p-[1px]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#027A77] to-[#015D5B]"
                          style={{ width: `${Math.min(100, stu.percentage)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="lg:col-span-6 rounded-[24px] clay-card overflow-hidden min-w-0">
            <div className="px-5 py-4 border-b border-[#EEF3F3] flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#101A1A]">
                  Recent Admission Enquiries
                </h2>
                <p className="text-[11px] text-[#748686]">
                  Inbound calls &amp; walk-in leads
                </p>
              </div>
              <Link
                href="/admin/leads"
                className="text-xs font-semibold text-[#016563] hover:underline"
              >
                Open Desk
              </Link>
            </div>
            <div className="divide-y divide-[#EEF3F3]">
              {recentLeads.length === 0 ? (
                <div className="p-6 flex flex-col items-center text-center gap-2">
                  <Image
                    src="/images/icon-3d-calls.png"
                    alt="No admission calls"
                    width={40}
                    height={40}
                    className="h-10 w-10 object-contain opacity-90 drop-shadow-[0_5px_6px_rgba(1,66,65,0.14)]"
                  />
                  <p className="text-xs text-[#647474]">
                    No admission enquiries logged yet.
                  </p>
                </div>
              ) : (
                recentLeads.map((lead) => (
                  <div
                    key={lead.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#F7FBFB] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="h-8 w-8 rounded-full clay-tile text-[11px] font-bold text-[#015654] flex items-center justify-center shrink-0">
                        {getInitials(lead.parentName || "P")}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#101A1A] truncate">
                          {lead.parentName}
                        </p>
                        <p className="text-[11px] text-[#647474] truncate">
                          {lead.grade}
                          {lead.visitDate ? ` · Visit ${lead.visitDate}` : ""}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold shadow-[inset_0_1px_1px_rgba(255,255,255,0.75)] ${getLeadStatusStyle(lead.status)}`}
                    >
                      {lead.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>

      <aside className="xl:col-span-4 space-y-5 min-w-0">
        <section className="rounded-[24px] clay-card p-5">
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
                className="h-7 w-7 rounded-xl clay-tile text-[#526161] flex items-center justify-center cursor-pointer"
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
                className="h-7 w-7 rounded-xl clay-tile text-[#526161] flex items-center justify-center cursor-pointer"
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
                  className={`relative h-9 rounded-xl text-xs font-medium flex flex-col items-center justify-center transition-all cursor-pointer ${
                    isSelected
                      ? "clay-pill-brand text-white font-bold"
                      : isToday
                        ? "clay-tile text-[#016563] font-bold"
                        : "text-[#1E2C2C] hover:bg-[#EFF5F5]"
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

          <div className="mt-4 pt-4 border-t border-[#EEF3F3] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#101A1A] font-mono">
                {selectedDate}
              </span>
              <span className="text-[11px] text-[#748686]">
                {selectedDateEvents.length} scheduled
              </span>
            </div>

            {selectedDateEvents.length === 0 ? (
              <p className="text-xs text-[#7C8C8C] py-1">
                No campus visits or fee deadlines on this date.
              </p>
            ) : (
              <div className="space-y-1.5">
                {selectedDateEvents.slice(0, 4).map((ev, idx) => (
                  <div
                    key={idx}
                    className={`rounded-xl px-3 py-2 text-xs flex items-center gap-2 ${
                      ev.type === "visit"
                        ? "clay-tile text-[#014C4A]"
                        : "bg-gradient-to-b from-[#FFFBF2] to-[#FEF3DC] border border-white/80 shadow-[inset_0_1px_2px_rgba(255,255,255,0.9),0_4px_10px_-6px_rgba(184,125,20,0.2)] text-[#8A5A00]"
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

        <section className="rounded-[24px] clay-card p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#101A1A] flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#016563]" />
              Today&apos;s Action Queue
            </h2>
            <span className="rounded-full clay-tile px-2.5 py-0.5 text-[11px] font-semibold text-[#016563] font-mono">
              {actionCount}
            </span>
          </div>

          <div className="space-y-2.5">
            {!hasAttendanceToday && (
              <Link
                href="/admin/attendance"
                className="flex items-center justify-between gap-3 rounded-2xl clay-tile p-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Image
                    src="/images/icon-3d-attendance.png"
                    alt="Register scan"
                    width={34}
                    height={34}
                    className="h-8 w-8 object-contain shrink-0 drop-shadow-[0_4px_6px_rgba(1,66,65,0.16)]"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#101A1A] truncate">
                      Period-1 Register Scan Pending
                    </p>
                    <p className="text-[11px] text-[#5F7070] truncate">
                      Confirm today&apos;s absentees
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#016563] shrink-0" />
              </Link>
            )}

            {kpis.overdueCount > 0 && (
              <Link
                href="/admin/fees"
                className="flex items-center justify-between gap-3 rounded-2xl bg-gradient-to-b from-[#FFFBF2] to-[#FEF2D8] hover:to-[#FDE9C0] border border-white/85 shadow-[inset_0_1.5px_2px_rgba(255,255,255,0.92),inset_0_-2px_4px_rgba(184,125,20,0.08),0_5px_12px_-6px_rgba(184,125,20,0.18)] p-3 transition-all hover:-translate-y-0.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Image
                    src="/images/icon-3d-fees.png"
                    alt="Overdue fees"
                    width={34}
                    height={34}
                    className="h-8 w-8 object-contain shrink-0 drop-shadow-[0_4px_6px_rgba(184,125,20,0.2)]"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#101A1A] truncate">
                      {kpis.overdueCount} Overdue Fee Account(s)
                    </p>
                    <p className="text-[11px] text-[#7A5B1F] truncate">
                      Review balances &amp; send reminders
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
                  className="flex items-center justify-between gap-3 rounded-2xl clay-tile p-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="h-8 w-8 rounded-xl bg-white text-[#016563] flex items-center justify-center shrink-0 shadow-[inset_0_-1.5px_3px_rgba(1,66,65,0.08),0_3px_6px_-2px_rgba(1,66,65,0.12)]">
                      <Clock className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#101A1A] truncate">
                        Approve: {d.title}
                      </p>
                      <p className="text-[11px] text-[#5F7070] truncate">
                        Target: {d.targetGroup}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[#7C8C8C] shrink-0" />
                </Link>
              ))
            ) : (
              <div className="flex items-center gap-2.5 rounded-2xl clay-inset px-3.5 py-3 text-xs text-[#526161]">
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
