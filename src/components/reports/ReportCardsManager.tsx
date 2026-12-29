"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Papa from "papaparse";
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Loader2,
  Pencil,
  Plus,
  Search,
  Send,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { computeAcademicResult } from "@/lib/academics/grading";

export interface ExamMarkRow {
  id: string;
  student_id: string;
  exam_name: string;
  subjects_json: Record<string, number>;
  percentage: number;
  grade: string;
  attendance_pct: number | null;
  report_pdf_url: string | null;
  wa_sent: boolean;
  students: {
    id: string;
    roll_no: string;
    name: string;
    class_section: string;
    parent_name: string;
    parent_whatsapp: string;
  };
}

export interface ReportStudentLite {
  id: string;
  roll_no: string;
  name: string;
  class_section: string;
}

type DeliveryFilter = "ALL" | "READY" | "SENT" | "FAIL";

const PAGE_SIZE = 25;

const DEFAULT_SUBJECTS = [
  "Mathematics",
  "Science",
  "English",
  "Social Studies",
  "Hindi",
];

function getInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

export function ReportCardsManager({
  role,
  assignedClass,
  initialMarks,
  students,
  classes,
}: {
  role: "admin" | "faculty";
  assignedClass?: string | null;
  initialMarks: ExamMarkRow[];
  students: ReportStudentLite[];
  classes: string[];
}) {
  const sortedClasses = useMemo(
    () =>
      [...classes].sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true }),
      ),
    [classes],
  );

  const [marks, setMarks] = useState<ExamMarkRow[]>(initialMarks);
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState(
    role === "faculty" && assignedClass ? assignedClass : "ALL",
  );
  const [examFilter, setExamFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<DeliveryFilter>("ALL");
  const [page, setPage] = useState(1);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);

  const [entryOpen, setEntryOpen] = useState(false);
  const [entryMode, setEntryMode] = useState<"csv" | "manual">("csv");
  const [examName, setExamName] = useState("Mid-Term Examination 2026");
  const [uploadClass, setUploadClass] = useState(
    role === "faculty" && assignedClass
      ? assignedClass
      : sortedClasses[0] || "",
  );
  const [isDragging, setIsDragging] = useState(false);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedManualRollNo, setManualRollNo] = useState("");
  const [manualStudentSearch, setManualStudentSearch] = useState("");
  const [manualSubjects, setManualSubjects] = useState<Record<string, string>>(
    () => Object.fromEntries(DEFAULT_SUBJECTS.map((subj) => [subj, ""])),
  );
  const [newSubjectName, setNewSubjectName] = useState("");

  const [editTarget, setEditTarget] = useState<ExamMarkRow | null>(null);
  const [editSubjects, setEditSubjects] = useState<Record<string, string>>({});
  const [editNewSubject, setEditNewSubject] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const classStudents = useMemo(
    () =>
      students
        .filter((s) => s.class_section === uploadClass)
        .sort((a, b) =>
          a.roll_no.localeCompare(b.roll_no, undefined, { numeric: true }),
        ),
    [students, uploadClass],
  );

  const manualRollNo = classStudents.some(
    (s) => s.roll_no === selectedManualRollNo,
  )
    ? selectedManualRollNo
    : (classStudents[0]?.roll_no ?? "");

  const selectedManualStudent = useMemo(
    () => classStudents.find((s) => s.roll_no === manualRollNo) ?? null,
    [classStudents, manualRollNo],
  );

  const filteredManualStudents = useMemo(() => {
    const q = manualStudentSearch.trim().toLowerCase();
    if (!q) return classStudents;
    return classStudents.filter(
      (s) =>
        s.name.toLowerCase().includes(q) || s.roll_no.toLowerCase().includes(q),
    );
  }, [classStudents, manualStudentSearch]);

  const existingRollSetForExam = useMemo(() => {
    const targetExam = examName.trim().toLowerCase();
    if (!targetExam || !uploadClass) return new Set<string>();
    return new Set(
      marks
        .filter(
          (m) =>
            m.students.class_section === uploadClass &&
            m.exam_name.trim().toLowerCase() === targetExam,
        )
        .map((m) => m.students.roll_no),
    );
  }, [marks, uploadClass, examName]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setEntryOpen(false);
        setEditTarget(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const examList = useMemo(() => {
    const unique = Array.from(new Set(marks.map((m) => m.exam_name))).sort();
    return ["ALL", ...unique];
  }, [marks]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return marks
      .filter((m) => {
        if (examFilter !== "ALL" && m.exam_name !== examFilter) return false;
        if (classFilter !== "ALL" && m.students.class_section !== classFilter)
          return false;
        if (statusFilter === "SENT" && !m.wa_sent) return false;
        if (statusFilter === "READY" && m.wa_sent) return false;
        if (statusFilter === "FAIL" && m.grade !== "E") return false;
        if (!q) return true;
        return (
          m.students.name.toLowerCase().includes(q) ||
          m.students.roll_no.toLowerCase().includes(q) ||
          m.students.class_section.toLowerCase().includes(q) ||
          m.exam_name.toLowerCase().includes(q) ||
          m.grade.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const clsCmp = a.students.class_section.localeCompare(
          b.students.class_section,
          undefined,
          { numeric: true },
        );
        if (clsCmp !== 0) return clsCmp;
        return a.students.roll_no.localeCompare(b.students.roll_no, undefined, {
          numeric: true,
        });
      });
  }, [marks, search, examFilter, classFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage],
  );
  const rangeStart = filtered.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(safePage * PAGE_SIZE, filtered.length);

  const stats = useMemo(() => {
    const total = filtered.length;
    const avgPct =
      total > 0
        ? Number(
            (
              filtered.reduce((acc, r) => acc + Number(r.percentage || 0), 0) /
              total
            ).toFixed(1),
          )
        : 0;
    const passed = filtered.filter((r) => r.grade !== "E").length;
    const passRate = total > 0 ? Math.round((passed / total) * 100) : 0;
    const sentCount = filtered.filter((r) => r.wa_sent).length;
    const sentPct = total > 0 ? Math.round((sentCount / total) * 100) : 0;
    return { total, avgPct, passRate, sentCount, sentPct };
  }, [filtered]);

  const liveManualPreview = useMemo(() => {
    const numeric: Record<string, number> = {};
    for (const [k, v] of Object.entries(manualSubjects)) {
      if (v !== "" && !Number.isNaN(Number(v))) {
        numeric[k] = Math.min(100, Math.max(0, Number(v)));
      }
    }
    return computeAcademicResult(numeric);
  }, [manualSubjects]);

  const liveEditPreview = useMemo(() => {
    const numeric: Record<string, number> = {};
    for (const [k, v] of Object.entries(editSubjects)) {
      if (v !== "" && !Number.isNaN(Number(v))) {
        numeric[k] = Math.min(100, Math.max(0, Number(v)));
      }
    }
    return computeAcademicResult(numeric);
  }, [editSubjects]);

  async function refreshMarks() {
    const res = await fetch("/api/reports");
    const data = await res.json();
    if (res.ok) setMarks(data.marks ?? []);
  }

  function handleDownloadTemplate() {
    if (!uploadClass) {
      toast.error("Add students to a class before downloading a CSV template.");
      return;
    }

    const rows = (
      classStudents.length > 0
        ? classStudents
        : [{ roll_no: "1", name: "Student Name", class_section: uploadClass }]
    ).map((s) => ({
      roll_no: s.roll_no,
      student_name: s.name,
      Mathematics: "",
      Science: "",
      English: "",
      "Social Studies": "",
      Hindi: "",
    }));

    const csv = Papa.unparse(rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Marks_Template_Class_${uploadClass}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Downloaded marks CSV template for Class ${uploadClass}.`);
  }

  async function submitRows(
    rows: { roll_no: string; subjects: Record<string, number> }[],
    loadingMsg: string,
    successPrefix: string,
  ): Promise<boolean> {
    if (!examName.trim()) {
      toast.error("Please enter an examination name.");
      return false;
    }
    if (!uploadClass) {
      toast.error("Please select a class.");
      return false;
    }

    setUploading(true);
    const toastId = toast.loading(loadingMsg);
    try {
      const res = await fetch("/api/reports/upload-csv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          exam_name: examName.trim(),
          class_section: uploadClass,
          rows,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to save marks.", { id: toastId });
        return false;
      }

      await refreshMarks();
      setExamFilter(examName.trim());
      if (role === "admin") setClassFilter(uploadClass);
      setPage(1);

      const skippedNote = data.unmatched_rolls?.length
        ? ` (Skipped unmatched rolls: ${data.unmatched_rolls.join(", ")})`
        : "";

      toast.success(
        `${successPrefix}: saved ${data.saved_count} report card(s) with grades & attendance %.${skippedNote}`,
        { id: toastId },
      );
      return true;
    } catch {
      toast.error("Network error uploading marks.", { id: toastId });
      return false;
    } finally {
      setUploading(false);
    }
  }

  function processCsvFile(file: File | null) {
    if (!file) return;

    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        const parsedRows: {
          roll_no: string;
          subjects: Record<string, number>;
        }[] = [];

        for (const raw of results.data) {
          const rollNo =
            raw.roll_no || raw.RollNo || raw["Roll No"] || raw.roll || "";
          if (!rollNo.trim()) continue;

          const subjects: Record<string, number> = {};
          for (const [key, val] of Object.entries(raw)) {
            const lower = key.trim().toLowerCase();
            if (
              [
                "roll_no",
                "rollno",
                "roll no",
                "roll",
                "student_name",
                "name",
                "class",
              ].includes(lower)
            ) {
              continue;
            }
            const num = Number(val);
            if (!Number.isNaN(num) && val !== "") {
              subjects[key.trim()] = Math.min(100, Math.max(0, num));
            }
          }

          if (Object.keys(subjects).length > 0) {
            parsedRows.push({ roll_no: rollNo.trim(), subjects });
          }
        }

        if (parsedRows.length === 0) {
          toast.error(
            "No valid marks found in CSV. Download the CSV template to match the required format.",
          );
          return;
        }

        const ok = await submitRows(
          parsedRows,
          `Processing ${parsedRows.length} student row(s)...`,
          "CSV marks uploaded",
        );
        if (ok) setEntryOpen(false);
      },
      error: () => {
        toast.error("Could not parse the selected CSV file.");
      },
    });
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!manualRollNo) {
      toast.error("Select a student to enter marks.");
      return;
    }

    const subjects: Record<string, number> = {};
    for (const [subj, val] of Object.entries(manualSubjects)) {
      if (val !== "" && !Number.isNaN(Number(val))) {
        subjects[subj] = Math.min(100, Math.max(0, Number(val)));
      }
    }

    if (Object.keys(subjects).length === 0) {
      toast.error("Enter at least one subject mark (0–100).");
      return;
    }

    const student = classStudents.find((s) => s.roll_no === manualRollNo);
    const ok = await submitRows(
      [{ roll_no: manualRollNo, subjects }],
      `Saving marks for ${student?.name || `Roll #${manualRollNo}`}...`,
      "Student marks saved",
    );
    if (ok) {
      setManualSubjects(
        Object.fromEntries(Object.keys(manualSubjects).map((k) => [k, ""])),
      );
      setManualStudentSearch("");
      setEntryOpen(false);
    }
  }

  function handleAddManualSubject() {
    const clean = newSubjectName.trim();
    if (!clean) return;
    if (clean in manualSubjects) {
      toast.error(`"${clean}" is already listed.`);
      return;
    }
    setManualSubjects((prev) => ({ ...prev, [clean]: "" }));
    setNewSubjectName("");
  }

  function openEditModal(row: ExamMarkRow) {
    setEditTarget(row);
    const map: Record<string, string> = {};
    for (const [k, v] of Object.entries(row.subjects_json || {})) {
      map[k] = String(v);
    }
    setEditSubjects(map);
    setEditNewSubject("");
  }

  function handleAddEditSubject() {
    const clean = editNewSubject.trim();
    if (!clean) return;
    if (clean in editSubjects) {
      toast.error(`"${clean}" already exists.`);
      return;
    }
    setEditSubjects((prev) => ({ ...prev, [clean]: "0" }));
    setEditNewSubject("");
  }

  async function handleSaveInlineEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget || savingEdit) return;

    const numericSubjects: Record<string, number> = {};
    for (const [k, v] of Object.entries(editSubjects)) {
      if (v !== "" && !Number.isNaN(Number(v))) {
        numericSubjects[k] = Math.min(100, Math.max(0, Number(v)));
      }
    }

    if (Object.keys(numericSubjects).length === 0) {
      toast.error("At least one subject mark is required.");
      return;
    }

    const target = editTarget;
    const preview = computeAcademicResult(numericSubjects);
    const previousMarks = marks;

    setSavingEdit(true);
    setEditTarget(null);
    setMarks((prev) =>
      prev.map((row) =>
        row.id === target.id
          ? {
              ...row,
              subjects_json: numericSubjects,
              percentage: preview.percentage,
              grade: preview.grade,
              report_pdf_url: null,
            }
          : row,
      ),
    );

    try {
      const res = await fetch("/api/reports/upload-csv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          exam_name: target.exam_name,
          class_section: target.students.class_section,
          rows: [
            {
              roll_no: target.students.roll_no,
              subjects: numericSubjects,
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMarks(previousMarks);
        toast.error(data.error || "Could not update marks.");
        return;
      }

      toast.success(
        `Updated ${target.students.name} (${preview.percentage}% · Grade ${preview.grade}).`,
      );
    } catch {
      setMarks(previousMarks);
      toast.error("Network error updating marks.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleBatchSendWhatsApp() {
    if (filtered.length === 0 || sending) return;

    const byExam = new Map<string, string[]>();
    for (const row of filtered) {
      const list = byExam.get(row.exam_name) || [];
      list.push(row.id);
      byExam.set(row.exam_name, list);
    }

    setSending(true);
    const toastId = toast.loading(
      `Generating & sending ${filtered.length} branded PDF report card(s)...`,
    );

    try {
      let totalSent = 0;
      let totalProcessed = 0;

      for (const [exam, markIds] of byExam.entries()) {
        const res = await fetch("/api/reports/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            exam_name: exam,
            class_section: classFilter,
            mark_ids: markIds,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast.error(data.error || `Batch delivery failed for ${exam}.`, {
            id: toastId,
          });
          return;
        }
        totalSent += Number(data.sent_count || 0);
        totalProcessed += Number(data.total_count || 0);
      }

      await refreshMarks();
      toast.success(
        `Generated ${totalProcessed} PDF report card(s) & dispatched ${totalSent} WhatsApp message(s).`,
        { id: toastId },
      );
    } catch {
      toast.error("Network error during batch WhatsApp delivery.", {
        id: toastId,
      });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-5 min-w-0">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="hidden sm:flex h-12 w-12 rounded-2xl clay-card items-center justify-center shrink-0">
            <Image
              src="/images/icon-3d-certificate.png"
              alt="Report cards"
              width={38}
              height={38}
              className="h-9 w-9 object-contain drop-shadow-[0_5px_6px_rgba(1,66,65,0.16)]"
            />
          </div>
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#101A1A] truncate">
              {role === "faculty"
                ? `Exam Marks · Class ${assignedClass || ""}`
                : "Auto-PDF Report Cards"}
            </h2>
            <p className="text-xs sm:text-sm text-[#556666] mt-0.5">
              {role === "faculty"
                ? "Upload class marksheets or enter scores per student. Front-office previews and dispatches official PDF report cards."
                : "Upload class marks CSV, auto-compute grades & attendance %, download branded PDFs, and deliver on WhatsApp in 1 click."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1.5 rounded-xl clay-card clay-card-hover px-3.5 py-2.5 text-xs font-semibold text-[#556666] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#016563]" />
            <span>CSV Template</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEntryMode("csv");
              setEntryOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl clay-tile px-3.5 py-2.5 text-xs font-semibold text-[#016563] cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Upload / Add Marks</span>
          </button>

          {role === "admin" && filtered.length > 0 && (
            <button
              type="button"
              disabled={sending}
              onClick={handleBatchSendWhatsApp}
              className="btn-3d-brand inline-flex items-center gap-1.5 rounded-xl disabled:opacity-50 px-4 py-2.5 text-xs font-semibold text-white cursor-pointer"
            >
              {sending ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Sending PDFs...</span>
                </>
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" />
                  <span>Send {filtered.length} on WhatsApp</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="rounded-[22px] clay-card clay-card-hover p-4 min-w-0 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#647474] truncate">
              Report Cards
            </p>
            <Image
              src="/images/icon-3d-certificate.png"
              alt="Report cards"
              width={40}
              height={40}
              className="h-9 w-9 object-contain shrink-0 -mt-1 drop-shadow-[0_6px_8px_rgba(1,66,65,0.16)]"
            />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#101A1A] font-mono tracking-tight">
            {stats.total}
          </p>
          <p className="text-[11px] text-[#5F7070] mt-2 pt-2 border-t border-[#EEF4F4] truncate">
            {examList.length - 1} exam(s) recorded
          </p>
        </div>

        <div className="rounded-[22px] clay-card clay-card-hover p-4 min-w-0 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#647474] truncate">
              Class Average
            </p>
            <Image
              src="/images/icon-3d-students.png"
              alt="Class average"
              width={40}
              height={40}
              className="h-9 w-9 object-contain shrink-0 -mt-1 drop-shadow-[0_6px_8px_rgba(1,66,65,0.16)]"
            />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#016563] font-mono tracking-tight">
            {stats.total > 0 ? `${stats.avgPct}%` : "—"}
          </p>
          <div className="mt-2 space-y-1.5">
            <div className="h-2 w-full rounded-full clay-inset overflow-hidden p-[1px]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#027A77] to-[#015D5B]"
                style={{ width: `${Math.min(100, stats.avgPct)}%` }}
              />
            </div>
            <p className="text-[11px] text-[#5F7070] truncate">
              Filtered students mean
            </p>
          </div>
        </div>

        <div className="rounded-[22px] clay-card clay-card-hover p-4 min-w-0 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#647474] truncate">
              Pass Rate
            </p>
            <Image
              src="/images/icon-3d-attendance.png"
              alt="Pass rate"
              width={40}
              height={40}
              className="h-9 w-9 object-contain shrink-0 -mt-1 drop-shadow-[0_6px_8px_rgba(1,66,65,0.16)]"
            />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#101A1A] font-mono tracking-tight">
            {stats.total > 0 ? `${stats.passRate}%` : "—"}
          </p>
          <div className="mt-2 space-y-1.5">
            <div className="h-2 w-full rounded-full clay-inset overflow-hidden p-[1px]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#F0C15E] to-[#D99B26]"
                style={{ width: `${Math.min(100, stats.passRate)}%` }}
              />
            </div>
            <p className="text-[11px] text-[#5F7070] truncate">
              33%+ across subjects
            </p>
          </div>
        </div>

        <div className="rounded-[22px] clay-card clay-card-hover p-4 min-w-0 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#647474] truncate">
              WhatsApp Sent
            </p>
            <Image
              src="/images/icon-3d-circulars.png"
              alt="WhatsApp delivery"
              width={40}
              height={40}
              className="h-9 w-9 object-contain shrink-0 -mt-1 drop-shadow-[0_6px_8px_rgba(1,66,65,0.16)]"
            />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-emerald-700 font-mono tracking-tight">
            {stats.sentCount}
            <span className="text-sm font-normal text-[#94A3A3]">
              /{stats.total}
            </span>
          </p>
          <div className="mt-2 space-y-1.5">
            <div className="h-2 w-full rounded-full clay-inset overflow-hidden p-[1px]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-600"
                style={{ width: `${stats.sentPct}%` }}
              />
            </div>
            <p className="text-[11px] text-[#5F7070] truncate">
              Branded PDFs delivered
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-[24px] clay-card overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#EEF3F3] flex flex-col gap-3">
          <div className="flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="h-4 w-4 text-[#839494] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                placeholder="Search student, roll no, grade, or exam..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-xl bg-[#F4F7F7] focus:bg-white border border-transparent focus:border-[#016563] pl-10 pr-4 py-2.5 text-sm text-[#101A1A] placeholder:text-[#839494] focus:outline-none focus:ring-3 focus:ring-[#016563]/12 transition"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {role === "admin" && (
                <select
                  value={classFilter}
                  onChange={(e) => {
                    setClassFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filter by class"
                  className="rounded-xl clay-tile px-3 py-2 text-xs font-semibold text-[#101A1A] focus:outline-none cursor-pointer"
                >
                  <option value="ALL">All Classes</option>
                  {sortedClasses.map((c) => (
                    <option key={c} value={c}>
                      Class {c}
                    </option>
                  ))}
                </select>
              )}

              <select
                value={examFilter}
                onChange={(e) => {
                  setExamFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by examination"
                className="rounded-xl clay-tile px-3 py-2 text-xs font-semibold text-[#101A1A] focus:outline-none cursor-pointer"
              >
                {examList.map((ex) => (
                  <option key={ex} value={ex}>
                    {ex === "ALL" ? "All Examinations" : ex}
                  </option>
                ))}
              </select>

              <div className="flex flex-wrap items-center gap-1 rounded-xl clay-inset p-1">
                {(
                  [
                    { key: "ALL", label: "All" },
                    { key: "READY", label: "Pending WA" },
                    { key: "SENT", label: "Sent" },
                    { key: "FAIL", label: "Grade E" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setStatusFilter(item.key);
                      setPage(1);
                    }}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      statusFilter === item.key
                        ? "clay-pill-brand text-white"
                        : "text-[#556666] hover:text-[#101A1A]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center flex flex-col items-center gap-3">
            <Image
              src="/images/icon-3d-certificate.png"
              alt="No report cards"
              width={52}
              height={52}
              className="h-13 w-13 object-contain opacity-90 drop-shadow-[0_6px_8px_rgba(1,66,65,0.16)]"
            />
            <div>
              <p className="text-sm font-bold text-[#101A1A]">
                {marks.length === 0
                  ? "No exam marks uploaded yet"
                  : "No report cards match your filters"}
              </p>
              <p className="text-xs text-[#647474] mt-1 max-w-sm">
                {marks.length === 0
                  ? "Upload a class marks CSV or enter scores manually to auto-generate branded PDF report cards."
                  : "Try clearing your search query, class filter, exam filter, or status filter."}
              </p>
            </div>
            {marks.length === 0 && (
              <button
                type="button"
                onClick={() => {
                  setEntryMode("csv");
                  setEntryOpen(true);
                }}
                className="mt-1 btn-3d-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Upload className="h-4 w-4" />
                Upload or Enter Marks
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F6F9F9] text-[11px] font-semibold uppercase tracking-wider text-[#647474]">
                  <tr>
                    <th className="px-5 py-3.5">Student</th>
                    <th className="px-4 py-3.5">Examination</th>
                    <th className="px-4 py-3.5">Subject Scores</th>
                    <th className="px-4 py-3.5 text-right">Score</th>
                    <th className="px-4 py-3.5">Grade</th>
                    <th className="px-4 py-3.5">WhatsApp</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF3F3]">
                  {paginated.map((row) => (
                    <tr
                      key={row.id}
                      className="hover:bg-[#F7FBFB] transition-colors"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <span className="h-8 w-8 rounded-full clay-tile text-[#016563] text-xs font-bold flex items-center justify-center shrink-0">
                            {getInitials(row.students.name)}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-[#101A1A] truncate">
                              {row.students.name}
                            </p>
                            <p className="text-[11px] text-[#647474]">
                              Class {row.students.class_section} · Roll #
                              {row.students.roll_no}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="font-medium text-[#101A1A] truncate max-w-[180px]">
                          {row.exam_name}
                        </p>
                        {row.attendance_pct !== null && (
                          <p className="text-[11px] text-[#7C8C8C] font-mono">
                            Attendance: {row.attendance_pct}%
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap gap-1 max-w-[260px]">
                          {Object.entries(row.subjects_json || {}).map(
                            ([sub, val]) => (
                              <span
                                key={sub}
                                className="rounded-lg bg-[#F3F7F7] px-2 py-0.5 text-[11px] text-[#3E4E4E]"
                              >
                                {sub.slice(0, 4)}:{" "}
                                <strong className="font-mono text-[#101A1A]">
                                  {val}
                                </strong>
                              </span>
                            ),
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        <p className="font-mono font-bold text-[#101A1A]">
                          {row.percentage}%
                        </p>
                        <div className="mt-1 ml-auto h-2 w-16 rounded-full clay-inset overflow-hidden p-[1px]">
                          <div
                            className={`h-full rounded-full ${
                              row.grade === "E"
                                ? "bg-rose-500"
                                : "bg-gradient-to-r from-[#027A77] to-[#015D5B]"
                            }`}
                            style={{
                              width: `${Math.min(100, Number(row.percentage))}%`,
                            }}
                          />
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-lg px-2.5 py-1 text-xs font-bold font-mono ${
                            row.grade === "E"
                              ? "bg-rose-50 text-rose-700"
                              : "bg-[#E7F3F2] text-[#016563]"
                          }`}
                        >
                          {row.grade}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        {row.wa_sent ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#E7F3F2] px-2.5 py-1 text-xs font-semibold text-[#016563]">
                            <CheckCircle2 className="h-3 w-3" />
                            Sent
                          </span>
                        ) : (
                          <span className="rounded-full bg-[#F3F7F7] px-2.5 py-1 text-xs font-medium text-[#7C8C8C]">
                            Ready
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <a
                            href={`/api/reports/${row.id}/pdf`}
                            className="inline-flex items-center gap-1 rounded-xl clay-tile px-3 py-1.5 text-xs font-semibold text-[#016563]"
                          >
                            <Download className="h-3.5 w-3.5" />
                            PDF
                          </a>
                          <button
                            type="button"
                            onClick={() => openEditModal(row)}
                            title="Edit subject marks"
                            className="inline-flex items-center justify-center rounded-xl clay-tile p-2 text-[#556666] hover:text-[#016563] cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="lg:hidden divide-y divide-[#EEF3F3]">
              {paginated.map((row) => (
                <div key={row.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="h-9 w-9 rounded-full clay-tile text-[#016563] text-xs font-bold flex items-center justify-center shrink-0">
                        {getInitials(row.students.name)}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#101A1A] truncate">
                          {row.students.name}
                        </p>
                        <p className="text-xs text-[#647474] truncate">
                          Class {row.students.class_section} · Roll #
                          {row.students.roll_no} · {row.exam_name}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-bold font-mono ${
                        row.grade === "E"
                          ? "bg-rose-50 text-rose-700"
                          : "bg-[#E7F3F2] text-[#016563]"
                      }`}
                    >
                      {row.percentage}% · {row.grade}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(row.subjects_json || {}).map(
                      ([sub, val]) => (
                        <span
                          key={sub}
                          className="rounded-lg bg-[#F4F8F8] px-2 py-1 text-[11px] text-[#3E4E4E]"
                        >
                          {sub}:{" "}
                          <strong className="font-mono text-[#101A1A]">
                            {val}
                          </strong>
                        </span>
                      ),
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    {row.wa_sent ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#E7F3F2] px-2.5 py-1 text-[11px] font-semibold text-[#016563]">
                        <CheckCircle2 className="h-3 w-3" />
                        Sent on WhatsApp
                      </span>
                    ) : (
                      <span className="text-xs text-[#7C8C8C]">
                        PDF ready to download
                      </span>
                    )}

                    <div className="flex items-center gap-2">
                      <a
                        href={`/api/reports/${row.id}/pdf`}
                        className="inline-flex items-center gap-1 rounded-xl clay-tile px-3 py-1.5 text-xs font-semibold text-[#016563]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        PDF
                      </a>
                      <button
                        type="button"
                        onClick={() => openEditModal(row)}
                        className="inline-flex items-center gap-1 rounded-xl clay-tile px-3 py-1.5 text-xs font-semibold text-[#556666] cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {filtered.length > PAGE_SIZE && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-t border-[#EEF3F3] bg-[#FAFDFD]">
                <p className="text-xs text-[#556666] tabular-nums">
                  Showing{" "}
                  <strong className="text-[#101A1A]">{rangeStart}</strong>–
                  <strong className="text-[#101A1A]">{rangeEnd}</strong> of{" "}
                  <strong className="text-[#101A1A]">{filtered.length}</strong>{" "}
                  report cards
                </p>

                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage(safePage - 1)}
                    className="inline-flex items-center gap-1 rounded-xl clay-tile disabled:opacity-45 px-3 py-1.5 text-xs font-semibold text-[#3E4E4E] cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </button>

                  <span className="px-2.5 text-xs font-mono font-semibold text-[#101A1A] tabular-nums">
                    {safePage} / {totalPages}
                  </span>

                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage(safePage + 1)}
                    className="inline-flex items-center gap-1 rounded-xl clay-tile disabled:opacity-45 px-3 py-1.5 text-xs font-semibold text-[#3E4E4E] cursor-pointer disabled:cursor-not-allowed"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {entryOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="upload-marks-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#101A1A]/50"
          onClick={() => setEntryOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[580px] max-h-[90vh] flex flex-col rounded-[26px] bg-white border border-[#DCE4E4] card-3d overflow-hidden"
          >
            <div className="px-6 py-5 border-b border-[#EDF2F2] bg-[#FAFDFD] flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="h-10 w-10 rounded-2xl clay-tile text-[#016563] flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="upload-marks-title"
                    className="text-base font-bold text-[#101A1A]"
                  >
                    Upload or Enter Exam Marks
                  </h3>
                  <p className="text-xs text-[#647474] mt-0.5 truncate">
                    Grades, percentages &amp; attendance % calculate
                    automatically.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEntryOpen(false)}
                aria-label="Close modal"
                className="h-9 w-9 rounded-full clay-tile text-[#556666] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto">
              <div className="grid grid-cols-2 rounded-xl clay-inset p-1">
                <button
                  type="button"
                  onClick={() => setEntryMode("csv")}
                  className={`rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
                    entryMode === "csv"
                      ? "bg-white text-[#016563] shadow-2xs"
                      : "text-[#556666]"
                  }`}
                >
                  Bulk CSV Upload
                </button>
                <button
                  type="button"
                  onClick={() => setEntryMode("manual")}
                  className={`rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
                    entryMode === "manual"
                      ? "bg-white text-[#016563] shadow-2xs"
                      : "text-[#556666]"
                  }`}
                >
                  Single Student Entry
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                    Examination Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    required
                    value={examName}
                    onChange={(e) => setExamName(e.target.value)}
                    placeholder="e.g. Mid-Term Examination 2026"
                    className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm text-[#101A1A] focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                    Class <span className="text-rose-500">*</span>
                  </label>
                  {role === "faculty" && assignedClass ? (
                    <input
                      disabled
                      value={`Class ${assignedClass}`}
                      className="w-full rounded-xl border border-[#E4EBEB] bg-[#F4F7F7] px-3.5 py-2.5 text-sm font-semibold text-[#556666]"
                    />
                  ) : (
                    <select
                      value={uploadClass}
                      onChange={(e) => {
                        setUploadClass(e.target.value);
                        setManualStudentSearch("");
                      }}
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#101A1A] focus:border-[#016563] focus:outline-none"
                    >
                      {sortedClasses.length === 0 ? (
                        <option value="">No classes</option>
                      ) : (
                        sortedClasses.map((c) => (
                          <option key={c} value={c}>
                            Class {c}
                          </option>
                        ))
                      )}
                    </select>
                  )}
                </div>
              </div>

              {entryMode === "csv" ? (
                <div className="space-y-4">
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                      processCsvFile(e.dataTransfer.files?.[0] ?? null);
                    }}
                    className={`rounded-2xl border-2 border-dashed p-6 text-center transition ${
                      isDragging
                        ? "border-[#016563] bg-[#E7F3F2]/70"
                        : "border-[#CBD6D6] bg-[#F7FAFA] hover:border-[#016563]/60"
                    }`}
                  >
                    <input
                      ref={csvInputRef}
                      type="file"
                      accept=".csv"
                      disabled={uploading}
                      onChange={(e) => {
                        processCsvFile(e.target.files?.[0] ?? null);
                        e.target.value = "";
                      }}
                      className="hidden"
                    />
                    <div className="mx-auto h-11 w-11 rounded-2xl bg-white text-[#016563] flex items-center justify-center shadow-xs mb-3">
                      {uploading ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <Upload className="h-5 w-5" />
                      )}
                    </div>
                    <p className="text-sm font-bold text-[#101A1A]">
                      {uploading
                        ? "Importing & calculating grades..."
                        : "Click or drop class marks CSV here"}
                    </p>
                    <p className="text-xs text-[#647474] mt-1">
                      Required column:{" "}
                      <code className="font-mono">roll_no</code> + one column
                      per subject (0–100)
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        disabled={uploading}
                        onClick={() => csvInputRef.current?.click()}
                        className="btn-3d-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        Choose CSV File
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadTemplate}
                        className="inline-flex items-center gap-1.5 rounded-xl clay-tile px-3.5 py-2 text-xs font-semibold text-[#556666] cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5 text-[#016563]" />
                        Download Template ({uploadClass || "Class"})
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleManualSubmit} className="space-y-4">
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-[#3E4E4E]">
                      Select Student · Class {uploadClass || "—"}{" "}
                      <span className="text-rose-500">*</span>
                    </label>

                    <div className="relative">
                      <Search className="h-3.5 w-3.5 text-[#839494] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={manualStudentSearch}
                        onChange={(e) => setManualStudentSearch(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            if (filteredManualStudents.length === 1) {
                              setManualRollNo(
                                filteredManualStudents[0].roll_no,
                              );
                            }
                          }
                        }}
                        placeholder="Search by student name or roll no..."
                        className="w-full rounded-xl border border-[#CBD6D6] bg-white pl-8 pr-8 py-2 text-xs text-[#101A1A] placeholder:text-[#8E9E9E] focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14"
                      />
                      {manualStudentSearch && (
                        <button
                          type="button"
                          onClick={() => setManualStudentSearch("")}
                          aria-label="Clear student search"
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#839494] hover:text-[#101A1A] cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {selectedManualStudent && (
                      <div className="flex items-center justify-between gap-2 rounded-xl bg-[#E7F3F2] border border-[#BBDAD8] px-3 py-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="h-7 w-7 rounded-full bg-[#016563] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                            {getInitials(selectedManualStudent.name)}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#014645] truncate">
                              {selectedManualStudent.name}
                            </p>
                            <p className="text-[11px] text-[#016563] font-mono">
                              Class {selectedManualStudent.class_section} · Roll
                              #{selectedManualStudent.roll_no}
                            </p>
                          </div>
                        </div>
                        {existingRollSetForExam.has(
                          selectedManualStudent.roll_no,
                        ) && (
                          <span className="rounded-md bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-[#9A6700] shrink-0">
                            Will Update
                          </span>
                        )}
                      </div>
                    )}

                    <div className="rounded-xl border border-[#DCE5E5] bg-[#FAFDFD] overflow-hidden">
                      <div className="px-3 py-1.5 border-b border-[#EBF1F1] flex items-center justify-between text-[11px] text-[#647474]">
                        <span>
                          {filteredManualStudents.length} student(s) in Class{" "}
                          {uploadClass || "—"}
                        </span>
                        {filteredManualStudents.length > 40 && (
                          <span className="text-[#016563] font-medium">
                            Showing first 40
                          </span>
                        )}
                      </div>
                      <div className="max-h-36 overflow-y-auto divide-y divide-[#EEF3F3]">
                        {filteredManualStudents.length === 0 ? (
                          <p className="px-3 py-5 text-center text-xs text-[#7C8C8C]">
                            {classStudents.length === 0
                              ? `No students registered in Class ${uploadClass}.`
                              : "No matching students found."}
                          </p>
                        ) : (
                          filteredManualStudents.slice(0, 40).map((s) => {
                            const isSelected = s.roll_no === manualRollNo;
                            const hasExisting = existingRollSetForExam.has(
                              s.roll_no,
                            );
                            return (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => setManualRollNo(s.roll_no)}
                                className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left transition-colors cursor-pointer ${
                                  isSelected
                                    ? "bg-[#E7F3F2] text-[#014C4A]"
                                    : "bg-white hover:bg-[#F3F8F8] text-[#101A1A]"
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    className={`h-6 w-6 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${
                                      isSelected
                                        ? "bg-[#016563] text-white"
                                        : "bg-[#EEF4F4] text-[#016563]"
                                    }`}
                                  >
                                    {getInitials(s.name)}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold truncate">
                                      <span className="font-mono text-[11px] text-[#647474] mr-1.5">
                                        #{s.roll_no}
                                      </span>
                                      {s.name}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {hasExisting && (
                                    <span className="rounded-md bg-[#FEF5E2] px-1.5 py-0.5 text-[10px] font-semibold text-[#9A6700]">
                                      Entered
                                    </span>
                                  )}
                                  {isSelected && (
                                    <Check className="h-3.5 w-3.5 text-[#016563]" />
                                  )}
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#3E4E4E]">
                        Subject Marks (out of 100)
                      </span>
                      {liveManualPreview.totalMax > 0 && (
                        <span className="rounded-lg bg-[#E7F3F2] px-2.5 py-0.5 text-xs font-bold font-mono text-[#016563]">
                          {liveManualPreview.percentage}% · Grade{" "}
                          {liveManualPreview.grade}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {Object.entries(manualSubjects).map(([subj, val]) => (
                        <div
                          key={subj}
                          className="flex items-center justify-between gap-2 rounded-xl clay-tile px-3 py-2"
                        >
                          <label className="text-xs font-semibold text-[#101A1A] truncate">
                            {subj}
                          </label>
                          <input
                            type="number"
                            min="0"
                            max="100"
                            placeholder="0–100"
                            value={val}
                            onChange={(e) =>
                              setManualSubjects((prev) => ({
                                ...prev,
                                [subj]: e.target.value,
                              }))
                            }
                            className="w-20 rounded-lg border border-[#CBD6D6] bg-white px-2.5 py-1 text-xs font-mono font-bold text-right text-[#101A1A] focus:border-[#016563] focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <input
                        placeholder="Add another subject (e.g. Computer)"
                        value={newSubjectName}
                        onChange={(e) => setNewSubjectName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddManualSubject();
                          }
                        }}
                        className="flex-1 rounded-xl border border-[#CBD6D6] bg-white px-3 py-2 text-xs text-[#101A1A] focus:border-[#016563] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleAddManualSubject}
                        className="inline-flex items-center gap-1 rounded-xl clay-tile px-3 py-2 text-xs font-semibold text-[#016563] cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add
                      </button>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#EDF2F2] flex items-center justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={() => setEntryOpen(false)}
                      className="rounded-xl bg-white hover:bg-[#EFF4F4] border border-[#DCE4E4] px-4 py-2.5 text-xs font-semibold text-[#556666] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={uploading || !manualRollNo}
                      className="btn-3d-brand inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                    >
                      {uploading && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      {uploading ? "Saving..." : "Save Report Card"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {editTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-marks-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#101A1A]/50"
          onClick={() => setEditTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[480px] max-h-[90vh] flex flex-col rounded-[26px] bg-white border border-[#DCE4E4] card-3d overflow-hidden"
          >
            <div className="px-6 py-5 border-b border-[#EDF2F2] bg-[#FAFDFD] flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="h-10 w-10 rounded-2xl clay-tile text-[#016563] flex items-center justify-center shrink-0">
                  <Pencil className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="edit-marks-title"
                    className="text-base font-bold text-[#101A1A]"
                  >
                    Edit Subject Marks
                  </h3>
                  <p className="text-xs text-[#647474] mt-0.5 truncate">
                    {editTarget.students.name} (Class{" "}
                    {editTarget.students.class_section}) ·{" "}
                    {editTarget.exam_name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                aria-label="Close modal"
                className="h-9 w-9 rounded-full clay-tile text-[#556666] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveInlineEdit}
              className="flex flex-col min-h-0"
            >
              <div className="p-6 space-y-4 overflow-y-auto">
                <div className="grid grid-cols-3 gap-2 rounded-2xl clay-inset p-3 text-center">
                  <div>
                    <p className="text-[10px] text-[#7C8C8C]">Total</p>
                    <p className="text-sm font-mono font-bold text-[#101A1A]">
                      {liveEditPreview.totalObtained}/{liveEditPreview.totalMax}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-[#7C8C8C]">Percentage</p>
                    <p className="text-sm font-mono font-bold text-[#016563]">
                      {liveEditPreview.percentage}%
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-[#7C8C8C]">Grade</p>
                    <p
                      className={`text-sm font-mono font-bold ${
                        liveEditPreview.grade === "E"
                          ? "text-rose-600"
                          : "text-[#016563]"
                      }`}
                    >
                      {liveEditPreview.grade}
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {Object.entries(editSubjects).map(([subject, val]) => (
                    <div
                      key={subject}
                      className="flex items-center justify-between gap-2.5 rounded-xl clay-tile px-3.5 py-2"
                    >
                      <label className="text-xs font-semibold text-[#101A1A] truncate flex-1">
                        {subject}
                      </label>
                      <input
                        type="number"
                        required
                        min="0"
                        max="100"
                        value={val}
                        onChange={(e) =>
                          setEditSubjects({
                            ...editSubjects,
                            [subject]: e.target.value,
                          })
                        }
                        className="w-20 rounded-lg border border-[#CBD6D6] bg-white px-2.5 py-1.5 text-xs font-mono font-bold text-right text-[#101A1A] focus:border-[#016563] focus:outline-none"
                      />
                      {Object.keys(editSubjects).length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setEditSubjects((prev) => {
                              const next = { ...prev };
                              delete next[subject];
                              return next;
                            })
                          }
                          aria-label={`Remove ${subject}`}
                          className="p-1 text-[#839494] hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    placeholder="Add subject (e.g. Sanskrit)"
                    value={editNewSubject}
                    onChange={(e) => setEditNewSubject(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddEditSubject();
                      }
                    }}
                    className="flex-1 rounded-xl border border-[#CBD6D6] bg-white px-3 py-2 text-xs text-[#101A1A] focus:border-[#016563] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddEditSubject}
                    className="inline-flex items-center gap-1 rounded-xl clay-tile px-3 py-2 text-xs font-semibold text-[#016563] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>
              </div>

              <div className="px-6 py-4 border-t border-[#EDF2F2] bg-[#FAFDFD] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="rounded-xl bg-white hover:bg-[#EFF4F4] border border-[#DCE4E4] px-4 py-2.5 text-xs font-semibold text-[#556666] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="btn-3d-brand inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-60 cursor-pointer"
                >
                  {savingEdit && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  {savingEdit ? "Saving..." : "Save & Recalculate"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
