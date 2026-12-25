"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Copy,
  GraduationCap,
  KeyRound,
  Loader2,
  Mail,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";

export interface StaffMemberRow {
  id: string;
  full_name: string;
  email: string;
  role: "faculty" | "admin";
  assigned_class: string | null;
  subject: string | null;
  phone: string | null;
  created_at: string;
}

function getInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

function generateStrongPassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#";
  let out = "Sch@";
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function TeachersManager({
  schoolName,
  initialTeachers,
  initialClasses,
  initialClassCounts,
}: {
  schoolName: string;
  initialTeachers: StaffMemberRow[];
  initialClasses: string[];
  initialClassCounts: Record<string, number>;
}) {
  const [teachers, setTeachers] = useState<StaffMemberRow[]>(initialTeachers);
  const [classes, setClasses] = useState<string[]>(initialClasses);
  const [classCounts, setClassCounts] =
    useState<Record<string, number>>(initialClassCounts);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"ALL" | "faculty" | "admin">(
    "ALL",
  );
  const [busyRowId, setBusyRowId] = useState<string | null>(null);

  // Centered Add Teacher Modal
  const [addOpen, setAddOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createdCredentials, setCreatedCredentials] = useState<{
    name: string;
    email: string;
    password: string;
    role: "faculty" | "admin";
    assignedClass: string | null;
  } | null>(null);

  const [form, setForm] = useState({
    full_name: "",
    email: "",
    password: "",
    role: "faculty" as "faculty" | "admin",
    assigned_class: initialClasses[0] || "",
    subject: "",
    phone: "",
  });

  // Centered Edit / Reset Password Modal
  const [editTarget, setEditTarget] = useState<StaffMemberRow | null>(null);
  const [editForm, setEditForm] = useState({
    full_name: "",
    role: "faculty" as "faculty" | "admin",
    assigned_class: "",
    subject: "",
    phone: "",
    new_password: "",
  });
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setAddOpen(false);
        setCreatedCredentials(null);
        setEditTarget(null);
        setConfirmDelete(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const allClassOptions = useMemo(() => {
    const set = new Set<string>(classes);
    for (const t of teachers) {
      if (t.assigned_class) set.add(t.assigned_class);
    }
    return Array.from(set).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true }),
    );
  }, [classes, teachers]);

  const stats = useMemo(() => {
    const faculty = teachers.filter((t) => t.role === "faculty");
    const assigned = faculty.filter((t) => Boolean(t.assigned_class));
    const officeStaff = teachers.filter((t) => t.role === "admin");
    const coveredClasses = new Set(
      assigned.map((t) => t.assigned_class).filter(Boolean),
    ).size;
    return {
      total: teachers.length,
      facultyCount: faculty.length,
      officeCount: officeStaff.length,
      coveredClasses,
      unassignedCount: faculty.length - assigned.length,
    };
  }, [teachers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teachers.filter((t) => {
      if (roleFilter !== "ALL" && t.role !== roleFilter) return false;
      if (!q) return true;
      return (
        t.full_name.toLowerCase().includes(q) ||
        t.email.toLowerCase().includes(q) ||
        (t.assigned_class || "").toLowerCase().includes(q) ||
        (t.subject || "").toLowerCase().includes(q) ||
        (t.phone || "").includes(q)
      );
    });
  }, [teachers, search, roleFilter]);

  async function refreshTeachers() {
    const res = await fetch("/api/principal/teachers");
    const data = await res.json();
    if (res.ok) {
      setTeachers(data.teachers ?? []);
      setClasses(data.classes ?? []);
      setClassCounts(data.class_counts ?? {});
    }
  }

  function openAddModal() {
    setCreatedCredentials(null);
    setForm({
      full_name: "",
      email: "",
      password: generateStrongPassword(),
      role: "faculty",
      assigned_class: allClassOptions[0] || "",
      subject: "",
      phone: "",
    });
    setAddOpen(true);
  }

  async function handleCreateTeacher(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    const toastId = toast.loading(`Creating account for ${form.full_name}...`);

    try {
      const res = await fetch("/api/principal/teachers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          password: form.password,
          role: form.role,
          assigned_class:
            form.role === "faculty" ? form.assigned_class.trim() || null : null,
          subject: form.subject.trim() || null,
          phone: form.phone.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not add teacher.", { id: toastId });
        return;
      }

      await refreshTeachers();
      setCreatedCredentials({
        name: data.teacher.full_name,
        email: data.teacher.email,
        password: form.password,
        role: data.teacher.role,
        assignedClass: data.teacher.assigned_class,
      });
      toast.success(
        `${data.teacher.full_name} added & login credentials ready.`,
        { id: toastId },
      );
    } catch {
      toast.error("Network error adding teacher.", { id: toastId });
    } finally {
      setCreating(false);
    }
  }

  async function handleQuickAssignClass(
    teacher: StaffMemberRow,
    nextClass: string,
  ) {
    setBusyRowId(teacher.id);
    const cleanNext = nextClass === "UNASSIGNED" ? null : nextClass;
    const toastId = toast.loading(
      cleanNext
        ? `Assigning ${teacher.full_name} to Class ${cleanNext}...`
        : `Removing class assignment for ${teacher.full_name}...`,
    );

    try {
      const res = await fetch(`/api/principal/teachers/${teacher.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assigned_class: cleanNext }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not update class assignment.", {
          id: toastId,
        });
        return;
      }

      await refreshTeachers();
      toast.success(
        cleanNext
          ? `${teacher.full_name} assigned to Class ${cleanNext}.`
          : `${teacher.full_name} marked unassigned.`,
        { id: toastId },
      );
    } catch {
      toast.error("Network error updating class.", { id: toastId });
    } finally {
      setBusyRowId(null);
    }
  }

  function openEditModal(teacher: StaffMemberRow) {
    setConfirmDelete(false);
    setEditTarget(teacher);
    setEditForm({
      full_name: teacher.full_name,
      role: teacher.role,
      assigned_class: teacher.assigned_class || "",
      subject: teacher.subject || "",
      phone: teacher.phone || "",
      new_password: "",
    });
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;

    if (editForm.new_password && editForm.new_password.length < 8) {
      toast.error("New password must be at least 8 characters.");
      return;
    }

    setSavingEdit(true);
    const toastId = toast.loading(`Updating ${editForm.full_name}...`);

    try {
      const payload: Record<string, unknown> = {
        full_name: editForm.full_name.trim(),
        role: editForm.role,
        assigned_class:
          editForm.role === "faculty"
            ? editForm.assigned_class.trim() || null
            : null,
        subject: editForm.subject.trim() || null,
        phone: editForm.phone.trim() || null,
      };
      if (editForm.new_password.trim()) {
        payload.new_password = editForm.new_password.trim();
      }

      const res = await fetch(`/api/principal/teachers/${editTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not update teacher.", { id: toastId });
        return;
      }

      await refreshTeachers();
      setEditTarget(null);
      setConfirmDelete(false);
      toast.success(
        editForm.new_password.trim()
          ? `Updated ${editForm.full_name} & reset login password.`
          : `Updated ${editForm.full_name} cleanly.`,
        { id: toastId },
      );
    } catch {
      toast.error("Network error updating teacher.", { id: toastId });
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteTeacher(teacherId: string) {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }

    setSavingEdit(true);
    const toastId = toast.loading("Removing staff account...");
    try {
      const res = await fetch(`/api/principal/teachers/${teacherId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not remove staff member.", {
          id: toastId,
        });
        return;
      }

      await refreshTeachers();
      setEditTarget(null);
      setConfirmDelete(false);
      toast.success("Staff account permanently removed.", { id: toastId });
    } catch {
      toast.error("Network error removing staff member.", { id: toastId });
    } finally {
      setSavingEdit(false);
    }
  }

  function handleCopyCredentials() {
    if (!createdCredentials) return;
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const msg = [
      `${schoolName} — Staff Portal Login`,
      `Name: ${createdCredentials.name}`,
      `Role: ${createdCredentials.role === "faculty" ? "Faculty Teacher" : "Front-Office Admin"}`,
      createdCredentials.assignedClass
        ? `Assigned Class: Class ${createdCredentials.assignedClass}`
        : null,
      `Portal URL: ${origin}/login`,
      `Email: ${createdCredentials.email}`,
      `Password: ${createdCredentials.password}`,
    ]
      .filter(Boolean)
      .join("\n");

    navigator.clipboard
      .writeText(msg)
      .then(() => toast.success("Login credentials copied to clipboard."))
      .catch(() => toast.error("Could not access clipboard."));
  }

  return (
    <div className="space-y-5 min-w-0">
      {/* Header & Action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#101A1A]">
            Teachers &amp; Staff Directory
          </h2>
          <p className="text-xs sm:text-sm text-[#556666] mt-0.5">
            Add new faculty or front-office staff, assign class teachers inline,
            and manage portal access.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="btn-3d-brand inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-white cursor-pointer shrink-0 self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>Add Teacher / Staff</span>
        </button>
      </div>

      {/* 4 Borderless KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="rounded-[20px] surface-card p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Total Staff
            </p>
            <span className="h-8 w-8 rounded-xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center shrink-0">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-[#101A1A] font-mono">
            {stats.total}
          </p>
          <p className="text-[11px] text-[#7C8C8C] mt-0.5 truncate">
            {stats.facultyCount} faculty · {stats.officeCount} office
          </p>
        </div>

        <div className="rounded-[20px] surface-card p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Faculty Teachers
            </p>
            <span className="h-8 w-8 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
              <GraduationCap className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-[#016563] font-mono">
            {stats.facultyCount}
          </p>
          <p className="text-[11px] text-[#7C8C8C] mt-0.5 truncate">
            Active teaching accounts
          </p>
        </div>

        <div className="rounded-[20px] surface-card p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Classes Covered
            </p>
            <span className="h-8 w-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <UserCheck className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-emerald-700 font-mono">
            {stats.coveredClasses}
            <span className="text-sm font-normal text-[#94A3A3]">
              /{allClassOptions.length || 0}
            </span>
          </p>
          <p className="text-[11px] text-[#7C8C8C] mt-0.5 truncate">
            With class teacher assigned
          </p>
        </div>

        <div className="rounded-[20px] surface-card p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Unassigned Faculty
            </p>
            <span className="h-8 w-8 rounded-xl bg-[#FEF5E2] text-[#B87D14] flex items-center justify-center shrink-0">
              <BookOpen className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-[#B87D14] font-mono">
            {stats.unassignedCount}
          </p>
          <p className="text-[11px] text-[#7C8C8C] mt-0.5 truncate">
            Ready for class assignment
          </p>
        </div>
      </section>

      {/* Main Staff Directory Card */}
      <section className="rounded-[22px] surface-card overflow-hidden">
        {/* Search & Role Tabs Toolbar */}
        <div className="p-4 sm:p-5 border-b border-[#EEF3F3] flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-[#839494] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              placeholder="Search name, email, subject, or class..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl bg-[#F4F7F7] focus:bg-white border border-transparent focus:border-[#016563] pl-10 pr-4 py-2.5 text-sm text-[#101A1A] placeholder:text-[#839494] focus:outline-none focus:ring-3 focus:ring-[#016563]/12 transition"
            />
          </div>

          <div className="inline-flex items-center gap-1 rounded-xl bg-[#F4F7F7] p-1 self-start md:self-auto">
            {(
              [
                { id: "ALL", label: `All (${teachers.length})` },
                { id: "faculty", label: `Faculty (${stats.facultyCount})` },
                { id: "admin", label: `Office (${stats.officeCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRoleFilter(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  roleFilter === tab.id
                    ? "bg-[#016563] text-white shadow-2xs"
                    : "text-[#556666] hover:text-[#101A1A]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Empty State */}
        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center flex flex-col items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center">
              <GraduationCap className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#101A1A]">
                {teachers.length === 0
                  ? "No teachers added yet"
                  : "No staff match your search"}
              </p>
              <p className="text-xs text-[#647474] mt-1 max-w-sm">
                {teachers.length === 0
                  ? "Create a teacher account and assign them to a class so they can mark attendance and upload marks."
                  : "Try clearing your search text or switching the role filter."}
              </p>
            </div>
            {teachers.length === 0 && (
              <button
                type="button"
                onClick={openAddModal}
                className="mt-1 btn-3d-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Add First Teacher
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F6F9F9] text-[11px] font-semibold uppercase tracking-wider text-[#647474]">
                  <tr>
                    <th className="px-5 py-3.5">Staff Member</th>
                    <th className="px-4 py-3.5">Role</th>
                    <th className="px-4 py-3.5">Subject / Contact</th>
                    <th className="px-4 py-3.5">Assigned Class</th>
                    <th className="px-5 py-3.5 text-right">Manage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF3F3]">
                  {filtered.map((t) => {
                    const isBusy = busyRowId === t.id;
                    const stuCount = t.assigned_class
                      ? (classCounts[t.assigned_class] ?? 0)
                      : 0;

                    return (
                      <tr
                        key={t.id}
                        className="hover:bg-[#F7FAFA] transition-colors"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <span className="h-9 w-9 rounded-full bg-[#E7F3F2] text-[#016563] text-xs font-bold flex items-center justify-center shrink-0">
                              {getInitials(t.full_name)}
                            </span>
                            <div className="min-w-0">
                              <p className="font-semibold text-[#101A1A] truncate">
                                {t.full_name}
                              </p>
                              <p className="text-xs text-[#647474] truncate">
                                {t.email}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                              t.role === "faculty"
                                ? "bg-[#E7F3F2] text-[#016563]"
                                : "bg-sky-50 text-sky-700"
                            }`}
                          >
                            {t.role === "faculty" ? (
                              <GraduationCap className="h-3 w-3" />
                            ) : (
                              <Shield className="h-3 w-3" />
                            )}
                            {t.role === "faculty" ? "Faculty" : "Front-Office"}
                          </span>
                        </td>

                        <td className="px-4 py-3.5">
                          <p className="text-xs font-medium text-[#101A1A]">
                            {t.subject ||
                              (t.role === "admin"
                                ? "School Operations"
                                : "General")}
                          </p>
                          <p className="text-[11px] font-mono text-[#7C8C8C] mt-0.5">
                            {t.phone || "No phone saved"}
                          </p>
                        </td>

                        {/* Inline 1-Click Class Assignment */}
                        <td className="px-4 py-3.5">
                          {t.role === "faculty" ? (
                            <div className="flex items-center gap-2">
                              <select
                                disabled={isBusy}
                                value={t.assigned_class || "UNASSIGNED"}
                                onChange={(e) =>
                                  handleQuickAssignClass(t, e.target.value)
                                }
                                aria-label={`Assign class for ${t.full_name}`}
                                className="rounded-xl bg-[#F4F7F7] hover:bg-[#E7F3F2] border border-transparent focus:border-[#016563] px-3 py-1.5 text-xs font-semibold text-[#101A1A] focus:outline-none cursor-pointer disabled:opacity-50"
                              >
                                <option value="UNASSIGNED">Unassigned</option>
                                {allClassOptions.map((c) => (
                                  <option key={c} value={c}>
                                    Class {c}
                                  </option>
                                ))}
                              </select>
                              {t.assigned_class && (
                                <span className="text-[11px] text-[#7C8C8C]">
                                  ({stuCount} students)
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-[#7C8C8C]">
                              All School Classes
                            </span>
                          )}
                        </td>

                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => openEditModal(t)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#F3F7F7] hover:bg-[#E5EEEE] px-3 py-1.5 text-xs font-semibold text-[#3E4E4E] hover:text-[#101A1A] transition cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5 text-[#016563]" />
                            <span>Edit / Access</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet Cards */}
            <div className="lg:hidden divide-y divide-[#EEF3F3]">
              {filtered.map((t) => {
                const isBusy = busyRowId === t.id;
                return (
                  <div key={t.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="h-9 w-9 rounded-full bg-[#E7F3F2] text-[#016563] text-xs font-bold flex items-center justify-center shrink-0">
                          {getInitials(t.full_name)}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#101A1A] truncate">
                            {t.full_name}
                          </p>
                          <p className="text-xs text-[#647474] truncate flex items-center gap-1">
                            <Mail className="h-3 w-3 shrink-0" />
                            {t.email}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          t.role === "faculty"
                            ? "bg-[#E7F3F2] text-[#016563]"
                            : "bg-sky-50 text-sky-700"
                        }`}
                      >
                        {t.role === "faculty" ? "Faculty" : "Office"}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      {t.role === "faculty" ? (
                        <select
                          disabled={isBusy}
                          value={t.assigned_class || "UNASSIGNED"}
                          onChange={(e) =>
                            handleQuickAssignClass(t, e.target.value)
                          }
                          className="rounded-xl bg-[#F4F7F7] px-3 py-1.5 text-xs font-semibold text-[#101A1A] focus:outline-none"
                        >
                          <option value="UNASSIGNED">Unassigned</option>
                          {allClassOptions.map((c) => (
                            <option key={c} value={c}>
                              Class {c}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-xs text-[#7C8C8C]">
                          All School Access
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => openEditModal(t)}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#F3F7F7] px-3 py-1.5 text-xs font-semibold text-[#3E4E4E] cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5 text-[#016563]" />
                        Edit
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* CENTERED MODAL 1: Add Teacher / Staff + Credentials Card */}
      {addOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-teacher-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#101A1A]/50 backdrop-blur-[3px]"
          onClick={() => {
            setAddOpen(false);
            setCreatedCredentials(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[560px] max-h-[90vh] flex flex-col rounded-[26px] bg-white border border-[#DCE4E4] card-3d overflow-hidden"
          >
            <div className="px-6 py-5 border-b border-[#EDF2F2] bg-[#FAFDFD] flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="h-10 w-10 rounded-2xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center shrink-0">
                  {createdCredentials ? (
                    <CheckCircle2 className="h-5 w-5" />
                  ) : (
                    <GraduationCap className="h-5 w-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <h3
                    id="add-teacher-title"
                    className="text-base font-bold text-[#101A1A]"
                  >
                    {createdCredentials
                      ? "Staff Account Ready"
                      : "Add Teacher or Office Staff"}
                  </h3>
                  <p className="text-xs text-[#647474] mt-0.5 truncate">
                    {createdCredentials
                      ? "Share these login details with the new staff member."
                      : "Creates a verified login isolated to your school."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAddOpen(false);
                  setCreatedCredentials(null);
                }}
                aria-label="Close modal"
                className="h-9 w-9 rounded-full bg-[#F2F6F6] hover:bg-[#E5EEEE] text-[#556666] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {createdCredentials ? (
              <div className="p-6 space-y-5">
                <div className="rounded-2xl bg-[#F4F8F8] p-4 space-y-2.5 text-sm">
                  <div className="flex justify-between gap-2">
                    <span className="text-xs text-[#647474]">Name</span>
                    <span className="font-semibold text-[#101A1A]">
                      {createdCredentials.name}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-xs text-[#647474]">Role</span>
                    <span className="font-semibold text-[#016563]">
                      {createdCredentials.role === "faculty"
                        ? `Faculty${createdCredentials.assignedClass ? ` · Class ${createdCredentials.assignedClass}` : ""}`
                        : "Front-Office Admin"}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 pt-2 border-t border-[#E4EBEB]">
                    <span className="text-xs text-[#647474]">Login Email</span>
                    <span className="font-mono text-xs font-bold text-[#101A1A]">
                      {createdCredentials.email}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-xs text-[#647474]">Password</span>
                    <span className="font-mono text-xs font-bold text-[#016563]">
                      {createdCredentials.password}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={handleCopyCredentials}
                    className="btn-3d-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy Login Credentials
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAddOpen(false);
                      setCreatedCredentials(null);
                    }}
                    className="rounded-xl bg-white hover:bg-[#EFF4F4] border border-[#DCE4E4] px-4 py-2.5 text-xs font-semibold text-[#556666] cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleCreateTeacher}
                className="flex flex-col min-h-0"
              >
                <div className="p-6 space-y-4 overflow-y-auto">
                  {/* Role Switch */}
                  <div className="grid grid-cols-2 rounded-xl bg-[#F2F6F6] p-1">
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, role: "faculty" })}
                      className={`rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
                        form.role === "faculty"
                          ? "bg-white text-[#016563] shadow-2xs"
                          : "text-[#556666]"
                      }`}
                    >
                      Faculty Teacher
                    </button>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, role: "admin" })}
                      className={`rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
                        form.role === "admin"
                          ? "bg-white text-[#016563] shadow-2xs"
                          : "text-[#556666]"
                      }`}
                    >
                      Front-Office Admin
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                        Full Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        required
                        autoFocus
                        placeholder="e.g. Sunita Deshmukh"
                        value={form.full_name}
                        onChange={(e) =>
                          setForm({ ...form, full_name: e.target.value })
                        }
                        className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm text-[#101A1A] focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                        School Email <span className="text-rose-500">*</span>
                      </label>
                      <input
                        required
                        type="email"
                        placeholder="teacher@school.test"
                        value={form.email}
                        onChange={(e) =>
                          setForm({ ...form, email: e.target.value })
                        }
                        className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm text-[#101A1A] focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14"
                      />
                    </div>
                  </div>

                  {form.role === "faculty" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                          Assign Class &amp; Section
                        </label>
                        <input
                          list="school-classes-datalist"
                          placeholder="e.g. 7A (or leave blank)"
                          value={form.assigned_class}
                          onChange={(e) =>
                            setForm({ ...form, assigned_class: e.target.value })
                          }
                          className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm text-[#101A1A] focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14"
                        />
                        <datalist id="school-classes-datalist">
                          {allClassOptions.map((c) => (
                            <option key={c} value={c} />
                          ))}
                        </datalist>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                          Primary Subject
                        </label>
                        <input
                          placeholder="e.g. Mathematics / Science"
                          value={form.subject}
                          onChange={(e) =>
                            setForm({ ...form, subject: e.target.value })
                          }
                          className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm text-[#101A1A] focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14"
                        />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                        Phone Number (Optional)
                      </label>
                      <div className="relative">
                        <Phone className="h-4 w-4 text-[#839494] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="tel"
                          placeholder="10-digit mobile"
                          value={form.phone}
                          onChange={(e) =>
                            setForm({ ...form, phone: e.target.value })
                          }
                          className="w-full rounded-xl border border-[#CBD6D6] bg-white pl-10 pr-3.5 py-2.5 text-sm font-mono text-[#101A1A] placeholder:font-sans focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                        Initial Password{" "}
                        <span className="text-rose-500">*</span>
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          required
                          minLength={8}
                          value={form.password}
                          onChange={(e) =>
                            setForm({ ...form, password: e.target.value })
                          }
                          className="flex-1 min-w-0 rounded-xl border border-[#CBD6D6] bg-white px-3 py-2.5 text-xs font-mono font-bold text-[#101A1A] focus:border-[#016563] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setForm({
                              ...form,
                              password: generateStrongPassword(),
                            })
                          }
                          title="Generate new password"
                          className="h-10 w-10 rounded-xl bg-[#F2F6F6] hover:bg-[#E7F3F2] text-[#016563] flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <RefreshCw className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="px-6 py-4 border-t border-[#EDF2F2] bg-[#FAFDFD] flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setAddOpen(false)}
                    className="rounded-xl bg-white hover:bg-[#EFF4F4] border border-[#DCE4E4] px-4 py-2.5 text-xs font-semibold text-[#556666] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="btn-3d-brand inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-60 cursor-pointer"
                  >
                    {creating && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    {creating ? "Creating Account..." : "Create Staff Account"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* CENTERED MODAL 2: Edit Staff, Reset Password & Remove */}
      {editTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-teacher-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#101A1A]/50 backdrop-blur-[3px]"
          onClick={() => {
            setEditTarget(null);
            setConfirmDelete(false);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[520px] max-h-[90vh] flex flex-col rounded-[26px] bg-white border border-[#DCE4E4] card-3d overflow-hidden"
          >
            <div className="px-6 py-5 border-b border-[#EDF2F2] bg-[#FAFDFD] flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="h-10 w-10 rounded-2xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center shrink-0">
                  <Pencil className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="edit-teacher-title"
                    className="text-base font-bold text-[#101A1A]"
                  >
                    Manage Staff Member
                  </h3>
                  <p className="text-xs text-[#647474] mt-0.5 truncate">
                    {editTarget.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditTarget(null);
                  setConfirmDelete(false);
                }}
                aria-label="Close modal"
                className="h-9 w-9 rounded-full bg-[#F2F6F6] hover:bg-[#E5EEEE] text-[#556666] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="flex flex-col min-h-0">
              <div className="p-6 space-y-4 overflow-y-auto">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Full Name
                    </label>
                    <input
                      required
                      value={editForm.full_name}
                      onChange={(e) =>
                        setEditForm({ ...editForm, full_name: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm text-[#101A1A] focus:border-[#016563] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Role
                    </label>
                    <select
                      value={editForm.role}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          role: e.target.value as "faculty" | "admin",
                        })
                      }
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#101A1A] focus:border-[#016563] focus:outline-none"
                    >
                      <option value="faculty">Faculty Teacher</option>
                      <option value="admin">Front-Office Admin</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {editForm.role === "faculty" && (
                    <div>
                      <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                        Assigned Class
                      </label>
                      <input
                        list="school-classes-datalist-edit"
                        placeholder="e.g. 7A"
                        value={editForm.assigned_class}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            assigned_class: e.target.value,
                          })
                        }
                        className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm text-[#101A1A] focus:border-[#016563] focus:outline-none"
                      />
                      <datalist id="school-classes-datalist-edit">
                        {allClassOptions.map((c) => (
                          <option key={c} value={c} />
                        ))}
                      </datalist>
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Subject / Department
                    </label>
                    <input
                      placeholder="e.g. Science"
                      value={editForm.subject}
                      onChange={(e) =>
                        setEditForm({ ...editForm, subject: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm text-[#101A1A] focus:border-[#016563] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      placeholder="10-digit mobile"
                      value={editForm.phone}
                      onChange={(e) =>
                        setEditForm({ ...editForm, phone: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm font-mono text-[#101A1A] focus:border-[#016563] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Reset Password (Optional)
                    </label>
                    <div className="relative">
                      <KeyRound className="h-4 w-4 text-[#839494] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        placeholder="Leave blank to keep"
                        value={editForm.new_password}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            new_password: e.target.value,
                          })
                        }
                        className="w-full rounded-xl border border-[#CBD6D6] bg-white pl-9 pr-3 py-2.5 text-xs font-mono text-[#101A1A] placeholder:font-sans focus:border-[#016563] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="px-6 py-4 border-t border-[#EDF2F2] bg-[#FAFDFD] flex flex-wrap items-center justify-between gap-2.5">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => handleDeleteTeacher(editTarget.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition cursor-pointer ${
                    confirmDelete
                      ? "bg-rose-600 hover:bg-rose-700 text-white"
                      : "bg-rose-50 hover:bg-rose-100 text-rose-700"
                  }`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {confirmDelete ? "Confirm Remove?" : "Remove Account"}
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditTarget(null);
                      setConfirmDelete(false);
                    }}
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
                    {savingEdit ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
