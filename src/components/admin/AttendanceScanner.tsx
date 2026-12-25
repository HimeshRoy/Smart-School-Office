'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ImagePlus,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Users,
  X,
  ZoomIn,
} from 'lucide-react';
import { toast } from 'sonner';

interface ClassStudent {
  id: string;
  roll_no: string;
  name: string;
  parent_name: string;
  parent_whatsapp: string;
}

interface ScanResponse {
  storage_path: string;
  preview_url: string | null;
  class_section: string;
  date: string;
  ai_mode: 'gemini' | 'manual_fallback';
  notes: string;
  detected_absent_rolls: string[];
  students: ClassStudent[];
}

interface ConfirmResult {
  saved_count: number;
  present_count: number;
  absent_count: number;
  whatsapp_results: {
    studentName: string;
    to: string;
    mode: 'live' | 'sandbox';
    delivered: boolean;
    error?: string;
  }[];
}

function toLocalIsoDate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function AttendanceScanner({ classes }: { classes: string[] }) {
  const sortedClasses = useMemo(
    () =>
      [...classes].sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true })
      ),
    [classes]
  );

  const [selectedClass, setSelectedClass] = useState(sortedClasses[0] || '7A');
  const [date, setDate] = useState(() => toLocalIsoDate(new Date()));
  const [file, setFile] = useState<File | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [scanning, setScanning] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [scanData, setScanData] = useState<ScanResponse | null>(null);
  const [absentIds, setAbsentIds] = useState<Set<string>>(new Set());
  const [studentQuery, setStudentQuery] = useState('');
  const [confirmResult, setConfirmResult] = useState<ConfirmResult | null>(null);
  const [zoomOpen, setZoomOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync local date on mount
  useEffect(() => {
    setDate(toLocalIsoDate(new Date()));
  }, []);

  // Manage local object URL safely
  useEffect(() => {
    if (!file) {
      setLocalPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setLocalPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // Escape closes zoom modal
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setZoomOpen(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const currentStep = confirmResult ? 3 : scanData ? 2 : 1;

  const sortedStudents = useMemo(() => {
    if (!scanData) return [];
    const q = studentQuery.trim().toLowerCase();
    return [...scanData.students]
      .sort((a, b) =>
        a.roll_no.localeCompare(b.roll_no, undefined, { numeric: true })
      )
      .filter((s) => {
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.roll_no.toLowerCase().includes(q) ||
          s.parent_name.toLowerCase().includes(q)
        );
      });
  }, [scanData, studentQuery]);

  function handleSelectFile(nextFile: File | null) {
    if (!nextFile) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(nextFile.type)) {
      toast.error('Please upload a JPG, PNG, or WebP register photo.');
      return;
    }
    if (nextFile.size > 5 * 1024 * 1024) {
      toast.error('Image must be 5 MB or smaller.');
      return;
    }
    setFile(nextFile);
  }

  async function handleScan(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      toast.error('Capture or select a paper register photo first.');
      return;
    }

    setScanning(true);
    setConfirmResult(null);
    const toastId = toast.loading(
      `Scanning Class ${selectedClass} register with Vision AI...`
    );

    try {
      const fd = new FormData();
      fd.append('photo', file);
      fd.append('class_section', selectedClass);
      fd.append('date', date);

      const res = await fetch('/api/attendance/scan', {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Failed to scan register photo.', {
          id: toastId,
        });
        return;
      }

      const parsed = data as ScanResponse;
      setScanData(parsed);
      setStudentQuery('');

      const rollSet = new Set(parsed.detected_absent_rolls);
      const initialAbsent = new Set(
        parsed.students
          .filter((s) => rollSet.has(String(s.roll_no).trim()))
          .map((s) => s.id)
      );
      setAbsentIds(initialAbsent);

      toast.success(
        parsed.ai_mode === 'gemini'
          ? `Vision AI detected ${initialAbsent.size} absent student(s). Verify before sending.`
          : 'Register photo uploaded. Tap any absent student below to verify.',
        { id: toastId }
      );
    } catch {
      toast.error('Network error while uploading register photo.', {
        id: toastId,
      });
    } finally {
      setScanning(false);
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

  async function handleConfirm() {
    if (!scanData) return;
    setConfirming(true);
    const toastId = toast.loading(
      `Saving Class ${scanData.class_section} attendance & dispatching ${absentIds.size} alert(s)...`
    );

    try {
      const res = await fetch('/api/attendance/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          class_section: scanData.class_section,
          date: scanData.date,
          register_photo_url: scanData.storage_path,
          absent_student_ids: Array.from(absentIds),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Failed to confirm attendance.', {
          id: toastId,
        });
        return;
      }

      const parsed = data as ConfirmResult;
      setConfirmResult(parsed);
      toast.success(
        `Saved (${parsed.present_count} Present, ${parsed.absent_count} Absent) & alerts dispatched.`,
        { id: toastId }
      );
    } catch {
      toast.error('Network error while confirming attendance.', { id: toastId });
    } finally {
      setConfirming(false);
    }
  }

  function handleResetForNextClass() {
    setFile(null);
    setScanData(null);
    setAbsentIds(new Set());
    setConfirmResult(null);
    setStudentQuery('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  const activePreviewUrl = scanData?.preview_url || localPreview;

  return (
    <div className="space-y-5 min-w-0">
      {/* Page Header + 3-Step Indicator */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#101A1A]">
            Attendance Photo-to-Track
          </h2>
          <p className="text-xs sm:text-sm text-[#556666] mt-0.5">
            Snap the Period-1 paper register, confirm absentees in 5 seconds, and notify parents on WhatsApp.
          </p>
        </div>

        {/* Compact Stepper Pill */}
        <div className="inline-flex items-center gap-1.5 rounded-2xl bg-white p-1.5 surface-card self-start lg:self-auto">
          {[
            { step: 1, label: 'Capture' },
            { step: 2, label: '1-Tap Verify' },
            { step: 3, label: 'Sent' },
          ].map((item) => {
            const done = currentStep > item.step;
            const active = currentStep === item.step;
            return (
              <span
                key={item.step}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#016563] text-white shadow-2xs'
                    : done
                    ? 'bg-[#E7F3F2] text-[#016563]'
                    : 'text-[#839494]'
                }`}
              >
                <span className="font-mono text-[11px]">{item.step}.</span>
                <span>{item.label}</span>
              </span>
            );
          })}
        </div>
      </div>

      {/* Step 1: Register Capture Form */}
      <form
        onSubmit={handleScan}
        className="rounded-[22px] surface-card p-5 sm:p-6 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-3">
            <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
              Class &amp; Section
            </label>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="w-full rounded-xl bg-[#F4F7F7] hover:bg-[#ECF2F2] border border-transparent focus:border-[#016563] focus:bg-white px-3.5 py-2.5 text-sm font-semibold text-[#101A1A] focus:outline-none focus:ring-3 focus:ring-[#016563]/14 transition cursor-pointer"
            >
              {sortedClasses.length === 0 ? (
                <option value="7A">7A (Add students first)</option>
              ) : (
                sortedClasses.map((c) => (
                  <option key={c} value={c}>
                    Class {c}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="lg:col-span-3">
            <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
              Attendance Date
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-xl bg-[#F4F7F7] hover:bg-[#ECF2F2] border border-transparent focus:border-[#016563] focus:bg-white px-3.5 py-2.5 text-sm font-mono text-[#101A1A] focus:outline-none focus:ring-3 focus:ring-[#016563]/14 transition"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-6 flex flex-wrap items-center justify-end gap-2.5">
            {scanData && (
              <button
                type="button"
                onClick={handleResetForNextClass}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#F3F7F7] hover:bg-[#E7EFEF] px-3.5 py-2.5 text-xs font-semibold text-[#556666] transition cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reset
              </button>
            )}
            <button
              type="submit"
              disabled={scanning || !file}
              className="btn-3d-brand w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl disabled:opacity-50 px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
              {scanning ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Scanning Register...
                </>
              ) : (
                <>
                  <Camera className="h-4 w-4" />
                  Scan Register Photo
                </>
              )}
            </button>
          </div>
        </div>

        {/* Drag-and-Drop / Camera Upload Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleSelectFile(e.dataTransfer.files?.[0] ?? null);
          }}
          className={`relative rounded-2xl border-2 border-dashed transition p-4 sm:p-5 ${
            isDragging
              ? 'border-[#016563] bg-[#E7F3F2]/70'
              : file
              ? 'border-[#B8DCDA] bg-[#F4FAFA]'
              : 'border-[#D1DDDD] bg-[#F7FAFA] hover:border-[#016563]/60'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            onChange={(e) => handleSelectFile(e.target.files?.[0] ?? null)}
            className="hidden"
          />

          {file && localPreview ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={localPreview}
                  alt="Selected register preview"
                  className="h-14 w-14 rounded-xl object-cover ring-1 ring-[#DCE4E4] shrink-0 bg-white"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#101A1A] truncate">
                    {file.name}
                  </p>
                  <p className="text-xs text-[#647474] mt-0.5">
                    {(file.size / 1024).toFixed(0)} KB · Ready to scan for Class{' '}
                    <span className="font-semibold text-[#016563]">
                      {selectedClass}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-xl bg-white hover:bg-[#EFF4F4] border border-[#DCE4E4] px-3 py-2 text-xs font-semibold text-[#3E4E4E] cursor-pointer"
                >
                  Change Photo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  aria-label="Remove photo"
                  className="h-8 w-8 rounded-xl bg-white hover:bg-rose-50 border border-[#DCE4E4] text-[#647474] hover:text-rose-600 flex items-center justify-center cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex flex-col sm:flex-row items-center justify-center gap-3 py-3 text-center sm:text-left cursor-pointer"
            >
              <span className="h-11 w-11 rounded-2xl bg-white text-[#016563] flex items-center justify-center shadow-xs shrink-0">
                <ImagePlus className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-[#101A1A]">
                  Click to snap or upload paper register photo
                </p>
                <p className="text-xs text-[#647474] mt-0.5">
                  Supports JPG, PNG, or WebP up to 5 MB · Drag &amp; drop also works
                </p>
              </div>
            </button>
          )}
        </div>
      </form>

      {/* Step 2: Mandatory 1-Tap Office Verification */}
      {scanData && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Uploaded Register Preview with Zoom Lightbox */}
          <section className="lg:col-span-5 rounded-[22px] surface-card p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#101A1A]">
                Uploaded Register
              </h3>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E7F3F2] px-2.5 py-1 text-[11px] font-semibold text-[#016563]">
                <Sparkles className="h-3 w-3" />
                {scanData.ai_mode === 'gemini'
                  ? 'Gemini Vision Active'
                  : 'Manual Verify Mode'}
              </span>
            </div>

            {activePreviewUrl && (
              <div className="relative group rounded-2xl overflow-hidden bg-[#F4F7F7]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activePreviewUrl}
                  alt="Uploaded attendance register"
                  onClick={() => setZoomOpen(true)}
                  className="w-full max-h-[380px] object-contain cursor-zoom-in"
                />
                <button
                  type="button"
                  onClick={() => setZoomOpen(true)}
                  className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-xl bg-[#101A1A]/75 hover:bg-[#101A1A] text-white px-3 py-1.5 text-xs font-medium backdrop-blur-xs transition cursor-pointer"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                  Zoom
                </button>
              </div>
            )}

            <p className="text-xs text-[#556666] bg-[#F4F8F8] rounded-xl p-3.5 leading-relaxed">
              {scanData.notes}
            </p>
          </section>

          {/* Right: 1-Tap Absentee Confirmation Roster */}
          <section className="lg:col-span-7 rounded-[22px] surface-card p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-[#101A1A]">
                    1-Tap Verification · Class {scanData.class_section}
                  </h3>
                  <p className="text-xs text-[#647474] mt-0.5">
                    Tap any student to switch Present / Absent. Only marked absentees receive WhatsApp alerts.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="rounded-xl bg-[#E7F3F2] px-2.5 py-1 text-xs font-bold text-[#016563] font-mono">
                    {scanData.students.length - absentIds.size} P
                  </span>
                  <span className="rounded-xl bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700 font-mono">
                    {absentIds.size} A
                  </span>
                </div>
              </div>

              {/* Quick Filter + Mark All Present */}
              <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
                <div className="relative flex-1">
                  <Search className="h-4 w-4 text-[#839494] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    placeholder="Filter by name or roll no..."
                    value={studentQuery}
                    onChange={(e) => setStudentQuery(e.target.value)}
                    className="w-full rounded-xl bg-[#F4F7F7] focus:bg-white border border-transparent focus:border-[#016563] pl-9 pr-3 py-2 text-xs sm:text-sm text-[#101A1A] placeholder:text-[#839494] focus:outline-none transition"
                  />
                </div>
                {absentIds.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setAbsentIds(new Set())}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#F4F7F7] hover:bg-[#E7EFEF] px-3 py-2 text-xs font-semibold text-[#556666] shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Mark All Present
                  </button>
                )}
              </div>

              {/* Student Toggle Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
                {sortedStudents.map((student) => {
                  const isAbsent = absentIds.has(student.id);
                  return (
                    <button
                      key={student.id}
                      type="button"
                      onClick={() => toggleAbsent(student.id)}
                      className={`flex items-center justify-between gap-2 rounded-2xl px-3.5 py-3 text-left transition-all cursor-pointer ${
                        isAbsent
                          ? 'bg-rose-50 ring-1 ring-rose-300 text-rose-950'
                          : 'bg-[#F6F9F9] hover:bg-[#ECF4F4] text-[#101A1A]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">
                          <span className="font-mono text-xs text-[#647474] mr-1.5">
                            #{student.roll_no}
                          </span>
                          {student.name}
                        </p>
                        <p className="text-[11px] text-[#647474] truncate mt-0.5">
                          Parent: {student.parent_name}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold tracking-wide ${
                          isAbsent
                            ? 'bg-rose-600 text-white'
                            : 'bg-white text-[#016563] shadow-2xs'
                        }`}
                      >
                        {isAbsent ? 'ABSENT' : 'PRESENT'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Confirm Footer Bar */}
            <div className="pt-4 border-t border-[#EEF3F3] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-[#556666]">
                <Users className="h-4 w-4 text-[#016563]" />
                <span>
                  Date: <strong className="font-mono text-[#101A1A]">{scanData.date}</strong> ·{' '}
                  <strong className="text-[#016563]">
                    {scanData.students.length - absentIds.size} Present
                  </strong>{' '}
                  ·{' '}
                  <strong className="text-rose-700">{absentIds.size} Absent</strong>
                </span>
              </div>

              <button
                type="button"
                disabled={confirming}
                onClick={handleConfirm}
                className="btn-3d-brand w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl disabled:opacity-50 px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
              >
                {confirming ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving &amp; Dispatching...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    Confirm &amp; Send Alerts ({absentIds.size})
                  </>
                )}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Step 3: Live Confirmation & WhatsApp Dispatch Log */}
      {confirmResult && (
        <section className="rounded-[22px] surface-card p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="h-10 w-10 rounded-2xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center shrink-0">
                <CheckCircle2 className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-[#101A1A]">
                  Attendance Saved Successfully
                </h3>
                <p className="text-xs text-[#556666] mt-0.5">
                  <strong className="text-[#016563]">
                    {confirmResult.present_count} Present
                  </strong>{' '}
                  ·{' '}
                  <strong className="text-rose-700">
                    {confirmResult.absent_count} Absent
                  </strong>{' '}
                  logged to Principal &amp; Faculty dashboards.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleResetForNextClass}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#E7F3F2] hover:bg-[#D8ECEB] px-4 py-2 text-xs font-semibold text-[#016563] transition cursor-pointer shrink-0"
            >
              <Camera className="h-3.5 w-3.5" />
              Scan Another Class
            </button>
          </div>

          {confirmResult.whatsapp_results.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-[#EEF3F3]">
              {confirmResult.whatsapp_results.map((r, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[#F6F9F9] px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#101A1A] truncate">
                      {r.studentName}
                    </p>
                    <p className="font-mono text-[11px] text-[#647474]">
                      +{r.to}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      r.delivered
                        ? 'bg-[#E7F3F2] text-[#016563]'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {r.delivered
                      ? r.mode === 'live'
                        ? 'WhatsApp Sent'
                        : 'Sent (Sandbox)'
                      : r.error || 'Failed'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Centered Register Photo Zoom Lightbox */}
      {zoomOpen && activePreviewUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Zoomed register photo"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#101A1A]/75 backdrop-blur-xs"
          onClick={() => setZoomOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl w-full max-h-[90vh] rounded-[24px] bg-white p-3 sm:p-4 shadow-2xl flex flex-col gap-3"
          >
            <div className="flex items-center justify-between px-2">
              <p className="text-sm font-bold text-[#101A1A]">
                Register Photo · Class {scanData?.class_section || selectedClass} (
                {scanData?.date || date})
              </p>
              <button
                type="button"
                onClick={() => setZoomOpen(false)}
                aria-label="Close zoom preview"
                className="h-8 w-8 rounded-full bg-[#F2F6F6] hover:bg-[#E4ECEC] text-[#556666] flex items-center justify-center cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="overflow-auto rounded-2xl bg-[#F4F7F7] flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activePreviewUrl}
                alt="Zoomed paper register"
                className="max-h-[76vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
