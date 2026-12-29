"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Papa from "papaparse";
import {
  Bus,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  Droplets,
  Eye,
  Loader2,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  Upload,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { Student } from "@/types/database";

const PAGE_SIZE = 25;
const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"];
const GENDERS = ["Male", "Female", "Other"] as const;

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
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

interface StudentFormState {
  admission_no: string;
  roll_no: string;
  name: string;
  class_section: string;
  date_of_birth: string;
  gender: "" | "Male" | "Female" | "Other";
  blood_group: string;
  admission_date: string;
  parent_name: string;
  parent_whatsapp: string;
  address: string;
  uses_bus: boolean;
}

function getEmptyForm(defaultClass = ""): StudentFormState {
  return {
    admission_no: "",
    roll_no: "",
    name: "",
    class_section: defaultClass,
    date_of_birth: "",
    gender: "",
    blood_group: "",
    admission_date: toLocalIsoDate(new Date()),
    parent_name: "",
    parent_whatsapp: "",
    address: "",
    uses_bus: false,
  };
}

export function StudentsManager({
  initialStudents,
  configuredClasses = [],
}: {
  initialStudents: Student[];
  configuredClasses?: string[];
}) {
  const [students, setStudents] = useState<Student[]>(initialStudents);
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("ALL");
  const [busOnly, setBusOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [form, setForm] = useState<StudentFormState>(() =>
    getEmptyForm(configuredClasses[0] || ""),
  );
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [viewTarget, setViewTarget] = useState<Student | null>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setFormOpen(false);
        setViewTarget(null);
        setConfirmDelete(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const allClassOptions = useMemo(() => {
    const set = new Set<string>(configuredClasses);
    for (const s of students) set.add(s.class_section);
    return Array.from(set).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true }),
    );
  }, [configuredClasses, students]);

  const stats = useMemo(() => {
    const uniqueClasses = new Set(students.map((s) => s.class_section)).size;
    const busCount = students.filter((s) => s.uses_bus).length;
    const withAdmNo = students.filter((s) => Boolean(s.admission_no)).length;
    const admPct =
      students.length > 0 ? Math.round((withAdmNo / students.length) * 100) : 0;
    const busPct =
      students.length > 0 ? Math.round((busCount / students.length) * 100) : 0;
    return {
      total: students.length,
      classes: uniqueClasses,
      busCount,
      busPct,
      withAdmNo,
      admPct,
    };
  }, [students]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => {
        if (classFilter !== "ALL" && s.class_section !== classFilter)
          return false;
        if (busOnly && !s.uses_bus) return false;
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          (s.admission_no || "").toLowerCase().includes(q) ||
          s.roll_no.toLowerCase().includes(q) ||
          s.class_section.toLowerCase().includes(q) ||
          s.parent_name.toLowerCase().includes(q) ||
          s.parent_whatsapp.includes(q)
        );
      })
      .sort((a, b) => {
        const clsCmp = a.class_section.localeCompare(
          b.class_section,
          undefined,
          { numeric: true },
        );
        if (clsCmp !== 0) return clsCmp;
        return a.roll_no.localeCompare(b.roll_no, undefined, { numeric: true });
      });
  }, [students, search, classFilter, busOnly]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage],
  );
  const rangeStart = filtered.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(safePage * PAGE_SIZE, filtered.length);

  async function refreshList() {
    const res = await fetch("/api/students");
    const data = await res.json();
    if (res.ok) {
      const next: Student[] = data.students ?? [];
      setStudents(next);
      setViewTarget((prev) =>
        prev ? (next.find((s) => s.id === prev.id) ?? null) : null,
      );
    }
  }

  function openAddModal() {
    setEditingStudent(null);
    setConfirmDelete(false);
    setForm(
      getEmptyForm(
        classFilter !== "ALL" ? classFilter : allClassOptions[0] || "",
      ),
    );
    setFormOpen(true);
  }

  function openEditModal(student: Student) {
    setViewTarget(null);
    setEditingStudent(student);
    setConfirmDelete(false);
    setForm({
      admission_no: student.admission_no || "",
      roll_no: student.roll_no,
      name: student.name,
      class_section: student.class_section,
      date_of_birth: student.date_of_birth || "",
      gender: (student.gender as StudentFormState["gender"]) || "",
      blood_group: student.blood_group || "",
      admission_date: student.admission_date || toLocalIsoDate(new Date()),
      parent_name: student.parent_name,
      parent_whatsapp: student.parent_whatsapp,
      address: student.address || "",
      uses_bus: Boolean(student.uses_bus),
    });
    setFormOpen(true);
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;

    const payload = {
      admission_no: form.admission_no.trim() || null,
      roll_no: form.roll_no.trim(),
      name: form.name.trim(),
      class_section: form.class_section.trim(),
      date_of_birth: form.date_of_birth || null,
      gender: (form.gender || null) as Student["gender"],
      blood_group: form.blood_group || null,
      admission_date: form.admission_date || null,
      parent_name: form.parent_name.trim(),
      parent_whatsapp: form.parent_whatsapp.trim(),
      address: form.address.trim() || null,
      uses_bus: form.uses_bus,
    };

    if (editingStudent) {
      const target = editingStudent;
      const previousStudents = students;
      const optimisticRow: Student = {
        ...target,
        ...payload,
      };

      setBusy(true);
      setFormOpen(false);
      setEditingStudent(null);
      setConfirmDelete(false);
      setStudents((prev) =>
        prev.map((row) => (row.id === target.id ? optimisticRow : row)),
      );

      try {
        const res = await fetch(`/api/students/${target.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          setStudents(previousStudents);
          toast.error(data.error || "Failed to update student details.");
          return;
        }

        if (data.student) {
          const updated = data.student as Student;
          setStudents((prev) =>
            prev.map((row) => (row.id === target.id ? updated : row)),
          );
        }
        toast.success(`Updated ${payload.name}'s profile.`);
      } catch {
        setStudents(previousStudents);
        toast.error("Network error while updating student.");
      } finally {
        setBusy(false);
      }
      return;
    }

    setBusy(true);
    const toastId = toast.loading(`Enrolling ${payload.name}...`);

    try {
      const res = await fetch("/api/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to save student details.", {
          id: toastId,
        });
        return;
      }

      const created: Student | undefined = data.students?.[0];
      if (created) {
        setStudents((prev) => [...prev, created]);
      } else {
        await refreshList();
      }

      setFormOpen(false);
      toast.success(
        `Added ${payload.name}${created?.admission_no ? ` (${created.admission_no})` : ""}.`,
        { id: toastId },
      );
    } catch {
      toast.error("Network error while saving student.", { id: toastId });
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteStudent(student: Student) {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    if (busy) return;

    const previousStudents = students;
    setBusy(true);
    setFormOpen(false);
    setEditingStudent(null);
    setConfirmDelete(false);
    setViewTarget((prev) => (prev?.id === student.id ? null : prev));
    setStudents((prev) => prev.filter((row) => row.id !== student.id));

    try {
      const res = await fetch(`/api/students/${student.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setStudents(previousStudents);
        toast.error(data.error || "Could not remove student.");
        return;
      }

      toast.success(`${student.name} removed from student directory.`);
    } catch {
      setStudents(previousStudents);
      toast.error("Network error removing student.");
    } finally {
      setBusy(false);
    }
  }

  function handleDownloadCsvTemplate() {
    const csv = Papa.unparse([
      {
        admission_no: "ADM-2026-0011",
        roll_no: "11",
        name: "Student Full Name",
        class_section: allClassOptions[0] || "7A",
        date_of_birth: "2014-05-18",
        gender: "Female",
        blood_group: "O+",
        admission_date: toLocalIsoDate(new Date()),
        parent_name: "Parent Full Name",
        parent_whatsapp: "9876543210",
        address: "House 14, Sector 8",
        uses_bus: "false",
      },
    ]);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "Students_Import_Template.csv";
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Downloaded updated CSV import template.");
  }

  function handleCsvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        const mapped = results.data
          .map((row) => {
            const rawGender = (row.gender || row.Gender || "").trim();
            const normalizedGender =
              rawGender === "Male" ||
              rawGender === "Female" ||
              rawGender === "Other"
                ? rawGender
                : undefined;

            return {
              admission_no:
                (
                  row.admission_no ||
                  row["Admission No"] ||
                  row.AdmNo ||
                  ""
                ).trim() || undefined,
              roll_no: (
                row.roll_no ||
                row.RollNo ||
                row["Roll No"] ||
                ""
              ).trim(),
              name: (row.name || row.Name || row["Student Name"] || "").trim(),
              class_section: (
                row.class_section ||
                row.Class ||
                row["Class"] ||
                ""
              ).trim(),
              date_of_birth:
                (
                  row.date_of_birth ||
                  row.DOB ||
                  row["Date of Birth"] ||
                  ""
                ).trim() || undefined,
              gender: normalizedGender,
              blood_group:
                (row.blood_group || row["Blood Group"] || "").trim() ||
                undefined,
              admission_date:
                (row.admission_date || row["Admission Date"] || "").trim() ||
                undefined,
              parent_name: (
                row.parent_name ||
                row.Parent ||
                row["Parent Name"] ||
                ""
              ).trim(),
              parent_whatsapp: (
                row.parent_whatsapp ||
                row.WhatsApp ||
                row["Parent WhatsApp"] ||
                ""
              ).trim(),
              address: (row.address || row.Address || "").trim() || undefined,
              uses_bus: ["true", "yes", "1"].includes(
                String(row.uses_bus || row.Bus || "")
                  .trim()
                  .toLowerCase(),
              ),
            };
          })
          .filter(
            (r) =>
              r.roll_no &&
              r.name &&
              r.class_section &&
              r.parent_name &&
              r.parent_whatsapp,
          );

        if (mapped.length === 0) {
          toast.error(
            "No valid rows found. Required columns: roll_no, name, class_section, parent_name, parent_whatsapp.",
          );
          return;
        }

        setBusy(true);
        const toastId = toast.loading(
          `Importing ${mapped.length} student(s)...`,
        );
        try {
          const res = await fetch("/api/students", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ students: mapped }),
          });
          const data = await res.json();
          if (!res.ok) {
            toast.error(data.error || "CSV import failed.", { id: toastId });
            return;
          }
          await refreshList();
          setPage(1);
          toast.success(`Imported ${data.inserted} student record(s).`, {
            id: toastId,
          });
        } catch {
          toast.error("Network error during CSV import.", { id: toastId });
        } finally {
          setBusy(false);
        }
      },
      error: () => {
        toast.error("Could not parse the selected CSV file.");
      },
    });

    e.target.value = "";
  }

  return (
    <div className="space-y-5 min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="hidden sm:flex h-12 w-12 rounded-2xl clay-card items-center justify-center shrink-0">
            <Image
              src="/images/icon-3d-students.png"
              alt="Student directory"
              width={38}
              height={38}
              className="h-9 w-9 object-contain drop-shadow-[0_5px_6px_rgba(1,66,65,0.16)]"
            />
          </div>
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#101A1A] truncate">
              Student Directory
            </h2>
            <p className="text-xs sm:text-sm text-[#556666] mt-0.5">
              Complete admission records, roll numbers, guardian contacts &amp;
              transport status synced across all modules.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadCsvTemplate}
            className="inline-flex items-center gap-1.5 rounded-xl clay-card clay-card-hover px-3.5 py-2.5 text-xs font-semibold text-[#556666] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#016563]" />
            <span className="hidden sm:inline">CSV Template</span>
            <span className="sm:hidden">Template</span>
          </button>

          <label className="inline-flex items-center gap-1.5 rounded-xl clay-tile px-3.5 py-2.5 text-xs font-semibold text-[#016563] cursor-pointer">
            <Upload className="h-3.5 w-3.5" />
            <span>Import CSV</span>
            <input
              type="file"
              accept=".csv"
              disabled={busy}
              onChange={handleCsvUpload}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={openAddModal}
            className="btn-3d-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Add Student</span>
          </button>
        </div>
      </div>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="rounded-[22px] clay-card clay-card-hover p-4 min-w-0 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#647474] truncate">
              Total Students
            </p>
            <Image
              src="/images/icon-3d-students.png"
              alt="Total students"
              width={40}
              height={40}
              className="h-9 w-9 object-contain shrink-0 -mt-1 drop-shadow-[0_6px_8px_rgba(1,66,65,0.16)]"
            />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#101A1A] font-mono tracking-tight">
            {stats.total}
          </p>
          <p className="text-[11px] text-[#5F7070] mt-2 pt-2 border-t border-[#EEF4F4] truncate">
            Active school roster
          </p>
        </div>

        <div className="rounded-[22px] clay-card clay-card-hover p-4 min-w-0 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#647474] truncate">
              Admission IDs
            </p>
            <Image
              src="/images/icon-3d-certificate.png"
              alt="Admission IDs"
              width={40}
              height={40}
              className="h-9 w-9 object-contain shrink-0 -mt-1 drop-shadow-[0_6px_8px_rgba(1,66,65,0.16)]"
            />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#016563] font-mono tracking-tight">
            {stats.withAdmNo}
            <span className="text-sm font-normal text-[#94A3A3]">
              /{stats.total}
            </span>
          </p>
          <div className="mt-2 space-y-1.5">
            <div className="h-2 w-full rounded-full clay-inset overflow-hidden p-[1px]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#027A77] to-[#015D5B]"
                style={{ width: `${stats.admPct}%` }}
              />
            </div>
            <p className="text-[11px] text-[#5F7070] truncate">
              {stats.admPct}% assigned IDs
            </p>
          </div>
        </div>

        <div className="rounded-[22px] clay-card clay-card-hover p-4 min-w-0 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#647474] truncate">
              Active Classes
            </p>
            <Image
              src="/images/icon-3d-attendance.png"
              alt="Active classes"
              width={40}
              height={40}
              className="h-9 w-9 object-contain shrink-0 -mt-1 drop-shadow-[0_6px_8px_rgba(1,66,65,0.16)]"
            />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#101A1A] font-mono tracking-tight">
            {stats.classes}
          </p>
          <p className="text-[11px] text-[#5F7070] mt-2 pt-2 border-t border-[#EEF4F4] truncate">
            {allClassOptions.length} section(s) configured
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setBusOnly((v) => !v);
            setPage(1);
          }}
          className="group rounded-[22px] clay-card clay-card-hover p-4 min-w-0 flex flex-col justify-between text-left cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#647474] truncate">
              Bus Commuters
            </p>
            <span className="h-9 w-9 rounded-xl bg-gradient-to-b from-[#FFFBF2] to-[#FDECC4] border border-white/85 shadow-[inset_0_1px_2px_rgba(255,255,255,0.9),0_4px_8px_-4px_rgba(184,125,20,0.28)] text-[#B87D14] flex items-center justify-center shrink-0">
              <Bus className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#101A1A] font-mono tracking-tight">
            {stats.busCount}
          </p>
          <div className="mt-2 space-y-1.5">
            <div className="h-2 w-full rounded-full clay-inset overflow-hidden p-[1px]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#F0C15E] to-[#D99B26]"
                style={{ width: `${stats.busPct}%` }}
              />
            </div>
            <p className="text-[11px] text-[#5F7070] truncate">
              {busOnly
                ? "Filtering bus only"
                : `${stats.busPct}% use school bus`}
            </p>
          </div>
        </button>
      </section>

      <section className="rounded-[24px] clay-card overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#EEF3F3] flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-[#839494] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              placeholder="Search admission no, name, roll, parent, or phone..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl bg-[#F4F7F7] focus:bg-white border border-transparent focus:border-[#016563] pl-10 pr-9 py-2.5 text-sm text-[#101A1A] placeholder:text-[#839494] focus:outline-none focus:ring-3 focus:ring-[#016563]/12 transition"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setPage(1);
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#839494] hover:text-[#101A1A] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setBusOnly((v) => !v);
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                busOnly
                  ? "clay-pill-brand text-white"
                  : "clay-tile text-[#556666]"
              }`}
            >
              <Bus className="h-3.5 w-3.5" />
              Bus Only
            </button>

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
              {allClassOptions.map((c) => (
                <option key={c} value={c}>
                  Class {c}
                </option>
              ))}
            </select>

            <span className="rounded-full clay-tile px-2.5 py-1 text-[11px] font-mono font-semibold text-[#016563]">
              {filtered.length} shown
            </span>
          </div>
        </div>

        {filtered.length === 0 ? (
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
                {students.length === 0
                  ? "No students registered yet"
                  : "No students match your filters"}
              </p>
              <p className="text-xs text-[#647474] mt-1 max-w-sm">
                {students.length === 0
                  ? "Add students individually or bulk import your roster via CSV."
                  : "Try clearing your search text, class filter, or bus filter."}
              </p>
            </div>
            {students.length === 0 && (
              <button
                type="button"
                onClick={openAddModal}
                className="mt-1 btn-3d-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Add First Student
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F6F9F9] text-[11px] font-semibold uppercase tracking-wider text-[#647474]">
                  <tr>
                    <th className="px-5 py-3.5">Admission No.</th>
                    <th className="px-4 py-3.5">Student</th>
                    <th className="px-4 py-3.5">Class &amp; Roll</th>
                    <th className="px-4 py-3.5">Details</th>
                    <th className="px-4 py-3.5">Parent &amp; WhatsApp</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF3F3]">
                  {paginated.map((s) => (
                    <tr
                      key={s.id}
                      className="hover:bg-[#F7FBFB] transition-colors"
                    >
                      <td className="px-5 py-3.5">
                        <span className="inline-flex rounded-lg bg-[#EEF6F6] px-2.5 py-1 font-mono text-xs font-bold text-[#016563]">
                          {s.admission_no || "—"}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() => setViewTarget(s)}
                          className="flex items-center gap-3 text-left group cursor-pointer"
                        >
                          <span className="h-8 w-8 rounded-full clay-tile text-[#016563] text-xs font-bold flex items-center justify-center shrink-0">
                            {getInitials(s.name)}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-[#101A1A] group-hover:text-[#016563] transition-colors truncate">
                              {s.name}
                            </p>
                            {s.date_of_birth && (
                              <p className="text-[11px] text-[#7C8C8C] font-mono">
                                DOB: {s.date_of_birth}
                              </p>
                            )}
                          </div>
                        </button>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex rounded-lg bg-[#E7F3F2] px-2.5 py-1 text-xs font-semibold text-[#016563]">
                            Class {s.class_section}
                          </span>
                          <span className="font-mono text-xs font-semibold text-[#556666]">
                            #{s.roll_no}
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {s.gender && (
                            <span className="rounded-md bg-[#F2F6F6] px-2 py-0.5 text-[11px] font-medium text-[#3E4E4E]">
                              {s.gender}
                            </span>
                          )}
                          {s.blood_group && (
                            <span className="rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-bold font-mono text-rose-700">
                              {s.blood_group}
                            </span>
                          )}
                          {s.uses_bus && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-[#FEF5E2] px-2 py-0.5 text-[11px] font-semibold text-[#9A6700]">
                              <Bus className="h-3 w-3" />
                              Bus
                            </span>
                          )}
                          {!s.gender && !s.blood_group && !s.uses_bus && (
                            <span className="text-xs text-[#94A3A3]">—</span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="text-xs font-semibold text-[#101A1A]">
                          {s.parent_name}
                        </p>
                        <p className="font-mono text-[11px] text-[#647474] mt-0.5">
                          +{s.parent_whatsapp}
                        </p>
                      </td>

                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setViewTarget(s)}
                            title="View full student profile"
                            className="inline-flex items-center justify-center rounded-xl clay-tile p-2 text-[#556666] hover:text-[#016563] cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(s)}
                            title="Edit student details"
                            className="inline-flex items-center gap-1 rounded-xl clay-tile px-3 py-1.5 text-xs font-semibold text-[#016563] cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="lg:hidden divide-y divide-[#EEF3F3]">
              {paginated.map((s) => (
                <div key={s.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="h-9 w-9 rounded-full clay-tile text-[#016563] text-xs font-bold flex items-center justify-center shrink-0">
                        {getInitials(s.name)}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#101A1A] truncate">
                          {s.name}
                        </p>
                        <p className="text-xs text-[#647474]">
                          <span className="font-mono font-semibold text-[#016563]">
                            {s.admission_no || "No Adm#"}
                          </span>{" "}
                          · Roll <span className="font-mono">#{s.roll_no}</span>
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-lg bg-[#E7F3F2] px-2.5 py-1 text-xs font-semibold text-[#016563]">
                      {s.class_section}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pl-12 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[#556666]">
                      <Phone className="h-3.5 w-3.5 text-[#016563]" />
                      {s.parent_name} ·{" "}
                      <span className="font-mono">+{s.parent_whatsapp}</span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setViewTarget(s)}
                        className="rounded-xl clay-tile px-2.5 py-1.5 text-xs font-semibold text-[#556666] cursor-pointer"
                      >
                        View
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(s)}
                        className="rounded-xl clay-tile px-2.5 py-1.5 text-xs font-semibold text-[#016563] cursor-pointer"
                      >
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
                  students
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

      {formOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-form-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#101A1A]/50"
          onClick={() => {
            setFormOpen(false);
            setConfirmDelete(false);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[620px] max-h-[90vh] flex flex-col rounded-[26px] bg-white border border-[#DCE4E4] card-3d overflow-hidden"
          >
            <div className="px-6 py-5 border-b border-[#EDF2F2] bg-[#FAFDFD] flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="h-10 w-10 rounded-2xl clay-tile text-[#016563] flex items-center justify-center shrink-0">
                  {editingStudent ? (
                    <Pencil className="h-4 w-4" />
                  ) : (
                    <Plus className="h-5 w-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <h3
                    id="student-form-title"
                    className="text-base font-bold text-[#101A1A]"
                  >
                    {editingStudent
                      ? `Edit Student · ${editingStudent.name}`
                      : "Add New Student"}
                  </h3>
                  <p className="text-xs text-[#647474] mt-0.5 truncate">
                    {editingStudent
                      ? "Update admission number, personal details, guardian contact, or transport."
                      : "Leave Admission No. blank to auto-generate (e.g. ADM-2026-0011)."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setConfirmDelete(false);
                }}
                aria-label="Close modal"
                className="h-9 w-9 rounded-full clay-tile text-[#556666] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="flex flex-col min-h-0">
              <div className="p-6 space-y-4 overflow-y-auto">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Admission No.
                    </label>
                    <input
                      placeholder="Auto (e.g. ADM-2026-0011)"
                      value={form.admission_no}
                      onChange={(e) =>
                        setForm({ ...form, admission_no: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3 py-2.5 text-xs font-mono font-semibold text-[#101A1A] placeholder:font-sans placeholder:font-normal placeholder:text-[#94A3A3] focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Class &amp; Section{" "}
                      <span className="text-rose-500">*</span>
                    </label>
                    <input
                      required
                      list="student-class-options"
                      placeholder="e.g. 7A"
                      value={form.class_section}
                      onChange={(e) =>
                        setForm({ ...form, class_section: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3 py-2.5 text-sm font-semibold text-[#101A1A] focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14"
                    />
                    <datalist id="student-class-options">
                      {allClassOptions.map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Roll Number <span className="text-rose-500">*</span>
                    </label>
                    <input
                      required
                      placeholder="e.g. 11"
                      value={form.roll_no}
                      onChange={(e) =>
                        setForm({ ...form, roll_no: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3 py-2.5 text-sm font-mono text-[#101A1A] placeholder:font-sans focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                    Student Full Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    required
                    autoFocus={!editingStudent}
                    placeholder="e.g. Aarav Sharma"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm text-[#101A1A] focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Date of Birth
                    </label>
                    <input
                      type="date"
                      value={form.date_of_birth}
                      onChange={(e) =>
                        setForm({ ...form, date_of_birth: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-2.5 py-2 text-xs font-mono text-[#101A1A] focus:border-[#016563] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Gender
                    </label>
                    <select
                      value={form.gender}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          gender: e.target.value as StudentFormState["gender"],
                        })
                      }
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-2.5 py-2 text-xs font-medium text-[#101A1A] focus:border-[#016563] focus:outline-none"
                    >
                      <option value="">Select</option>
                      {GENDERS.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Blood Group
                    </label>
                    <select
                      value={form.blood_group}
                      onChange={(e) =>
                        setForm({ ...form, blood_group: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-2.5 py-2 text-xs font-mono font-semibold text-[#101A1A] focus:border-[#016563] focus:outline-none"
                    >
                      <option value="">Select</option>
                      {BLOOD_GROUPS.map((bg) => (
                        <option key={bg} value={bg}>
                          {bg}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Admission Date
                    </label>
                    <input
                      type="date"
                      value={form.admission_date}
                      onChange={(e) =>
                        setForm({ ...form, admission_date: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-2.5 py-2 text-xs font-mono text-[#101A1A] focus:border-[#016563] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Parent / Guardian Name{" "}
                      <span className="text-rose-500">*</span>
                    </label>
                    <input
                      required
                      placeholder="e.g. Vikram Sharma"
                      value={form.parent_name}
                      onChange={(e) =>
                        setForm({ ...form, parent_name: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm text-[#101A1A] focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Parent WhatsApp <span className="text-rose-500">*</span>
                    </label>
                    <input
                      required
                      type="tel"
                      placeholder="10-digit mobile"
                      value={form.parent_whatsapp}
                      onChange={(e) =>
                        setForm({ ...form, parent_whatsapp: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm font-mono text-[#101A1A] placeholder:font-sans focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                    Residential Address (Optional)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="House no., street, locality, city"
                    value={form.address}
                    onChange={(e) =>
                      setForm({ ...form, address: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2 text-sm text-[#101A1A] focus:border-[#016563] focus:outline-none resize-y"
                  />
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={form.uses_bus}
                  onClick={() => setForm({ ...form, uses_bus: !form.uses_bus })}
                  className="w-full flex items-center justify-between gap-3 rounded-2xl clay-tile px-4 py-3 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="h-9 w-9 rounded-xl bg-white text-[#016563] flex items-center justify-center shrink-0 shadow-2xs">
                      <Bus className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-bold text-[#101A1A]">
                        Uses School Bus
                      </span>
                      <span className="block text-[11px] text-[#647474]">
                        Includes parent in Bus-only circular broadcasts
                      </span>
                    </span>
                  </span>

                  <span
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      form.uses_bus ? "bg-[#016563]" : "bg-[#CBD6D6]"
                    }`}
                  >
                    <span
                      className={`inline-block h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform ${
                        form.uses_bus ? "translate-x-5.5" : "translate-x-1"
                      }`}
                    />
                  </span>
                </button>
              </div>

              <div className="px-6 py-4 border-t border-[#EDF2F2] bg-[#FAFDFD] flex flex-wrap items-center justify-between gap-2.5">
                {editingStudent ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDeleteStudent(editingStudent)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                      confirmDelete
                        ? "bg-rose-600 text-white"
                        : "bg-rose-50 hover:bg-rose-100 text-rose-700"
                    }`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {confirmDelete ? "Confirm Remove?" : "Delete Student"}
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFormOpen(false);
                      setConfirmDelete(false);
                    }}
                    className="rounded-xl bg-white hover:bg-[#EFF4F4] border border-[#DCE4E4] px-4 py-2.5 text-xs font-semibold text-[#556666] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="btn-3d-brand inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-60 cursor-pointer"
                  >
                    {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {busy
                      ? "Saving..."
                      : editingStudent
                        ? "Save Changes"
                        : "Save Student"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {viewTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-profile-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#101A1A]/50"
          onClick={() => setViewTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[520px] max-h-[88vh] flex flex-col rounded-[26px] bg-white border border-[#DCE4E4] card-3d overflow-hidden"
          >
            <div className="px-6 py-5 border-b border-[#EDF2F2] bg-[#FAFDFD] flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="h-12 w-12 rounded-2xl clay-pill-brand text-white text-sm font-bold flex items-center justify-center shrink-0">
                  {getInitials(viewTarget.name)}
                </span>
                <div className="min-w-0">
                  <h3
                    id="student-profile-title"
                    className="text-base font-bold text-[#101A1A] truncate"
                  >
                    {viewTarget.name}
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                    <span className="font-mono text-[11px] font-bold text-[#016563] bg-[#E7F3F2] px-2 py-0.5 rounded-md">
                      {viewTarget.admission_no || "No Admission No."}
                    </span>
                    <span className="text-xs text-[#647474]">
                      Class {viewTarget.class_section} · Roll #
                      {viewTarget.roll_no}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewTarget(null)}
                aria-label="Close profile"
                className="h-9 w-9 rounded-full clay-tile text-[#556666] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl clay-tile p-3.5">
                  <p className="text-[#7C8C8C] flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-[#016563]" />
                    Date of Birth
                  </p>
                  <p className="font-mono font-bold text-[#101A1A] mt-1">
                    {viewTarget.date_of_birth || "Not recorded"}
                  </p>
                </div>
                <div className="rounded-2xl clay-tile p-3.5">
                  <p className="text-[#7C8C8C] flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-[#016563]" />
                    Admission Date
                  </p>
                  <p className="font-mono font-bold text-[#101A1A] mt-1">
                    {viewTarget.admission_date || "Not recorded"}
                  </p>
                </div>
                <div className="rounded-2xl clay-tile p-3.5">
                  <p className="text-[#7C8C8C] flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5 text-[#016563]" />
                    Gender
                  </p>
                  <p className="font-bold text-[#101A1A] mt-1">
                    {viewTarget.gender || "Not specified"}
                  </p>
                </div>
                <div className="rounded-2xl clay-tile p-3.5">
                  <p className="text-[#7C8C8C] flex items-center gap-1.5">
                    <Droplets className="h-3.5 w-3.5 text-rose-600" />
                    Blood Group
                  </p>
                  <p className="font-mono font-bold text-[#101A1A] mt-1">
                    {viewTarget.blood_group || "Not specified"}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl clay-inset p-4 space-y-2.5">
                <div className="flex justify-between gap-3">
                  <span className="text-[#647474]">Parent / Guardian</span>
                  <span className="font-bold text-[#101A1A]">
                    {viewTarget.parent_name}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[#647474]">WhatsApp Contact</span>
                  <span className="font-mono font-bold text-[#016563]">
                    +{viewTarget.parent_whatsapp}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[#647474]">School Transport</span>
                  <span className="font-bold text-[#101A1A]">
                    {viewTarget.uses_bus ? "School Bus" : "Self / Walk"}
                  </span>
                </div>
                <div className="pt-2 border-t border-[#E3ECEC]">
                  <p className="text-[#647474] flex items-center gap-1.5 mb-1">
                    <MapPin className="h-3.5 w-3.5 text-[#016563]" />
                    Residential Address
                  </p>
                  <p className="font-medium text-[#101A1A] leading-relaxed">
                    {viewTarget.address || "No residential address recorded."}
                  </p>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-[#EDF2F2] bg-[#FAFDFD] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setViewTarget(null)}
                className="rounded-xl bg-white hover:bg-[#EFF4F4] border border-[#DCE4E4] px-4 py-2 text-xs font-semibold text-[#556666] cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => openEditModal(viewTarget)}
                className="btn-3d-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit Student Details
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
