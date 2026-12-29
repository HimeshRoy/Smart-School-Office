"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  FileSpreadsheet,
  History,
  Loader2,
  Megaphone,
  RotateCcw,
  Save,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { PortalHeroBanner } from "@/components/ui/PortalHeroBanner";

export interface FacultyStudentRow {
  id: string;
  roll_no: string;
  name: string;
  parent_name: string;
}

export interface StudentAttendanceStat {
  present: number;
  absent: number;
  lastDate: string | null;
  lastStatus: "P" | "A" | null;
}

type HistoryTierFilter = "all" | "low" | "watch" | "strong";

function toLocalIsoDate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatShortDate(iso: string | null) {
  if (!iso) return "—";
  const parts = iso.slice(0, 10).split("-");
  if (parts.length !== 3) return iso;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
}

function getInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

function serializeIds(ids: Iterable<string>) {
  return Array.from(ids).sort().join(",");
}

export function FacultyWorkspaceClient({
  teacherName,
  schoolName,
  assignedClass,
  initialDate,
  initialStudents,
  initialStats,
  initialDateMarked,
  initialDateAbsentIds,
}: {
  teacherName: string;
  schoolName: string;
  assignedClass: string;
  initialDate: string;
  initialStudents: FacultyStudentRow[];
  initialStats: Record<string, StudentAttendanceStat>;
  initialDateMarked: boolean;
  initialDateAbsentIds: string[];
}) {
  const [activeTab, setActiveTab] = useState<"mark" | "history">("mark");
  const [students, setStudents] =
    useState<FacultyStudentRow[]>(initialStudents);
  const [stats, setStats] =
    useState<Record<string, StudentAttendanceStat>>(initialStats);

  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [dateMarked, setDateMarked] = useState(initialDateMarked);
  const [absentIds, setAbsentIds] = useState<Set<string>>(
    () => new Set(initialDateAbsentIds),
  );
  const [savedAbsentKey, setSavedAbsentKey] = useState(() =>
    serializeIds(initialDateAbsentIds),
  );
  const [loadingDate, setLoadingDate] = useState(false);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState("");
  const [tierFilter, setTierFilter] = useState<HistoryTierFilter>("all");
  const loadSeqRef = useRef(0);

  useEffect(() => {
    const localToday = toLocalIsoDate(new Date());
    if (localToday === initialDate) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const seq = ++loadSeqRef.current;
      setSelectedDate(localToday);
      setLoadingDate(true);
      try {
        const res = await fetch(
          `/api/faculty/attendance?date=${encodeURIComponent(localToday)}`,
          { signal: controller.signal },
        );
        const data = await res.json();
        if (!res.ok || seq !== loadSeqRef.current) return;
        const nextAbsent: string[] = data.dateAbsentIds ?? [];
        setStudents(data.students ?? []);
        setStats(data.stats ?? {});
        setDateMarked(Boolean(data.dateAlreadyMarked));
        setAbsentIds(new Set(nextAbsent));
        setSavedAbsentKey(serializeIds(nextAbsent));
      } catch {
        if (!controller.signal.aborted) {
          toast.error("Could not sync today's attendance.");
        }
      } finally {
        if (!controller.signal.aborted && seq === loadSeqRef.current) {
          setLoadingDate(false);
        }
      }
    }, 0);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [initialDate]);

  async function loadDateAttendance(nextDate: string) {
    const seq = ++loadSeqRef.current;
    setSelectedDate(nextDate);
    setLoadingDate(true);
    try {
      const res = await fetch(
        `/api/faculty/attendance?date=${encodeURIComponent(nextDate)}`,
      );
      const data = await res.json();
      if (seq !== loadSeqRef.current) return;
      if (!res.ok) {
        toast.error(data.error || "Could not load attendance for this date.");
        return;
      }
      const nextAbsent: string[] = data.dateAbsentIds ?? [];
      setStudents(data.students ?? []);
      setStats(data.stats ?? {});
      setDateMarked(Boolean(data.dateAlreadyMarked));
      setAbsentIds(new Set(nextAbsent));
      setSavedAbsentKey(serializeIds(nextAbsent));
    } catch {
      if (seq === loadSeqRef.current) {
        toast.error("Network error loading date attendance.");
      }
    } finally {
      if (seq === loadSeqRef.current) {
        setLoadingDate(false);
      }
    }
  }

  function toggleAbsent(studentId: string) {
    setAbsentIds((prev) => {
      const next = new Set(prev);
      if (next.has(studentId)) next.delete(studentId);
      else next.add(studentId);
      return next;
    });
  }

  async function handleSaveAttendance() {
    if (students.length === 0 || saving) return;

    setSaving(true);
    const absentArray = Array.from(absentIds);
    const presentCount = students.length - absentArray.length;
    const toastId = toast.loading(
      `Saving Class ${assignedClass} attendance (${presentCount} P · ${absentArray.length} A)...`,
    );

    try {
      const res = await fetch("/api/faculty/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: selectedDate,
          absent_student_ids: absentArray,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to save attendance.", {
          id: toastId,
        });
        return;
      }

      const persistedAbsent: string[] = data.dateAbsentIds ?? absentArray;
      if (data.stats) setStats(data.stats);
      if (data.students) setStudents(data.students);
      setDateMarked(true);
      setAbsentIds(new Set(persistedAbsent));
      setSavedAbsentKey(serializeIds(persistedAbsent));

      toast.success(
        `Saved ${formatShortDate(selectedDate)}: ${data.present_count} Present · ${data.absent_count} Absent.`,
        { id: toastId },
      );
    } catch {
      toast.error("Network error while saving attendance.", { id: toastId });
    } finally {
      setSaving(false);
    }
  }

  const hasUnsavedChanges = useMemo(
    () => !dateMarked || serializeIds(absentIds) !== savedAbsentKey,
    [dateMarked, absentIds, savedAbsentKey],
  );

  const kpis = useMemo(() => {
    let totalPresent = 0;
    let totalRecorded = 0;
    let below75Count = 0;
    let watchCount = 0;
    let strongCount = 0;

    for (const s of students) {
      const st = stats[s.id];
      const p = st?.present ?? 0;
      const a = st?.absent ?? 0;
      const tot = p + a;
      totalPresent += p;
      totalRecorded += tot;
      if (tot > 0) {
        const pct = (p / tot) * 100;
        if (pct < 75) below75Count += 1;
        else if (pct < 85) watchCount += 1;
        else strongCount += 1;
      }
    }

    const avgPct =
      totalRecorded > 0
        ? Number(((totalPresent / totalRecorded) * 100).toFixed(1))
        : null;

    const selectedPresent = Math.max(0, students.length - absentIds.size);
    const selectedPct =
      students.length > 0
        ? Math.round((selectedPresent / students.length) * 100)
        : 0;

    return {
      totalStudents: students.length,
      selectedPresent,
      selectedAbsent: absentIds.size,
      selectedPct,
      avgPct,
      below75Count,
      watchCount,
      strongCount,
      trackedCount: below75Count + watchCount + strongCount,
    };
  }, [students, stats, absentIds]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (activeTab === "history" && tierFilter !== "all") {
        const st = stats[s.id];
        const tot = (st?.present ?? 0) + (st?.absent ?? 0);
        if (tot === 0) return false;
        const pct = ((st?.present ?? 0) / tot) * 100;
        if (tierFilter === "low" && pct >= 75) return false;
        if (tierFilter === "watch" && (pct < 75 || pct >= 85)) return false;
        if (tierFilter === "strong" && pct < 85) return false;
      }
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.roll_no.toLowerCase().includes(q) ||
        s.parent_name.toLowerCase().includes(q)
      );
    });
  }, [students, stats, search, activeTab, tierFilter]);

  return (
    <div className="space-y-5 min-w-0">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <PortalHeroBanner
          className="lg:col-span-8 shadow-[0_18px_36px_-14px_rgba(1,56,55,0.45),inset_0_1.5px_2px_rgba(255,255,255,0.22)]"
          imageSrc="/images/hero-faculty-classroom.png"
          imageAlt={`Class ${assignedClass} classroom`}
          eyebrow={`${schoolName} · Class Teacher Desk`}
          title={`Class ${assignedClass} Workspace`}
          subtitle={
            <>
              Welcome, <strong className="text-white">{teacherName}</strong> ·{" "}
              <strong className="text-white">
                {kpis.totalStudents} students
              </strong>{" "}
              assigned · Roll call for{" "}
              <strong className="text-[#FDE68A]">
                {formatShortDate(selectedDate)}
              </strong>{" "}
              is {dateMarked ? "saved in register." : "ready to mark."}
            </>
          }
          actions={
            <>
              <Link
                href="/faculty/marks"
                className="inline-flex items-center gap-2 rounded-xl bg-white text-[#016563] hover:bg-[#EBF6F5] px-4 py-2.5 text-xs sm:text-sm font-semibold shadow-[inset_0_-2px_4px_rgba(1,101,99,0.12),0_6px_14px_-4px_rgba(0,0,0,0.25)] transition-all hover:-translate-y-0.5"
              >
                <FileSpreadsheet className="h-4 w-4" />
                <span>Upload Exam Marks</span>
              </Link>
              <Link
                href="/faculty/circulars"
                className="inline-flex items-center gap-2 rounded-xl bg-white/15 hover:bg-white/24 border border-white/25 text-white px-4 py-2.5 text-xs sm:text-sm font-medium shadow-[inset_0_1px_1px_rgba(255,255,255,0.2)] transition-colors"
              >
                <Megaphone className="h-4 w-4" />
                <span>Draft Circular</span>
              </Link>
            </>
          }
        />

        <section className="lg:col-span-4 rounded-[24px] clay-card p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#4C5D5D]">
              Class Shortcuts
            </h2>
            <span className="rounded-full clay-tile px-2.5 py-0.5 text-[10.5px] font-mono font-bold text-[#016563]">
              Class {assignedClass}
            </span>
          </div>

          <div className="space-y-2.5 flex-1 flex flex-col justify-center">
            <Link
              href="/faculty/marks"
              className="group w-full flex items-center justify-between gap-3 rounded-2xl clay-tile p-3 text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Image
                  src="/images/icon-3d-certificate.png"
                  alt="Upload exam marks"
                  width={36}
                  height={36}
                  className="h-9 w-9 object-contain shrink-0 drop-shadow-[0_5px_6px_rgba(1,66,65,0.16)]"
                />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#101A1A] group-hover:text-[#016563] truncate transition-colors">
                    Exam Marks &amp; Preview
                  </p>
                  <p className="text-[11px] text-[#5F7070] truncate mt-0.5">
                    CSV or single-student entry
                  </p>
                </div>
              </div>
              <ArrowUpRight className="h-4 w-4 text-[#7C8C8C] group-hover:text-[#016563] shrink-0 transition-colors" />
            </Link>

            <Link
              href="/faculty/circulars"
              className="group w-full flex items-center justify-between gap-3 rounded-2xl clay-tile p-3 text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Image
                  src="/images/icon-3d-circulars.png"
                  alt="Draft class circular"
                  width={36}
                  height={36}
                  className="h-9 w-9 object-contain shrink-0 drop-shadow-[0_5px_6px_rgba(1,66,65,0.16)]"
                />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#101A1A] group-hover:text-[#016563] truncate transition-colors">
                    Class Notice Drafts
                  </p>
                  <p className="text-[11px] text-[#5F7070] truncate mt-0.5">
                    Send for office approval
                  </p>
                </div>
              </div>
              <ArrowUpRight className="h-4 w-4 text-[#7C8C8C] group-hover:text-[#016563] shrink-0 transition-colors" />
            </Link>
          </div>
        </section>
      </div>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="rounded-[22px] clay-card clay-card-hover p-4 overflow-hidden min-w-0 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#647474] truncate">
              Class Strength
            </p>
            <Image
              src="/images/icon-3d-students.png"
              alt="Class strength"
              width={42}
              height={42}
              className="h-10 w-10 object-contain shrink-0 -mt-1 drop-shadow-[0_6px_8px_rgba(1,66,65,0.16)]"
            />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#101A1A] font-mono tracking-tight truncate">
            {kpis.totalStudents}
          </p>
          <p className="text-[11px] text-[#5F7070] mt-2.5 pt-2 border-t border-[#EEF4F4] truncate">
            Assigned to Class {assignedClass}
          </p>
        </div>

        <div className="rounded-[22px] clay-card clay-card-hover p-4 overflow-hidden min-w-0 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#647474] truncate">
              {formatShortDate(selectedDate)} Roll Call
            </p>
            <Image
              src="/images/icon-3d-attendance.png"
              alt="Roll call"
              width={42}
              height={42}
              className="h-10 w-10 object-contain shrink-0 -mt-1 drop-shadow-[0_6px_8px_rgba(1,66,65,0.16)]"
            />
          </div>
          <p className="mt-2 text-xl sm:text-2xl font-extrabold text-[#016563] font-mono tracking-tight truncate">
            {kpis.selectedPresent}P{" "}
            <span className="text-sm font-normal text-[#A0B0B0]">/</span>{" "}
            <span className="text-rose-600">{kpis.selectedAbsent}A</span>
          </p>
          <div className="mt-2.5 space-y-1.5">
            <div className="h-2 w-full rounded-full clay-inset overflow-hidden p-[1px]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#027A77] to-[#015D5B] transition-all"
                style={{ width: `${kpis.selectedPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-1 text-[11px] text-[#5F7070]">
              <span className="truncate">
                {dateMarked ? "Saved in register" : "Not saved yet"}
              </span>
              <span className="font-mono font-semibold text-[#016563] shrink-0">
                {kpis.selectedPct}%
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-[22px] clay-card clay-card-hover p-4 overflow-hidden min-w-0 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#647474] truncate">
              Term Average
            </p>
            <Image
              src="/images/icon-3d-certificate.png"
              alt="Term attendance average"
              width={42}
              height={42}
              className="h-10 w-10 object-contain shrink-0 -mt-1 drop-shadow-[0_6px_8px_rgba(1,66,65,0.16)]"
            />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#101A1A] font-mono tracking-tight truncate">
            {kpis.avgPct !== null ? `${kpis.avgPct}%` : "—"}
          </p>
          <div className="mt-2.5 space-y-1.5">
            <div className="h-2 w-full rounded-full clay-inset overflow-hidden p-[1px]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-500 to-sky-600"
                style={{ width: `${kpis.avgPct ?? 0}%` }}
              />
            </div>
            <p className="text-[11px] text-[#5F7070] truncate">
              Overall term presence
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setActiveTab("history");
            setTierFilter(kpis.below75Count > 0 ? "low" : "all");
          }}
          className="group rounded-[22px] clay-card clay-card-hover p-4 overflow-hidden min-w-0 flex flex-col justify-between text-left cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#647474] truncate">
              Below 75%
            </p>
            <span className="h-9 w-9 rounded-xl bg-gradient-to-b from-[#FFFBF2] to-[#FDECC4] border border-white/85 shadow-[inset_0_1px_2px_rgba(255,255,255,0.9),0_4px_8px_-4px_rgba(184,125,20,0.28)] text-[#B87D14] flex items-center justify-center shrink-0">
              <AlertTriangle className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#B87D14] font-mono tracking-tight truncate">
            {kpis.below75Count}
          </p>
          <div className="mt-2.5 pt-2 border-t border-[#EEF4F4] flex items-center justify-between gap-2 text-[11px] text-[#5F7070]">
            <span className="truncate">
              {kpis.below75Count > 0
                ? "Tap to inspect list"
                : "All students on track"}
            </span>
            <ArrowUpRight className="h-3.5 w-3.5 text-[#8A9C9C] group-hover:text-[#B87D14] shrink-0 transition-colors" />
          </div>
        </button>
      </section>

      <section className="rounded-[24px] clay-card overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#EEF3F3] flex flex-col lg:flex-row gap-3.5 lg:items-center lg:justify-between">
          <div className="inline-flex items-center gap-1 rounded-xl clay-inset p-1 self-start">
            <button
              type="button"
              onClick={() => setActiveTab("mark")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                activeTab === "mark"
                  ? "clay-pill-brand text-white"
                  : "text-[#556666] hover:text-[#101A1A]"
              }`}
            >
              <CalendarCheck className="h-3.5 w-3.5" />
              <span>Mark Attendance</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("history")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                activeTab === "history"
                  ? "clay-pill-brand text-white"
                  : "text-[#556666] hover:text-[#101A1A]"
              }`}
            >
              <History className="h-3.5 w-3.5" />
              <span>Attendance History</span>
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center flex-1 lg:justify-end">
            <div className="relative flex-1 max-w-xs">
              <Search className="h-4 w-4 text-[#839494] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                placeholder="Search name or roll no..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-xl bg-[#F4F7F7] focus:bg-white border border-transparent focus:border-[#016563] pl-10 pr-3.5 py-2 text-xs sm:text-sm text-[#101A1A] placeholder:text-[#839494] focus:outline-none focus:ring-3 focus:ring-[#016563]/12 transition"
              />
            </div>

            {activeTab === "mark" ? (
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1.5 rounded-xl clay-tile px-3 py-1.5">
                  <Calendar className="h-3.5 w-3.5 text-[#016563] shrink-0" />
                  <input
                    type="date"
                    value={selectedDate}
                    disabled={loadingDate || saving}
                    onChange={(e) => {
                      if (e.target.value)
                        void loadDateAttendance(e.target.value);
                    }}
                    aria-label="Attendance date"
                    className="bg-transparent text-xs font-mono font-semibold text-[#101A1A] focus:outline-none cursor-pointer"
                  />
                </div>

                {absentIds.size > 0 && (
                  <button
                    type="button"
                    disabled={loadingDate || saving}
                    onClick={() => setAbsentIds(new Set())}
                    className="inline-flex items-center gap-1 rounded-xl clay-tile px-3 py-2 text-xs font-semibold text-[#556666] hover:text-[#016563] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>All Present</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: "all", label: `All (${kpis.totalStudents})` },
                    { key: "low", label: `<75% (${kpis.below75Count})` },
                    { key: "watch", label: `75-84% (${kpis.watchCount})` },
                    { key: "strong", label: `85%+ (${kpis.strongCount})` },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setTierFilter(item.key)}
                    className={`rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                      tierFilter === item.key
                        ? "clay-pill-brand text-white"
                        : "clay-tile text-[#556666]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {students.length === 0 ? (
          <div className="px-6 py-14 text-center flex flex-col items-center gap-3">
            <Image
              src="/images/icon-3d-students.png"
              alt="No students"
              width={52}
              height={52}
              className="h-13 w-13 object-contain opacity-90 drop-shadow-[0_6px_8px_rgba(1,66,65,0.16)]"
            />
            <div>
              <p className="text-sm font-bold text-[#101A1A]">
                No students enrolled in Class {assignedClass}
              </p>
              <p className="text-xs text-[#647474] mt-1 max-w-sm">
                Ask the Front-Office desk to add or import Class {assignedClass}{" "}
                students in the Student Directory.
              </p>
            </div>
          </div>
        ) : activeTab === "mark" ? (
          <div className="p-4 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl clay-inset px-4 py-3 text-xs">
              <div className="flex items-center gap-2 text-[#3E4E4E] min-w-0">
                {loadingDate ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-[#016563] shrink-0" />
                    <span>
                      Loading attendance for {formatShortDate(selectedDate)}...
                    </span>
                  </>
                ) : dateMarked ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-[#016563] shrink-0" />
                    <span>
                      Attendance for{" "}
                      <strong className="font-mono text-[#101A1A]">
                        {selectedDate}
                      </strong>{" "}
                      is saved. Tap any student card to toggle Present / Absent.
                    </span>
                  </>
                ) : (
                  <>
                    <CalendarCheck className="h-4 w-4 text-[#016563] shrink-0" />
                    <span>
                      All students start as <strong>Present</strong>. Tap only
                      absent students, then save roll call.
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5 font-mono font-bold shrink-0">
                <span className="rounded-lg bg-white px-2.5 py-1 text-[#016563] shadow-2xs">
                  {kpis.selectedPresent} P
                </span>
                <span className="rounded-lg bg-rose-50 px-2.5 py-1 text-rose-700 ring-1 ring-rose-200/80">
                  {kpis.selectedAbsent} A
                </span>
              </div>
            </div>

            {filteredStudents.length === 0 ? (
              <p className="py-10 text-center text-xs text-[#7C8C8C]">
                No students match &ldquo;{search}&rdquo;.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredStudents.map((student) => {
                  const isAbsent = absentIds.has(student.id);
                  const st = stats[student.id];
                  const tot = (st?.present ?? 0) + (st?.absent ?? 0);
                  const pct =
                    tot > 0
                      ? Math.round(((st?.present ?? 0) / tot) * 100)
                      : null;

                  return (
                    <button
                      key={student.id}
                      type="button"
                      disabled={loadingDate || saving}
                      onClick={() => toggleAbsent(student.id)}
                      className={`group flex items-center justify-between gap-3 rounded-2xl p-3.5 text-left transition-all cursor-pointer disabled:opacity-60 ${
                        isAbsent
                          ? "bg-gradient-to-b from-[#FFF5F5] to-[#FFE8E8] ring-2 ring-rose-300 shadow-[inset_0_1.5px_2px_rgba(255,255,255,0.85),0_6px_14px_-6px_rgba(225,29,72,0.22)] text-rose-950"
                          : "clay-tile text-[#101A1A]"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`h-9 w-9 rounded-full text-xs font-bold flex items-center justify-center shrink-0 transition-colors ${
                            isAbsent
                              ? "bg-rose-600 text-white shadow-xs"
                              : "bg-white text-[#016563] shadow-[inset_0_-1.5px_3px_rgba(1,66,65,0.08),0_3px_6px_-2px_rgba(1,66,65,0.12)]"
                          }`}
                        >
                          {getInitials(student.name)}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate leading-snug">
                            <span className="font-mono text-xs text-[#647474] mr-1.5">
                              #{student.roll_no}
                            </span>
                            {student.name}
                          </p>
                          <p className="text-[11px] text-[#647474] truncate mt-0.5">
                            {student.parent_name}
                            {pct !== null ? ` · ${pct}% term` : ""}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`shrink-0 rounded-xl px-2.5 py-1 text-[11px] font-bold tracking-wide transition-colors ${
                          isAbsent
                            ? "bg-rose-600 text-white shadow-xs"
                            : "bg-white text-[#016563] shadow-2xs"
                        }`}
                      >
                        {isAbsent ? "ABSENT" : "PRESENT"}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="pt-4 border-t border-[#EEF3F3] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-[#556666]">
                {hasUnsavedChanges && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF5E2] border border-[#F4DFAA] px-2.5 py-0.5 text-[11px] font-semibold text-[#9A6700]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#D99B26]" />
                    Unsaved changes
                  </span>
                )}
                <span>
                  Syncs directly to Report Cards &amp; Principal analytics.
                </span>
              </div>

              <button
                type="button"
                disabled={loadingDate || saving}
                onClick={handleSaveAttendance}
                className="btn-3d-brand w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl disabled:opacity-50 px-6 py-3 text-sm font-semibold text-white cursor-pointer"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Saving Roll Call...</span>
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    <span>
                      {dateMarked
                        ? `Update Attendance (${formatShortDate(selectedDate)})`
                        : `Save Attendance (${formatShortDate(selectedDate)})`}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        ) : (
          <>
            {kpis.trackedCount > 0 && (
              <div className="px-4 sm:px-5 py-3.5 border-b border-[#EEF3F3] bg-[#FAFDFD] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-4 text-[11px] font-medium text-[#556666]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#016563]" />
                    85%+ Strong ({kpis.strongCount})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-sky-500" />
                    75–84% Watch ({kpis.watchCount})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#EAB54F]" />
                    &lt;75% Low ({kpis.below75Count})
                  </span>
                </div>
                <div className="h-2.5 w-full sm:w-56 rounded-full clay-inset overflow-hidden flex p-[1px] gap-0.5 shrink-0">
                  {kpis.strongCount > 0 && (
                    <div
                      className="h-full rounded-full bg-[#016563]"
                      style={{
                        width: `${(kpis.strongCount / kpis.trackedCount) * 100}%`,
                      }}
                    />
                  )}
                  {kpis.watchCount > 0 && (
                    <div
                      className="h-full rounded-full bg-sky-500"
                      style={{
                        width: `${(kpis.watchCount / kpis.trackedCount) * 100}%`,
                      }}
                    />
                  )}
                  {kpis.below75Count > 0 && (
                    <div
                      className="h-full rounded-full bg-[#EAB54F]"
                      style={{
                        width: `${(kpis.below75Count / kpis.trackedCount) * 100}%`,
                      }}
                    />
                  )}
                </div>
              </div>
            )}

            {filteredStudents.length === 0 ? (
              <div className="px-6 py-12 text-center text-xs text-[#7C8C8C]">
                No students match your current filter.
              </div>
            ) : (
              <>
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#F6F9F9] text-[11px] font-semibold uppercase tracking-wider text-[#647474]">
                      <tr>
                        <th className="px-5 py-3.5">Roll</th>
                        <th className="px-5 py-3.5">Student</th>
                        <th className="px-4 py-3.5">Parent</th>
                        <th className="px-4 py-3.5 text-right">Present</th>
                        <th className="px-4 py-3.5 text-right">Absent</th>
                        <th className="px-4 py-3.5 text-right">Attendance %</th>
                        <th className="px-5 py-3.5">Latest Record</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF3F3]">
                      {filteredStudents.map((s) => {
                        const st = stats[s.id];
                        const present = st?.present ?? 0;
                        const absent = st?.absent ?? 0;
                        const total = present + absent;
                        const pct =
                          total > 0
                            ? Number(((present / total) * 100).toFixed(1))
                            : null;
                        const isLow = pct !== null && pct < 75;

                        return (
                          <tr
                            key={s.id}
                            className="hover:bg-[#F7FBFB] transition-colors"
                          >
                            <td className="px-5 py-3.5 font-mono text-xs font-semibold text-[#556666]">
                              #{s.roll_no}
                            </td>
                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-3">
                                <span className="h-8 w-8 rounded-full clay-tile text-[#016563] text-xs font-bold flex items-center justify-center shrink-0">
                                  {getInitials(s.name)}
                                </span>
                                <span className="font-semibold text-[#101A1A]">
                                  {s.name}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-[#556666]">
                              {s.parent_name}
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono font-semibold text-[#016563]">
                              {present}
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono font-semibold text-rose-600">
                              {absent}
                            </td>
                            <td className="px-4 py-3.5 text-right">
                              {pct !== null ? (
                                <div className="inline-flex flex-col items-end">
                                  <span
                                    className={`font-mono font-bold ${
                                      isLow
                                        ? "text-[#B87D14]"
                                        : "text-[#101A1A]"
                                    }`}
                                  >
                                    {pct}%
                                  </span>
                                  <div className="mt-1 h-2 w-18 rounded-full clay-inset overflow-hidden p-[1px]">
                                    <div
                                      className={`h-full rounded-full ${
                                        isLow
                                          ? "bg-gradient-to-r from-[#F0C15E] to-[#D99B26]"
                                          : "bg-gradient-to-r from-[#027A77] to-[#015D5B]"
                                      }`}
                                      style={{
                                        width: `${Math.min(100, pct)}%`,
                                      }}
                                    />
                                  </div>
                                </div>
                              ) : (
                                <span className="text-[#839494]">—</span>
                              )}
                            </td>
                            <td className="px-5 py-3.5">
                              {st?.lastStatus ? (
                                <span
                                  className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${
                                    st.lastStatus === "P"
                                      ? "bg-[#E7F3F2] text-[#016563]"
                                      : "bg-rose-50 text-rose-700"
                                  }`}
                                >
                                  {st.lastStatus === "P" ? "Present" : "Absent"}{" "}
                                  ·{" "}
                                  <span className="font-mono ml-1">
                                    {formatShortDate(st.lastDate)}
                                  </span>
                                </span>
                              ) : (
                                <span className="text-xs text-[#839494]">
                                  No record yet
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="md:hidden divide-y divide-[#EEF3F3]">
                  {filteredStudents.map((s) => {
                    const st = stats[s.id];
                    const present = st?.present ?? 0;
                    const absent = st?.absent ?? 0;
                    const total = present + absent;
                    const pct =
                      total > 0
                        ? Number(((present / total) * 100).toFixed(1))
                        : null;
                    const isLow = pct !== null && pct < 75;

                    return (
                      <div key={s.id} className="p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="h-9 w-9 rounded-full clay-tile text-[#016563] text-xs font-bold flex items-center justify-center shrink-0">
                              {getInitials(s.name)}
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-[#101A1A] truncate">
                                #{s.roll_no} {s.name}
                              </p>
                              <p className="text-xs text-[#647474] truncate">
                                {s.parent_name}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-mono font-bold ${
                              pct === null
                                ? "bg-[#F3F7F7] text-[#7C8C8C]"
                                : isLow
                                  ? "bg-[#FEF5E2] text-[#9A6700]"
                                  : "bg-[#E7F3F2] text-[#016563]"
                            }`}
                          >
                            {pct !== null ? `${pct}%` : "—"}
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-xs pl-12">
                          <span className="font-mono text-[#556666]">
                            <strong className="text-[#016563]">
                              {present} P
                            </strong>{" "}
                            ·{" "}
                            <strong className="text-rose-600">
                              {absent} A
                            </strong>
                          </span>
                          {st?.lastStatus ? (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                st.lastStatus === "P"
                                  ? "bg-[#E7F3F2] text-[#016563]"
                                  : "bg-rose-50 text-rose-700"
                              }`}
                            >
                              {st.lastStatus === "P" ? "Present" : "Absent"} (
                              {formatShortDate(st.lastDate)})
                            </span>
                          ) : (
                            <span className="text-[#839494]">
                              No record yet
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
}
