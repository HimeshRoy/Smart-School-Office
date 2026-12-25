'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Building,
  Calendar,
  CalendarRange,
  CheckCircle2,
  GraduationCap,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

export interface AcademicYearRow {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
  created_at: string;
}

export interface SchoolClassRow {
  id: string;
  academic_year_id: string | null;
  grade: string;
  section: string;
  class_section: string;
  room_no: string | null;
  capacity: number;
  class_teacher_id: string | null;
  created_at: string;
}

export interface FacultyLite {
  id: string;
  full_name: string;
  email: string;
  assigned_class: string | null;
  subject: string | null;
}

const SECTION_PRESETS = ['A', 'B', 'C', 'D', 'E'];
const GRADE_PRESETS = [
  'Nursery',
  'LKG',
  'UKG',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  '11',
  '12',
];

function formatDisplayDate(iso: string) {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

function computeProgressPct(startIso: string, endIso: string) {
  const start = new Date(`${startIso}T00:00:00`).getTime();
  const end = new Date(`${endIso}T00:00:00`).getTime();
  const now = Date.now();
  if (end <= start) return 0;
  if (now <= start) return 0;
  if (now >= end) return 100;
  return Math.round(((now - start) / (end - start)) * 100);
}

export function AcademicsSetupManager({
  initialYears,
  initialClasses,
  initialStudentCounts,
  initialFaculty,
}: {
  initialYears: AcademicYearRow[];
  initialClasses: SchoolClassRow[];
  initialStudentCounts: Record<string, number>;
  initialFaculty: FacultyLite[];
}) {
  const [years, setYears] = useState<AcademicYearRow[]>(initialYears);
  const [classes, setClasses] = useState<SchoolClassRow[]>(initialClasses);
  const [studentCounts, setStudentCounts] =
    useState<Record<string, number>>(initialStudentCounts);
  const [faculty, setFaculty] = useState<FacultyLite[]>(initialFaculty);

  const [classSearch, setClassSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Centered Modal 1: Add / Edit Academic Year
  const [yearModalOpen, setYearModalOpen] = useState(false);
  const [editingYear, setEditingYear] = useState<AcademicYearRow | null>(null);
  const [yearForm, setYearForm] = useState({
    name: '2026-27',
    start_date: '2026-04-01',
    end_date: '2027-03-31',
    is_active: true,
  });
  const [savingYear, setSavingYear] = useState(false);
  const [confirmDeleteYear, setConfirmDeleteYear] = useState(false);

  // Centered Modal 2: Add Class & Sections (Supports Multi-Section Creation)
  const [addClassOpen, setAddClassOpen] = useState(false);
  const [newGrade, setNewGrade] = useState('8');
  const [selectedSections, setSelectedSections] = useState<string[]>(['A', 'B']);
  const [customSection, setCustomSection] = useState('');
  const [newRoom, setNewRoom] = useState('');
  const [newCapacity, setNewCapacity] = useState('40');
  const [newTeacherId, setNewTeacherId] = useState('');
  const [savingClass, setSavingClass] = useState(false);

  // Centered Modal 3: Edit / Delete Class Section
  const [editClassTarget, setEditClassTarget] = useState<SchoolClassRow | null>(
    null
  );
  const [editClassForm, setEditClassForm] = useState({
    room_no: '',
    capacity: '40',
    class_teacher_id: '',
  });
  const [savingEditClass, setSavingEditClass] = useState(false);
  const [confirmDeleteClass, setConfirmDeleteClass] = useState(false);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setYearModalOpen(false);
        setAddClassOpen(false);
        setEditClassTarget(null);
        setConfirmDeleteYear(false);
        setConfirmDeleteClass(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const activeYear = useMemo(
    () => years.find((y) => y.is_active) ?? null,
    [years]
  );

  const facultyById = useMemo(() => {
    const map = new Map<string, FacultyLite>();
    for (const f of faculty) map.set(f.id, f);
    return map;
  }, [faculty]);

  const kpis = useMemo(() => {
    const totalCapacity = classes.reduce((s, c) => s + Number(c.capacity || 0), 0);
    const totalEnrolled = classes.reduce(
      (s, c) => s + (studentCounts[c.class_section] || 0),
      0
    );
    const assignedTeachers = classes.filter((c) => Boolean(c.class_teacher_id)).length;
    return {
      totalClasses: classes.length,
      totalCapacity,
      totalEnrolled,
      assignedTeachers,
    };
  }, [classes, studentCounts]);

  const filteredClasses = useMemo(() => {
    const q = classSearch.trim().toLowerCase();
    if (!q) return classes;
    return classes.filter((c) => {
      const teacher = c.class_teacher_id
        ? facultyById.get(c.class_teacher_id)?.full_name || ''
        : '';
      return (
        c.class_section.toLowerCase().includes(q) ||
        c.grade.toLowerCase().includes(q) ||
        (c.room_no || '').toLowerCase().includes(q) ||
        teacher.toLowerCase().includes(q)
      );
    });
  }, [classes, classSearch, facultyById]);

  async function refreshAll() {
    const [yearsRes, classesRes] = await Promise.all([
      fetch('/api/principal/academics/years'),
      fetch('/api/principal/academics/classes'),
    ]);
    const yearsData = await yearsRes.json();
    const classesData = await classesRes.json();

    if (yearsRes.ok) setYears(yearsData.academic_years ?? []);
    if (classesRes.ok) {
      setClasses(classesData.classes ?? []);
      setStudentCounts(classesData.student_counts ?? {});
      setFaculty(classesData.faculty ?? []);
    }
  }

  function openNewYearModal() {
    setEditingYear(null);
    setConfirmDeleteYear(false);
    const nextStartYear = new Date().getFullYear();
    setYearForm({
      name: `${nextStartYear}-${String(nextStartYear + 1).slice(-2)}`,
      start_date: `${nextStartYear}-04-01`,
      end_date: `${nextStartYear + 1}-03-31`,
      is_active: years.length === 0,
    });
    setYearModalOpen(true);
  }

  function openEditYearModal(ay: AcademicYearRow) {
    setEditingYear(ay);
    setConfirmDeleteYear(false);
    setYearForm({
      name: ay.name,
      start_date: ay.start_date,
      end_date: ay.end_date,
      is_active: ay.is_active,
    });
    setYearModalOpen(true);
  }

  async function handleSaveYear(e: React.FormEvent) {
    e.preventDefault();
    if (yearForm.end_date <= yearForm.start_date) {
      toast.error('Academic year end date must be after the start date.');
      return;
    }

    setSavingYear(true);
    const toastId = toast.loading(
      editingYear ? 'Updating academic year...' : `Creating session ${yearForm.name}...`
    );

    try {
      const url = editingYear
        ? `/api/principal/academics/years/${editingYear.id}`
        : '/api/principal/academics/years';
      const method = editingYear ? 'PATCH' : 'POST';
      const payload = editingYear
        ? {
            name: yearForm.name.trim(),
            start_date: yearForm.start_date,
            end_date: yearForm.end_date,
            set_active: yearForm.is_active && !editingYear.is_active,
          }
        : {
            name: yearForm.name.trim(),
            start_date: yearForm.start_date,
            end_date: yearForm.end_date,
            is_active: yearForm.is_active,
          };

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Could not save academic year.', { id: toastId });
        return;
      }

      await refreshAll();
      setYearModalOpen(false);
      toast.success(
        editingYear
          ? `Academic year ${yearForm.name} updated.`
          : `Academic year ${yearForm.name} created.`,
        { id: toastId }
      );
    } catch {
      toast.error('Network error saving academic year.', { id: toastId });
    } finally {
      setSavingYear(false);
    }
  }

  async function handleActivateYear(ay: AcademicYearRow) {
    setBusyId(ay.id);
    const toastId = toast.loading(`Switching active session to ${ay.name}...`);
    try {
      const res = await fetch(`/api/principal/academics/years/${ay.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ set_active: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Could not activate session.', { id: toastId });
        return;
      }
      await refreshAll();
      toast.success(`AY ${ay.name} is now the active academic year.`, {
        id: toastId,
      });
    } catch {
      toast.error('Network error activating session.', { id: toastId });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteYear(ay: AcademicYearRow) {
    if (!confirmDeleteYear) {
      setConfirmDeleteYear(true);
      return;
    }

    setSavingYear(true);
    const toastId = toast.loading(`Deleting session ${ay.name}...`);
    try {
      const res = await fetch(`/api/principal/academics/years/${ay.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Could not delete academic year.', {
          id: toastId,
        });
        return;
      }
      await refreshAll();
      setYearModalOpen(false);
      setConfirmDeleteYear(false);
      toast.success(`Academic year ${ay.name} removed.`, { id: toastId });
    } catch {
      toast.error('Network error deleting academic year.', { id: toastId });
    } finally {
      setSavingYear(false);
    }
  }

  function toggleSectionPreset(sec: string) {
    setSelectedSections((prev) =>
      prev.includes(sec) ? prev.filter((s) => s !== sec) : [...prev, sec]
    );
  }

  async function handleCreateClasses(e: React.FormEvent) {
    e.preventDefault();
    const extra = customSection
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    const combinedSections = Array.from(new Set([...selectedSections, ...extra]));

    if (!newGrade.trim()) {
      toast.error('Enter or select a class/grade.');
      return;
    }
    if (combinedSections.length === 0) {
      toast.error('Select at least one section (e.g. A, B).');
      return;
    }

    setSavingClass(true);
    const toastId = toast.loading(
      `Adding Class ${newGrade} (${combinedSections.join(', ')})...`
    );

    try {
      const res = await fetch('/api/principal/academics/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          grade: newGrade.trim(),
          sections: combinedSections,
          academic_year_id: activeYear?.id ?? null,
          room_no: newRoom.trim() || null,
          capacity: Number(newCapacity) || 40,
          class_teacher_id:
            combinedSections.length === 1 && newTeacherId ? newTeacherId : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Could not create class sections.', {
          id: toastId,
        });
        return;
      }

      await refreshAll();
      setAddClassOpen(false);
      setCustomSection('');
      setNewRoom('');
      setNewTeacherId('');
      toast.success(
        `Created ${data.created} class section(s)${
          data.skipped ? ` (${data.skipped} already existed)` : ''
        }.`,
        { id: toastId }
      );
    } catch {
      toast.error('Network error creating class sections.', { id: toastId });
    } finally {
      setSavingClass(false);
    }
  }

  async function handleQuickAssignTeacher(
    cls: SchoolClassRow,
    teacherId: string
  ) {
    setBusyId(cls.id);
    const nextId = teacherId === 'NONE' ? null : teacherId;
    const teacherName = nextId ? facultyById.get(nextId)?.full_name : null;
    const toastId = toast.loading(
      teacherName
        ? `Assigning ${teacherName} to Class ${cls.class_section}...`
        : `Unassigning teacher from Class ${cls.class_section}...`
    );

    try {
      const res = await fetch(`/api/principal/academics/classes/${cls.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ class_teacher_id: nextId }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Could not assign teacher.', { id: toastId });
        return;
      }

      await refreshAll();
      toast.success(
        teacherName
          ? `${teacherName} is now class teacher of Class ${cls.class_section}.`
          : `Class ${cls.class_section} teacher unassigned.`,
        { id: toastId }
      );
    } catch {
      toast.error('Network error assigning teacher.', { id: toastId });
    } finally {
      setBusyId(null);
    }
  }

  function openEditClassModal(cls: SchoolClassRow) {
    setConfirmDeleteClass(false);
    setEditClassTarget(cls);
    setEditClassForm({
      room_no: cls.room_no || '',
      capacity: String(cls.capacity),
      class_teacher_id: cls.class_teacher_id || '',
    });
  }

  async function handleSaveEditClass(e: React.FormEvent) {
    e.preventDefault();
    if (!editClassTarget) return;

    setSavingEditClass(true);
    const toastId = toast.loading(
      `Updating Class ${editClassTarget.class_section}...`
    );

    try {
      const res = await fetch(
        `/api/principal/academics/classes/${editClassTarget.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            room_no: editClassForm.room_no.trim() || null,
            capacity: Number(editClassForm.capacity) || 40,
            class_teacher_id: editClassForm.class_teacher_id || null,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Could not update class.', { id: toastId });
        return;
      }

      await refreshAll();
      setEditClassTarget(null);
      toast.success(`Updated Class ${editClassTarget.class_section}.`, {
        id: toastId,
      });
    } catch {
      toast.error('Network error updating class.', { id: toastId });
    } finally {
      setSavingEditClass(false);
    }
  }

  async function handleDeleteClass(cls: SchoolClassRow) {
    if (!confirmDeleteClass) {
      setConfirmDeleteClass(true);
      return;
    }

    setSavingEditClass(true);
    const toastId = toast.loading(`Deleting Class ${cls.class_section}...`);
    try {
      const res = await fetch(`/api/principal/academics/classes/${cls.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Could not delete class.', { id: toastId });
        return;
      }

      await refreshAll();
      setEditClassTarget(null);
      setConfirmDeleteClass(false);
      toast.success(`Class ${cls.class_section} removed.`, { id: toastId });
    } catch {
      toast.error('Network error deleting class.', { id: toastId });
    } finally {
      setSavingEditClass(false);
    }
  }

  const activeProgress = activeYear
    ? computeProgressPct(activeYear.start_date, activeYear.end_date)
    : 0;

  return (
    <div className="space-y-5 min-w-0">
      {/* Header & Action Buttons */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#101A1A]">
            Academic Years &amp; Classes Setup
          </h2>
          <p className="text-xs sm:text-sm text-[#556666] mt-0.5">
            Define school session start &amp; end dates, configure classes and sections, and link class teachers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openNewYearModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white hover:bg-[#F3F7F7] px-3.5 py-2.5 text-xs font-semibold text-[#556666] surface-card transition cursor-pointer"
          >
            <CalendarRange className="h-3.5 w-3.5 text-[#016563]" />
            <span>New Academic Year</span>
          </button>

          <button
            type="button"
            onClick={() => setAddClassOpen(true)}
            className="btn-3d-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Add Class / Sections</span>
          </button>
        </div>
      </div>

      {/* 4 Borderless KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="rounded-[20px] surface-card p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Active Session
            </p>
            <span className="h-8 w-8 rounded-xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center shrink-0">
              <Calendar className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-xl font-bold text-[#016563] font-mono truncate">
            {activeYear ? `AY ${activeYear.name}` : 'Not Set'}
          </p>
          <p className="text-[11px] text-[#7C8C8C] mt-0.5 truncate">
            {activeYear
              ? `${activeProgress}% elapsed`
              : 'Create your first academic year'}
          </p>
        </div>

        <div className="rounded-[20px] surface-card p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Classes &amp; Sections
            </p>
            <span className="h-8 w-8 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
              <Layers className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-[#101A1A] font-mono">
            {kpis.totalClasses}
          </p>
          <p className="text-[11px] text-[#7C8C8C] mt-0.5 truncate">
            Configured sections
          </p>
        </div>

        <div className="rounded-[20px] surface-card p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Seat Utilization
            </p>
            <span className="h-8 w-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-[#101A1A] font-mono truncate">
            {kpis.totalEnrolled}
            <span className="text-sm font-normal text-[#94A3A3]">
              /{kpis.totalCapacity}
            </span>
          </p>
          <p className="text-[11px] text-[#7C8C8C] mt-0.5 truncate">
            Enrolled vs. total seats
          </p>
        </div>

        <div className="rounded-[20px] surface-card p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Class Teachers
            </p>
            <span className="h-8 w-8 rounded-xl bg-[#FEF5E2] text-[#B87D14] flex items-center justify-center shrink-0">
              <GraduationCap className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-[#101A1A] font-mono">
            {kpis.assignedTeachers}
            <span className="text-sm font-normal text-[#94A3A3]">
              /{kpis.totalClasses}
            </span>
          </p>
          <p className="text-[11px] text-[#7C8C8C] mt-0.5 truncate">
            Sections with teacher linked
          </p>
        </div>
      </section>

      {/* Main Split Grid: Academic Years (Left 4 cols) + Classes & Sections (Right 8 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* ACADEMIC YEARS PANEL */}
        <section className="xl:col-span-4 rounded-[22px] surface-card overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-[#EEF3F3] flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#101A1A] flex items-center gap-2">
                <CalendarRange className="h-4 w-4 text-[#016563]" />
                Academic Years
              </h3>
              <p className="text-[11px] text-[#7C8C8C] mt-0.5">
                Start &amp; end schedule per session
              </p>
            </div>
            <button
              type="button"
              onClick={openNewYearModal}
              className="rounded-xl bg-[#E7F3F2] hover:bg-[#D8ECEB] px-3 py-1.5 text-xs font-semibold text-[#016563] cursor-pointer"
            >
              + Add
            </button>
          </div>

          <div className="p-4 space-y-3">
            {years.length === 0 ? (
              <div className="py-8 text-center space-y-2.5">
                <p className="text-xs font-semibold text-[#101A1A]">
                  No academic year configured yet
                </p>
                <p className="text-xs text-[#7C8C8C]">
                  Add your current session (e.g. 2026-27) with start and end dates.
                </p>
                <button
                  type="button"
                  onClick={openNewYearModal}
                  className="btn-3d-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create 2026-27 Session
                </button>
              </div>
            ) : (
              years.map((ay) => {
                const progress = computeProgressPct(ay.start_date, ay.end_date);
                const isBusy = busyId === ay.id;

                return (
                  <div
                    key={ay.id}
                    className={`rounded-2xl p-4 space-y-3 transition ${
                      ay.is_active
                        ? 'bg-[#EEF6F6] ring-1 ring-[#B8DCDA]'
                        : 'bg-[#F6F9F9]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-bold text-[#101A1A] font-mono">
                            AY {ay.name}
                          </h4>
                          {ay.is_active && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#016563] px-2 py-0.5 text-[10px] font-bold text-white">
                              <CheckCircle2 className="h-3 w-3" />
                              Active
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#556666] mt-1">
                          {formatDisplayDate(ay.start_date)} →{' '}
                          {formatDisplayDate(ay.end_date)}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => openEditYearModal(ay)}
                        aria-label={`Edit ${ay.name}`}
                        className="h-8 w-8 rounded-xl bg-white hover:bg-[#E7F3F2] text-[#556666] hover:text-[#016563] flex items-center justify-center shrink-0 shadow-2xs cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {ay.is_active ? (
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] font-semibold text-[#016563]">
                          <span>Session Timeline</span>
                          <span className="font-mono">{progress}%</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-white overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#016563]"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleActivateYear(ay)}
                        className="w-full rounded-xl bg-white hover:bg-[#E7F3F2] px-3 py-1.5 text-xs font-semibold text-[#016563] shadow-2xs transition cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? 'Switching...' : 'Set as Active Session'}
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* CLASSES & SECTIONS PANEL */}
        <section className="xl:col-span-8 rounded-[22px] surface-card overflow-hidden min-w-0">
          <div className="p-4 sm:p-5 border-b border-[#EEF3F3] flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#101A1A] flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#016563]" />
                Classes &amp; Sections ({filteredClasses.length})
              </h3>
              <p className="text-[11px] text-[#7C8C8C] mt-0.5">
                Assign rooms, seat capacities &amp; class teachers directly
              </p>
            </div>

            <div className="relative flex-1 sm:max-w-xs">
              <Search className="h-4 w-4 text-[#839494] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                placeholder="Search class, room, or teacher..."
                value={classSearch}
                onChange={(e) => setClassSearch(e.target.value)}
                className="w-full rounded-xl bg-[#F4F7F7] focus:bg-white border border-transparent focus:border-[#016563] pl-10 pr-3.5 py-2 text-xs sm:text-sm text-[#101A1A] placeholder:text-[#839494] focus:outline-none focus:ring-3 focus:ring-[#016563]/12 transition"
              />
            </div>
          </div>

          {filteredClasses.length === 0 ? (
            <div className="px-6 py-14 text-center flex flex-col items-center gap-3">
              <div className="h-12 w-12 rounded-2xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center">
                <Layers className="h-6 w-6" />
              </div>
              <div>
                <p className="text-sm font-bold text-[#101A1A]">
                  {classes.length === 0
                    ? 'No classes or sections added yet'
                    : 'No classes match your search'}
                </p>
                <p className="text-xs text-[#647474] mt-1 max-w-sm">
                  {classes.length === 0
                    ? 'Add classes with multiple sections at once (for example, Class 7 with Sections A, B, C).'
                    : 'Try clearing your search query.'}
                </p>
              </div>
              {classes.length === 0 && (
                <button
                  type="button"
                  onClick={() => setAddClassOpen(true)}
                  className="mt-1 btn-3d-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  Add First Class &amp; Sections
                </button>
              )}
            </div>
          ) : (
            <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredClasses.map((cls) => {
                const enrolled = studentCounts[cls.class_section] || 0;
                const fillPct =
                  cls.capacity > 0
                    ? Math.min(100, Math.round((enrolled / cls.capacity) * 100))
                    : 0;
                const isBusy = busyId === cls.id;

                return (
                  <div
                    key={cls.id}
                    className="rounded-2xl bg-[#F6F9F9] hover:bg-[#F0F7F7] p-4 space-y-3.5 transition"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="h-10 w-10 rounded-xl bg-[#016563] text-white text-xs font-bold font-mono flex items-center justify-center shrink-0 shadow-xs">
                          {cls.class_section}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#101A1A] truncate">
                            Class {cls.grade} · Section {cls.section}
                          </p>
                          <p className="text-[11px] text-[#647474] flex items-center gap-1.5 mt-0.5">
                            <Building className="h-3 w-3 text-[#016563]" />
                            {cls.room_no ? `Room ${cls.room_no}` : 'Room not assigned'}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => openEditClassModal(cls)}
                        aria-label={`Edit Class ${cls.class_section}`}
                        className="h-8 w-8 rounded-xl bg-white hover:bg-[#E7F3F2] text-[#556666] hover:text-[#016563] flex items-center justify-center shrink-0 shadow-2xs cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {/* Capacity Progress */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#556666] font-medium">
                          Enrolled Strength
                        </span>
                        <span className="font-mono font-bold text-[#101A1A]">
                          {enrolled}/{cls.capacity} ({fillPct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            fillPct >= 95 ? 'bg-amber-500' : 'bg-[#016563]'
                          }`}
                          style={{ width: `${fillPct}%` }}
                        />
                      </div>
                    </div>

                    {/* Inline Class Teacher Selector */}
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] font-semibold text-[#556666] shrink-0">
                        Class Teacher
                      </span>
                      <select
                        disabled={isBusy}
                        value={cls.class_teacher_id || 'NONE'}
                        onChange={(e) =>
                          handleQuickAssignTeacher(cls, e.target.value)
                        }
                        aria-label={`Assign teacher for Class ${cls.class_section}`}
                        className="max-w-[190px] rounded-xl bg-white px-2.5 py-1.5 text-xs font-semibold text-[#101A1A] shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#016563]/20 cursor-pointer disabled:opacity-50 truncate"
                      >
                        <option value="NONE">Unassigned</option>
                        {faculty.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.full_name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* CENTERED MODAL 1: Add / Edit Academic Year */}
      {yearModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ay-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#101A1A]/50 backdrop-blur-[3px]"
          onClick={() => setYearModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[480px] max-h-[90vh] flex flex-col rounded-[26px] bg-white border border-[#DCE4E4] card-3d overflow-hidden"
          >
            <div className="px-6 py-5 border-b border-[#EDF2F2] bg-[#FAFDFD] flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="h-10 w-10 rounded-2xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center shrink-0">
                  <CalendarRange className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="ay-modal-title"
                    className="text-base font-bold text-[#101A1A]"
                  >
                    {editingYear ? 'Edit Academic Year' : 'New Academic Year'}
                  </h3>
                  <p className="text-xs text-[#647474] mt-0.5 truncate">
                    Set the official session start and end dates.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setYearModalOpen(false)}
                aria-label="Close modal"
                className="h-9 w-9 rounded-full bg-[#F2F6F6] hover:bg-[#E5EEEE] text-[#556666] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveYear} className="flex flex-col min-h-0">
              <div className="p-6 space-y-4 overflow-y-auto">
                <div>
                  <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                    Session Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    required
                    autoFocus
                    placeholder="e.g. 2026-27"
                    value={yearForm.name}
                    onChange={(e) =>
                      setYearForm({ ...yearForm, name: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm font-mono font-semibold text-[#101A1A] focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Start Date <span className="text-rose-500">*</span>
                    </label>
                    <input
                      required
                      type="date"
                      value={yearForm.start_date}
                      onChange={(e) =>
                        setYearForm({ ...yearForm, start_date: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm font-mono text-[#101A1A] focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      End Date <span className="text-rose-500">*</span>
                    </label>
                    <input
                      required
                      type="date"
                      value={yearForm.end_date}
                      onChange={(e) =>
                        setYearForm({ ...yearForm, end_date: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm font-mono text-[#101A1A] focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14"
                    />
                  </div>
                </div>

                {(!editingYear || !editingYear.is_active) && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={yearForm.is_active}
                    onClick={() =>
                      setYearForm({
                        ...yearForm,
                        is_active: !yearForm.is_active,
                      })
                    }
                    className="w-full flex items-center justify-between gap-3 rounded-2xl bg-[#F4F8F8] hover:bg-[#ECF4F4] px-4 py-3 text-left transition cursor-pointer"
                  >
                    <div>
                      <span className="block text-xs font-bold text-[#101A1A]">
                        Set as Active Academic Year
                      </span>
                      <span className="block text-[11px] text-[#647474]">
                        Used as the active session across school records
                      </span>
                    </div>
                    <span
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                        yearForm.is_active ? 'bg-[#016563]' : 'bg-[#CBD6D6]'
                      }`}
                    >
                      <span
                        className={`inline-block h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform ${
                          yearForm.is_active ? 'translate-x-5.5' : 'translate-x-1'
                        }`}
                      />
                    </span>
                  </button>
                )}
              </div>

              <div className="px-6 py-4 border-t border-[#EDF2F2] bg-[#FAFDFD] flex flex-wrap items-center justify-between gap-2.5">
                {editingYear && !editingYear.is_active ? (
                  <button
                    type="button"
                    disabled={savingYear}
                    onClick={() => handleDeleteYear(editingYear)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                      confirmDeleteYear
                        ? 'bg-rose-600 text-white'
                        : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                    }`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {confirmDeleteYear ? 'Confirm Delete?' : 'Delete'}
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setYearModalOpen(false)}
                    className="rounded-xl bg-white hover:bg-[#EFF4F4] border border-[#DCE4E4] px-4 py-2.5 text-xs font-semibold text-[#556666] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingYear}
                    className="btn-3d-brand inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-60 cursor-pointer"
                  >
                    {savingYear && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    {savingYear
                      ? 'Saving...'
                      : editingYear
                      ? 'Save Changes'
                      : 'Create Session'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CENTERED MODAL 2: Add Class & Multiple Sections */}
      {addClassOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-class-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#101A1A]/50 backdrop-blur-[3px]"
          onClick={() => setAddClassOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[540px] max-h-[90vh] flex flex-col rounded-[26px] bg-white border border-[#DCE4E4] card-3d overflow-hidden"
          >
            <div className="px-6 py-5 border-b border-[#EDF2F2] bg-[#FAFDFD] flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="h-10 w-10 rounded-2xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center shrink-0">
                  <Layers className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="add-class-title"
                    className="text-base font-bold text-[#101A1A]"
                  >
                    Add Class &amp; Sections
                  </h3>
                  <p className="text-xs text-[#647474] mt-0.5 truncate">
                    Create one or multiple sections (e.g. 8A, 8B, 8C) in one step.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAddClassOpen(false)}
                aria-label="Close modal"
                className="h-9 w-9 rounded-full bg-[#F2F6F6] hover:bg-[#E5EEEE] text-[#556666] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleCreateClasses}
              className="flex flex-col min-h-0"
            >
              <div className="p-6 space-y-4 overflow-y-auto">
                <div>
                  <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                    Class / Grade <span className="text-rose-500">*</span>
                  </label>
                  <input
                    required
                    list="grade-presets-list"
                    placeholder="e.g. 7, 10, Nursery, UKG"
                    value={newGrade}
                    onChange={(e) => setNewGrade(e.target.value)}
                    className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#101A1A] focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14"
                  />
                  <datalist id="grade-presets-list">
                    {GRADE_PRESETS.map((g) => (
                      <option key={g} value={g} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#3E4E4E] mb-2">
                    Select Sections <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {SECTION_PRESETS.map((sec) => {
                      const active = selectedSections.includes(sec);
                      return (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => toggleSectionPreset(sec)}
                          className={`h-10 min-w-12 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
                            active
                              ? 'bg-[#016563] text-white shadow-xs'
                              : 'bg-[#F3F7F7] text-[#556666] hover:bg-[#E7F3F2]'
                          }`}
                        >
                          Sec {sec}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    placeholder="Optional custom sections (comma-separated, e.g. F, Science)"
                    value={customSection}
                    onChange={(e) => setCustomSection(e.target.value)}
                    className="mt-2.5 w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2 text-xs text-[#101A1A] focus:border-[#016563] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Room Number (Optional)
                    </label>
                    <input
                      placeholder="e.g. 204 / Block B"
                      value={newRoom}
                      onChange={(e) => setNewRoom(e.target.value)}
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm text-[#101A1A] focus:border-[#016563] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Max Capacity per Section
                    </label>
                    <input
                      required
                      type="number"
                      min="1"
                      max="200"
                      value={newCapacity}
                      onChange={(e) => setNewCapacity(e.target.value)}
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm font-mono text-[#101A1A] focus:border-[#016563] focus:outline-none"
                    />
                  </div>
                </div>

                {selectedSections.length === 1 && !customSection.trim() && (
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Class Teacher (Optional)
                    </label>
                    <select
                      value={newTeacherId}
                      onChange={(e) => setNewTeacherId(e.target.value)}
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm text-[#101A1A] focus:border-[#016563] focus:outline-none"
                    >
                      <option value="">Assign later</option>
                      {faculty.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.full_name}
                          {f.assigned_class ? ` (Currently ${f.assigned_class})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="px-6 py-4 border-t border-[#EDF2F2] bg-[#FAFDFD] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setAddClassOpen(false)}
                  className="rounded-xl bg-white hover:bg-[#EFF4F4] border border-[#DCE4E4] px-4 py-2.5 text-xs font-semibold text-[#556666] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingClass}
                  className="btn-3d-brand inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-60 cursor-pointer"
                >
                  {savingClass && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  {savingClass ? 'Creating...' : 'Create Sections'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CENTERED MODAL 3: Edit / Delete Class Section */}
      {editClassTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-class-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#101A1A]/50 backdrop-blur-[3px]"
          onClick={() => {
            setEditClassTarget(null);
            setConfirmDeleteClass(false);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[460px] max-h-[90vh] flex flex-col rounded-[26px] bg-white border border-[#DCE4E4] card-3d overflow-hidden"
          >
            <div className="px-6 py-5 border-b border-[#EDF2F2] bg-[#FAFDFD] flex items-center justify-between gap-4">
              <div>
                <h3
                  id="edit-class-title"
                  className="text-base font-bold text-[#101A1A]"
                >
                  Edit Class {editClassTarget.class_section}
                </h3>
                <p className="text-xs text-[#647474] mt-0.5">
                  Update classroom number, seat capacity, or class teacher.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditClassTarget(null);
                  setConfirmDeleteClass(false);
                }}
                aria-label="Close modal"
                className="h-9 w-9 rounded-full bg-[#F2F6F6] hover:bg-[#E5EEEE] text-[#556666] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveEditClass}
              className="flex flex-col min-h-0"
            >
              <div className="p-6 space-y-4 overflow-y-auto">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Room Number
                    </label>
                    <input
                      placeholder="e.g. 204"
                      value={editClassForm.room_no}
                      onChange={(e) =>
                        setEditClassForm({
                          ...editClassForm,
                          room_no: e.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm text-[#101A1A] focus:border-[#016563] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Capacity
                    </label>
                    <input
                      required
                      type="number"
                      min="1"
                      max="200"
                      value={editClassForm.capacity}
                      onChange={(e) =>
                        setEditClassForm({
                          ...editClassForm,
                          capacity: e.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm font-mono text-[#101A1A] focus:border-[#016563] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                    Class Teacher
                  </label>
                  <select
                    value={editClassForm.class_teacher_id}
                    onChange={(e) =>
                      setEditClassForm({
                        ...editClassForm,
                        class_teacher_id: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm text-[#101A1A] focus:border-[#016563] focus:outline-none"
                  >
                    <option value="">Unassigned</option>
                    {faculty.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.full_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="px-6 py-4 border-t border-[#EDF2F2] bg-[#FAFDFD] flex flex-wrap items-center justify-between gap-2.5">
                <button
                  type="button"
                  disabled={savingEditClass}
                  onClick={() => handleDeleteClass(editClassTarget)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                    confirmDeleteClass
                      ? 'bg-rose-600 text-white'
                      : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                  }`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {confirmDeleteClass ? 'Confirm Delete?' : 'Delete'}
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditClassTarget(null);
                      setConfirmDeleteClass(false);
                    }}
                    className="rounded-xl bg-white hover:bg-[#EFF4F4] border border-[#DCE4E4] px-4 py-2.5 text-xs font-semibold text-[#556666] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingEditClass}
                    className="btn-3d-brand inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-60 cursor-pointer"
                  >
                    {savingEditClass && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    {savingEditClass ? 'Saving...' : 'Save Changes'}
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
