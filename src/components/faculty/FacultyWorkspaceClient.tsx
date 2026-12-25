"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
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
  TrendingUp,
  Users,
} from "lucide-react";
import { toast } from "sonner";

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
  const [loadingDate, setLoadingDate] = useState(false);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState("");
  const [lowOnly, setLowOnly] = useState(false);

  // Sync to local browser date on mount if server UTC date differs
  useEffect(() => {
    const localToday = toLocalIsoDate(new Date());
    if (localToday !== initialDate) {
      void loadDateAttendance(localToday);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadDateAttendance(nextDate: string) {
    setSelectedDate(nextDate);
    setLoadingDate(true);
    try {
      const res = await fetch(
        `/api/faculty/attendance?date=${encodeURIComponent(nextDate)}`,
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not load attendance for this date.");
        return;
      }
      setStudents(data.students ?? []);
      setStats(data.stats ?? {});
      setDateMarked(Boolean(data.dateAlreadyMarked));
      setAbsentIds(new Set(data.dateAbsentIds ?? []));
    } catch {
      toast.error("Network error loading date attendance.");
    } finally {
      setLoadingDate(false);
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
    if (students.length === 0) return;

    setSaving(true);
    const presentCount = students.length - absentIds.size;
    const toastId = toast.loading(
      `Saving Class ${assignedClass} attendance (${presentCount} P · ${absentIds.size} A)...`,
    );

    try {
      const res = await fetch("/api/faculty/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: selectedDate,
          absent_student_ids: Array.from(absentIds),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to save attendance.", {
          id: toastId,
        });
        return;
      }

      if (data.stats) setStats(data.stats);
      if (data.students) setStudents(data.students);
      setDateMarked(true);
      setAbsentIds(new Set(data.dateAbsentIds ?? Array.from(absentIds)));

      toast.success(
        `Saved ${selectedDate}: ${data.present_count} Present · ${data.absent_count} Absent.`,
        { id: toastId },
      );
    } catch {
      toast.error("Network error while saving attendance.", { id: toastId });
    } finally {
      setSaving(false);
    }
  }

  const kpis = useMemo(() => {
    let totalPresent = 0;
    let totalRecorded = 0;
    let below75Count = 0;

    for (const s of students) {
      const st = stats[s.id];
      const p = st?.present ?? 0;
      const a = st?.absent ?? 0;
      const tot = p + a;
      totalPresent += p;
      totalRecorded += tot;
      if (tot > 0 && (p / tot) * 100 < 75) {
        below75Count += 1;
      }
    }

    const avgPct =
      totalRecorded > 0
        ? Number(((totalPresent / totalRecorded) * 100).toFixed(1))
        : null;

    return {
      totalStudents: students.length,
      selectedPresent: Math.max(0, students.length - absentIds.size),
      selectedAbsent: absentIds.size,
      avgPct,
      below75Count,
    };
  }, [students, stats, absentIds]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (activeTab === "history" && lowOnly) {
        const st = stats[s.id];
        const tot = (st?.present ?? 0) + (st?.absent ?? 0);
        if (tot === 0 || ((st?.present ?? 0) / tot) * 100 >= 75) {
          return false;
        }
      }
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.roll_no.toLowerCase().includes(q) ||
        s.parent_name.toLowerCase().includes(q)
      );
    });
  }, [students, stats, search, activeTab, lowOnly]);

  return (
    <div className="space-y-5 min-w-0">
      {/* Header & Quick Faculty Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#101A1A]">
            Class {assignedClass} Workspace
          </h2>
          <p className="text-xs sm:text-sm text-[#556666] mt-0.5">
            {teacherName} · {schoolName} · Tap student names to mark daily roll
            call directly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href="/faculty/circulars"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white hover:bg-[#F3F7F7] px-3.5 py-2.5 text-xs font-semibold text-[#556666] surface-card transition"
          >
            <Megaphone className="h-3.5 w-3.5 text-[#016563]" />
            <span>Draft Circular</span>
          </Link>

          <Link
            href="/faculty/marks"
            className="btn-3d-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-white"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Upload Exam Marks</span>
          </Link>
        </div>
      </div>

      {/* 4 Borderless KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="rounded-[20px] surface-card p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Class Strength
            </p>
            <span className="h-8 w-8 rounded-xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center shrink-0">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-[#101A1A] font-mono">
            {kpis.totalStudents}
          </p>
          <p className="text-[11px] text-[#7C8C8C] mt-0.5 truncate">
            Assigned to Class {assignedClass}
          </p>
        </div>

        <div className="rounded-[20px] surface-card p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              {selectedDate} Roll Call
            </p>
            <span className="h-8 w-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <CalendarCheck className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-[#016563] font-mono truncate">
            {kpis.selectedPresent}P{" "}
            <span className="text-sm font-normal text-[#A0B0B0]">/</span>{" "}
            <span className="text-rose-600">{kpis.selectedAbsent}A</span>
          </p>
          <p className="text-[11px] text-[#7C8C8C] mt-0.5 truncate">
            {dateMarked ? "Saved in register" : "Not saved yet"}
          </p>
        </div>

        <div className="rounded-[20px] surface-card p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Class Average
            </p>
            <span className="h-8 w-8 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-[#101A1A] font-mono">
            {kpis.avgPct !== null ? `${kpis.avgPct}%` : "—"}
          </p>
          <p className="text-[11px] text-[#7C8C8C] mt-0.5 truncate">
            Overall term presence
          </p>
        </div>

        <div className="rounded-[20px] surface-card p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Below 75%
            </p>
            <span className="h-8 w-8 rounded-xl bg-[#FEF5E2] text-[#B87D14] flex items-center justify-center shrink-0">
              <AlertTriangle className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-[#B87D14] font-mono">
            {kpis.below75Count}
          </p>
          <p className="text-[11px] text-[#7C8C8C] mt-0.5 truncate">
            Students needing attention
          </p>
        </div>
      </section>

      {/* Main Attendance Workspace Card */}
      <section className="rounded-[22px] surface-card overflow-hidden">
        {/* Top Mode Tabs + Controls Toolbar */}
        <div className="p-4 sm:p-5 border-b border-[#EEF3F3] flex flex-col lg:flex-row gap-3.5 lg:items-center lg:justify-between">
          {/* Tab Switcher */}
          <div className="inline-flex items-center gap-1 rounded-xl bg-[#F4F7F7] p-1 self-start">
            <button
              type="button"
              onClick={() => setActiveTab("mark")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                activeTab === "mark"
                  ? "bg-[#016563] text-white shadow-2xs"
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
                  ? "bg-[#016563] text-white shadow-2xs"
                  : "text-[#556666] hover:text-[#101A1A]"
              }`}
            >
              <History className="h-3.5 w-3.5" />
              <span>Attendance History</span>
            </button>
          </div>

          {/* Search & Contextual Filters */}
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
                <div className="inline-flex items-center gap-1.5 rounded-xl bg-[#F4F7F7] px-3 py-1.5">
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
                    className="inline-flex items-center gap-1 rounded-xl bg-[#F4F7F7] hover:bg-[#E7EFEF] px-3 py-2 text-xs font-semibold text-[#556666] transition cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>All Present</span>
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setLowOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition cursor-pointer self-start sm:self-auto ${
                  lowOnly
                    ? "bg-[#FEF5E2] text-[#9A6700]"
                    : "bg-[#F4F7F7] text-[#556666] hover:bg-[#E9F0F0]"
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>Below 75% Only</span>
              </button>
            )}
          </div>
        </div>

        {/* Empty Class State */}
        {students.length === 0 ? (
          <div className="px-6 py-14 text-center flex flex-col items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center">
              <Users className="h-6 w-6" />
            </div>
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
          /* TAB 1: MANUAL ROLL CALL BY TAPPING NAMES */
          <div className="p-4 sm:p-6 space-y-5">
            {/* Helper Status Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F4F8F8] px-4 py-3 text-xs">
              <div className="flex items-center gap-2 text-[#3E4E4E]">
                {loadingDate ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-[#016563]" />
                    <span>Loading attendance for {selectedDate}...</span>
                  </>
                ) : dateMarked ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-[#016563] shrink-0" />
                    <span>
                      Attendance for{" "}
                      <strong className="font-mono text-[#101A1A]">
                        {selectedDate}
                      </strong>{" "}
                      is already saved. Tap any name to adjust and update.
                    </span>
                  </>
                ) : (
                  <>
                    <CalendarCheck className="h-4 w-4 text-[#016563] shrink-0" />
                    <span>
                      All students start as <strong>Present</strong>. Tap only
                      the absent students, then click{" "}
                      <strong>Save Attendance</strong>.
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5 font-mono font-bold">
                <span className="rounded-lg bg-[#E7F3F2] px-2.5 py-1 text-[#016563]">
                  {kpis.selectedPresent} Present
                </span>
                <span className="rounded-lg bg-rose-50 px-2.5 py-1 text-rose-700">
                  {kpis.selectedAbsent} Absent
                </span>
              </div>
            </div>

            {/* Interactive Student Tap Grid */}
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
                          ? "bg-rose-50 ring-2 ring-rose-300 text-rose-950"
                          : "bg-[#F6F9F9] hover:bg-[#ECF4F4] text-[#101A1A]"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`h-9 w-9 rounded-full text-xs font-bold flex items-center justify-center shrink-0 transition-colors ${
                            isAbsent
                              ? "bg-rose-600 text-white"
                              : "bg-[#E7F3F2] text-[#016563]"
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
                            ? "bg-rose-600 text-white"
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

            {/* Save Roll Call Footer */}
            <div className="pt-4 border-t border-[#EEF3F3] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-[#556666]">
                Syncs directly to Class {assignedClass} records, Report Cards
                &amp; Principal analytics.
              </p>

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
                        ? `Update Attendance (${selectedDate})`
                        : `Save Attendance (${selectedDate})`}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        ) : (
          /* TAB 2: CUMULATIVE ATTENDANCE HISTORY */
          <>
            {filteredStudents.length === 0 ? (
              <div className="px-6 py-12 text-center text-xs text-[#7C8C8C]">
                No students match your current filter.
              </div>
            ) : (
              <>
                {/* Desktop Table */}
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
                            className="hover:bg-[#F7FAFA] transition-colors"
                          >
                            <td className="px-5 py-3.5 font-mono text-xs font-semibold text-[#556666]">
                              #{s.roll_no}
                            </td>
                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-3">
                                <span className="h-8 w-8 rounded-full bg-[#E7F3F2] text-[#016563] text-xs font-bold flex items-center justify-center shrink-0">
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
                                  <div className="mt-1 h-1.5 w-16 rounded-full bg-[#E7EEEE] overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${
                                        isLow ? "bg-[#EAB54F]" : "bg-[#016563]"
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
                                    {st.lastDate}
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

                {/* Mobile Cards */}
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
                            <span className="h-9 w-9 rounded-full bg-[#E7F3F2] text-[#016563] text-xs font-bold flex items-center justify-center shrink-0">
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
                              {st.lastDate})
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
