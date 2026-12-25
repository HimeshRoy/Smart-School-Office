'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bus,
  CheckCheck,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Loader2,
  Megaphone,
  Paperclip,
  Plus,
  Search,
  Send,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import type { CircularStatus } from '@/types/database';

export interface CircularRow {
  id: string;
  title: string;
  target_group: string;
  message_body: string;
  attachment_url: string | null;
  status: CircularStatus;
  sent_count: number;
  read_count: number;
  sent_at: string | null;
  created_at: string;
}

const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const QUICK_TEMPLATES = [
  {
    label: 'PTM Notice',
    title: 'Parent-Teacher Meeting (PTM) Schedule',
    body: 'Dear Parents,\n\nA Parent-Teacher Meeting is scheduled this Saturday from 9:00 AM to 12:30 PM in the respective classrooms to discuss academic progress and attendance.\n\nWarm regards,\nSchool Administration',
  },
  {
    label: 'Holiday',
    title: 'School Holiday Announcement',
    body: 'Dear Parents,\n\nPlease note that the school will remain closed tomorrow on account of the scheduled holiday. Regular classes and bus routes will resume on the next working day.\n\nWarm regards,\nSchool Administration',
  },
  {
    label: 'Bus Update',
    title: 'School Bus Route Timing Update',
    body: 'Dear Parents,\n\nPlease be informed that school bus pickups will run 15 minutes earlier starting Monday due to revised traffic regulations. Kindly ensure students reach their stop on time.\n\nWarm regards,\nTransport Desk',
  },
];

function formatTargetLabel(target: string) {
  if (target === 'ALL') return 'All Parents';
  if (target === 'BUS') return 'Bus Commuters';
  return `Class ${target}`;
}

function formatDateTime(iso: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}

export function CircularsManager({
  role,
  assignedClass,
  classes,
  initialCirculars,
}: {
  role: 'admin' | 'faculty';
  assignedClass?: string | null;
  classes: string[];
  initialCirculars: CircularRow[];
}) {
  const sortedClasses = useMemo(
    () =>
      [...classes].sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true })
      ),
    [classes]
  );

  const [circulars, setCirculars] = useState<CircularRow[]>(initialCirculars);
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'ALL' | 'DRAFT' | 'SENT'>('ALL');
  const [broadcastingId, setBroadcastingId] = useState<string | null>(null);

  // Centered Compose Modal
  const [composeOpen, setComposeOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [targetGroup, setTargetGroup] = useState(
    role === 'faculty' && assignedClass ? assignedClass : 'ALL'
  );
  const [messageBody, setMessageBody] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Centered Preview Modal
  const [previewTarget, setPreviewTarget] = useState<CircularRow | null>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setComposeOpen(false);
        setPreviewTarget(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const stats = useMemo(() => {
    const draftsCount = circulars.filter((c) => c.status !== 'sent').length;
    const sentList = circulars.filter((c) => c.status === 'sent');
    const totalDelivered = sentList.reduce(
      (sum, c) => sum + Number(c.sent_count || 0),
      0
    );
    const totalRead = sentList.reduce(
      (sum, c) => sum + Number(c.read_count || 0),
      0
    );
    const readRate =
      totalDelivered > 0 ? Math.round((totalRead / totalDelivered) * 100) : 0;

    return {
      total: circulars.length,
      draftsCount,
      sentCount: sentList.length,
      totalDelivered,
      totalRead,
      readRate,
    };
  }, [circulars]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return circulars.filter((c) => {
      if (tab === 'DRAFT' && c.status === 'sent') return false;
      if (tab === 'SENT' && c.status !== 'sent') return false;
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.message_body.toLowerCase().includes(q) ||
        c.target_group.toLowerCase().includes(q)
      );
    });
  }, [circulars, search, tab]);

  async function refreshCirculars() {
    const res = await fetch('/api/circulars');
    const data = await res.json();
    if (res.ok) setCirculars(data.circulars ?? []);
  }

  function handleSelectAttachment(file: File | null) {
    if (!file) return;
    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      toast.error('Only PDF, JPG, PNG, or WebP attachments are supported.');
      return;
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      toast.error('Attachment must be 8 MB or smaller.');
      return;
    }
    setAttachment(file);
  }

  function resetComposeForm() {
    setTitle('');
    setMessageBody('');
    setAttachment(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handleCreate(e: React.FormEvent, broadcastNow = false) {
    e.preventDefault();
    if (title.trim().length < 3) {
      toast.error('Notice title must be at least 3 characters.');
      return;
    }
    if (messageBody.trim().length < 5) {
      toast.error('Please enter a complete message body.');
      return;
    }

    setSubmitting(true);
    const toastId = toast.loading(
      broadcastNow
        ? 'Saving & broadcasting official circular...'
        : role === 'faculty'
        ? 'Submitting draft to Front-Office...'
        : 'Saving circular draft...'
    );

    try {
      const fd = new FormData();
      fd.append('title', title.trim());
      fd.append('target_group', targetGroup);
      fd.append('message_body', messageBody.trim());
      if (attachment) fd.append('attachment', attachment);

      const res = await fetch('/api/circulars', {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Could not save circular.', { id: toastId });
        return;
      }

      resetComposeForm();
      setComposeOpen(false);

      if (broadcastNow && role === 'admin' && data.circular?.id) {
        toast.dismiss(toastId);
        await handleBroadcast(data.circular.id);
        return;
      }

      await refreshCirculars();
      toast.success(
        role === 'faculty'
          ? 'Draft submitted to Front-Office for approval & broadcast.'
          : 'Circular saved as draft. Approve & broadcast whenever ready.',
        { id: toastId }
      );
    } catch {
      toast.error('Network error while saving circular.', { id: toastId });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBroadcast(circularId: string) {
    setBroadcastingId(circularId);
    const toastId = toast.loading('Broadcasting official circular on WhatsApp...');
    try {
      const res = await fetch('/api/circulars/broadcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ circular_id: circularId }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Broadcast failed.', { id: toastId });
        return;
      }

      await refreshCirculars();
      setPreviewTarget((prev) => (prev?.id === circularId ? null : prev));
      toast.success(
        `Broadcast sent to ${data.sent_count} unique parent WhatsApp number(s) (${data.mode} mode).`,
        { id: toastId }
      );
    } catch {
      toast.error('Network error during broadcast.', { id: toastId });
    } finally {
      setBroadcastingId(null);
    }
  }

  return (
    <div className="space-y-5 min-w-0">
      {/* Header & Primary Action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#101A1A]">
            {role === 'faculty'
              ? `Class Circulars · Class ${assignedClass || ''}`
              : 'Official WhatsApp Circulars'}
          </h2>
          <p className="text-xs sm:text-sm text-[#556666] mt-0.5">
            {role === 'faculty'
              ? 'Draft class notices (PTM, project dates, exam reminders) for Front-Office approval and parent delivery.'
              : 'Replace noisy parent groups with verified one-way WhatsApp broadcasts and live read tracking.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setComposeOpen(true)}
          className="btn-3d-brand inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-white cursor-pointer shrink-0 self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>
            {role === 'faculty' ? 'Draft Class Notice' : 'Compose Circular'}
          </span>
        </button>
      </div>

      {/* 4 Borderless KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="rounded-[20px] surface-card p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Pending Approval
            </p>
            <span className="h-8 w-8 rounded-xl bg-[#FEF5E2] text-[#B87D14] flex items-center justify-center shrink-0">
              <Clock className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-[#101A1A] font-mono">
            {stats.draftsCount}
          </p>
          <p className="text-[11px] text-[#7C8C8C] mt-0.5 truncate">
            {stats.draftsCount > 0 ? 'Waiting to broadcast' : 'Queue cleared'}
          </p>
        </div>

        <div className="rounded-[20px] surface-card p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Broadcasts Sent
            </p>
            <span className="h-8 w-8 rounded-xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center shrink-0">
              <Megaphone className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-[#016563] font-mono">
            {stats.sentCount}
          </p>
          <p className="text-[11px] text-[#7C8C8C] mt-0.5 truncate">
            Official school notices
          </p>
        </div>

        <div className="rounded-[20px] surface-card p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Parents Reached
            </p>
            <span className="h-8 w-8 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-[#101A1A] font-mono">
            {stats.totalDelivered}
          </p>
          <p className="text-[11px] text-[#7C8C8C] mt-0.5 truncate">
            Unique WhatsApp deliveries
          </p>
        </div>

        <div className="rounded-[20px] surface-card p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Read Receipts
            </p>
            <span className="h-8 w-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <CheckCheck className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-emerald-700 font-mono">
            {stats.totalDelivered > 0 ? `${stats.readRate}%` : '—'}
          </p>
          <p className="text-[11px] text-[#7C8C8C] mt-0.5 truncate">
            {stats.totalRead} confirmed read
          </p>
        </div>
      </section>

      {/* Main Circulars Feed Card */}
      <section className="rounded-[22px] surface-card overflow-hidden">
        {/* Search + Tabs Toolbar */}
        <div className="p-4 sm:p-5 border-b border-[#EEF3F3] flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-[#839494] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              placeholder="Search notices, message text, or class..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl bg-[#F4F7F7] focus:bg-white border border-transparent focus:border-[#016563] pl-10 pr-4 py-2.5 text-sm text-[#101A1A] placeholder:text-[#839494] focus:outline-none focus:ring-3 focus:ring-[#016563]/12 transition"
            />
          </div>

          <div className="inline-flex items-center gap-1 rounded-xl bg-[#F4F7F7] p-1 self-start md:self-auto">
            {(
              [
                { id: 'ALL', label: `All (${circulars.length})` },
                { id: 'DRAFT', label: `Drafts (${stats.draftsCount})` },
                { id: 'SENT', label: `Sent (${stats.sentCount})` },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  tab === item.id
                    ? 'bg-[#016563] text-white shadow-2xs'
                    : 'text-[#556666] hover:text-[#101A1A]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Empty State */}
        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center flex flex-col items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center">
              <Megaphone className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#101A1A]">
                {circulars.length === 0
                  ? 'No circulars created yet'
                  : 'No circulars match your filter'}
              </p>
              <p className="text-xs text-[#647474] mt-1 max-w-sm">
                {circulars.length === 0
                  ? role === 'faculty'
                    ? 'Draft a class notice and submit it to Front-Office for WhatsApp broadcast.'
                    : 'Compose your first official circular and send it directly to parents on WhatsApp.'
                  : 'Try switching tabs or clearing your search query.'}
              </p>
            </div>
            {circulars.length === 0 && (
              <button
                type="button"
                onClick={() => setComposeOpen(true)}
                className="mt-1 btn-3d-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                {role === 'faculty' ? 'Draft First Notice' : 'Compose First Circular'}
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-[#EEF3F3]">
            {filtered.map((c) => {
              const isSent = c.status === 'sent';
              const isBroadcasting = broadcastingId === c.id;
              const readPct =
                c.sent_count > 0
                  ? Math.min(100, Math.round((c.read_count / c.sent_count) * 100))
                  : 0;

              return (
                <article
                  key={c.id}
                  className="p-4 sm:p-5 hover:bg-[#F7FAFA] transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  {/* Left: Notice Summary */}
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <span
                      className={`mt-0.5 h-10 w-10 rounded-2xl flex items-center justify-center shrink-0 ${
                        isSent
                          ? 'bg-[#E7F3F2] text-[#016563]'
                          : 'bg-[#FEF5E2] text-[#B87D14]'
                      }`}
                    >
                      {isSent ? (
                        <CheckCircle2 className="h-5 w-5" />
                      ) : (
                        <Clock className="h-5 w-5" />
                      )}
                    </span>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm sm:text-[15px] font-bold text-[#101A1A] leading-snug">
                          {c.title}
                        </h3>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[#E7F3F2] px-2 py-0.5 text-[11px] font-semibold text-[#016563]">
                          {c.target_group === 'BUS' && (
                            <Bus className="h-3 w-3" />
                          )}
                          {formatTargetLabel(c.target_group)}
                        </span>
                        {c.attachment_url && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-[#F2F6F6] px-2 py-0.5 text-[11px] font-medium text-[#556666]">
                            <FileText className="h-3 w-3" />
                            Attachment
                          </span>
                        )}
                      </div>

                      <p className="text-xs sm:text-[13px] text-[#556666] line-clamp-2 leading-relaxed whitespace-pre-line">
                        {c.message_body}
                      </p>

                      <p className="text-[11px] text-[#839494] pt-0.5">
                        {isSent
                          ? `Broadcast on ${formatDateTime(c.sent_at)}`
                          : `Drafted on ${formatDateTime(c.created_at)}`}
                      </p>
                    </div>
                  </div>

                  {/* Right: Delivery Stats or Approval Action */}
                  <div className="flex flex-wrap items-center justify-end gap-2.5 shrink-0 pl-13 lg:pl-0">
                    {isSent ? (
                      <div className="flex items-center gap-3 rounded-2xl bg-[#F4F8F8] px-3.5 py-2">
                        <div className="text-right">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#7C8C8C]">
                            Delivered
                          </p>
                          <p className="text-sm font-mono font-bold text-[#016563]">
                            {c.sent_count}
                          </p>
                        </div>
                        <div className="h-7 w-px bg-[#DCE4E4]" />
                        <div className="min-w-[82px]">
                          <div className="flex items-center justify-between text-[10px] font-semibold text-[#556666]">
                            <span>Read</span>
                            <span className="font-mono text-[#101A1A]">
                              {c.read_count} ({readPct}%)
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 w-full rounded-full bg-[#DCE6E6] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#016563]"
                              style={{ width: `${readPct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    ) : role === 'admin' ? (
                      <button
                        type="button"
                        disabled={isBroadcasting}
                        onClick={() => handleBroadcast(c.id)}
                        className="btn-3d-brand inline-flex items-center gap-1.5 rounded-xl disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                      >
                        {isBroadcasting ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            <span>Broadcasting...</span>
                          </>
                        ) : (
                          <>
                            <Send className="h-3.5 w-3.5" />
                            <span>Approve &amp; Broadcast</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF5E2] px-3 py-1 text-xs font-semibold text-[#9A6700]">
                        <Clock className="h-3.5 w-3.5" />
                        Awaiting Office Approval
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => setPreviewTarget(c)}
                      title="Read full notice"
                      className="inline-flex items-center gap-1 rounded-xl bg-[#F3F7F7] hover:bg-[#E5EEEE] px-3 py-2 text-xs font-semibold text-[#556666] hover:text-[#101A1A] transition cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>View</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* CENTERED MODAL 1: Compose / Draft Official Circular */}
      {composeOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="compose-circular-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#101A1A]/50 backdrop-blur-[3px]"
          onClick={() => setComposeOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[600px] max-h-[90vh] flex flex-col rounded-[26px] bg-white border border-[#DCE4E4] card-3d overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 py-5 border-b border-[#EDF2F2] bg-[#FAFDFD] flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="h-10 w-10 rounded-2xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center shrink-0">
                  <Megaphone className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="compose-circular-title"
                    className="text-base font-bold text-[#101A1A]"
                  >
                    {role === 'faculty'
                      ? 'Draft Class Notice'
                      : 'Compose Official Circular'}
                  </h3>
                  <p className="text-xs text-[#647474] mt-0.5 truncate">
                    {role === 'faculty'
                      ? `Will be queued for Front-Office approval before sending to Class ${assignedClass || ''} parents.`
                      : 'Delivered via official one-way WhatsApp template to deduplicated parent numbers.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setComposeOpen(false)}
                aria-label="Close modal"
                className="h-9 w-9 rounded-full bg-[#F2F6F6] hover:bg-[#E5EEEE] text-[#556666] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Form Body */}
            <form
              onSubmit={(e) => handleCreate(e, false)}
              className="flex flex-col min-h-0"
            >
              <div className="p-6 space-y-4 overflow-y-auto">
                {/* Quick Presets */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-[#7C8C8C] mr-1">
                    Quick Fill:
                  </span>
                  {QUICK_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => {
                        setTitle(tpl.title);
                        setMessageBody(tpl.body);
                      }}
                      className="rounded-lg bg-[#F2F7F7] hover:bg-[#E7F3F2] px-2.5 py-1 text-[11px] font-semibold text-[#016563] transition cursor-pointer"
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Notice Title <span className="text-rose-500">*</span>
                    </label>
                    <input
                      required
                      autoFocus
                      maxLength={140}
                      placeholder="e.g. Winter Vacation Schedule / PTM Notice"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm text-[#101A1A] placeholder:text-[#94A3A3] focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Target Audience
                    </label>
                    {role === 'faculty' && assignedClass ? (
                      <input
                        disabled
                        value={`Class ${assignedClass}`}
                        className="w-full rounded-xl border border-[#E4EBEB] bg-[#F4F7F7] px-3.5 py-2.5 text-sm font-semibold text-[#556666]"
                      />
                    ) : (
                      <select
                        value={targetGroup}
                        onChange={(e) => setTargetGroup(e.target.value)}
                        className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#101A1A] focus:border-[#016563] focus:outline-none"
                      >
                        <option value="ALL">All School Parents</option>
                        <option value="BUS">Bus Students Only</option>
                        {sortedClasses.map((c) => (
                          <option key={c} value={c}>
                            Class {c} Only
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-[#3E4E4E]">
                      Official Message Body <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[11px] font-mono text-[#7C8C8C]">
                      {messageBody.length}/2000
                    </span>
                  </div>
                  <textarea
                    required
                    rows={5}
                    maxLength={2000}
                    placeholder="Dear Parents, please note that..."
                    value={messageBody}
                    onChange={(e) => setMessageBody(e.target.value)}
                    className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm text-[#101A1A] placeholder:text-[#94A3A3] focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14 leading-relaxed resize-y"
                  />
                </div>

                {/* Attachment Picker */}
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,image/jpeg,image/png,image/webp"
                    onChange={(e) =>
                      handleSelectAttachment(e.target.files?.[0] ?? null)
                    }
                    className="hidden"
                  />

                  {attachment ? (
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-[#F2F8F8] border border-[#CBE5E3] px-3.5 py-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="h-4 w-4 text-[#016563] shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#101A1A] truncate">
                            {attachment.name}
                          </p>
                          <p className="text-[11px] text-[#647474]">
                            {(attachment.size / 1024).toFixed(0)} KB attached
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setAttachment(null);
                          if (fileInputRef.current)
                            fileInputRef.current.value = '';
                        }}
                        aria-label="Remove attachment"
                        className="h-7 w-7 rounded-lg bg-white hover:bg-rose-50 text-[#647474] hover:text-rose-600 flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full flex items-center justify-center gap-2 rounded-xl border border-dashed border-[#CBD6D6] hover:border-[#016563] bg-[#F7FAFA] hover:bg-[#EEF6F6] px-4 py-3 text-xs font-semibold text-[#556666] hover:text-[#016563] transition cursor-pointer"
                    >
                      <Paperclip className="h-4 w-4" />
                      <span>Attach optional PDF or Image (max 8 MB)</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Footer */}
              <div className="px-6 py-4 border-t border-[#EDF2F2] bg-[#FAFDFD] flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setComposeOpen(false)}
                  className="rounded-xl bg-white hover:bg-[#EFF4F4] border border-[#DCE4E4] px-4 py-2.5 text-xs font-semibold text-[#556666] cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={submitting}
                  className={
                    role === 'faculty'
                      ? 'btn-3d-brand inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer'
                      : 'inline-flex items-center gap-1.5 rounded-xl bg-[#E7F3F2] hover:bg-[#D8ECEB] px-4 py-2.5 text-xs font-semibold text-[#016563] disabled:opacity-50 cursor-pointer'
                  }
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {role === 'faculty' ? 'Submit Draft' : 'Save as Draft'}
                </button>

                {role === 'admin' && (
                  <button
                    type="button"
                    disabled={submitting || !title.trim() || !messageBody.trim()}
                    onClick={(e) => handleCreate(e, true)}
                    className="btn-3d-brand inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    <span>Save &amp; Broadcast Now</span>
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CENTERED MODAL 2: Full Circular Preview */}
      {previewTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="preview-circular-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#101A1A]/50 backdrop-blur-[3px]"
          onClick={() => setPreviewTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[540px] max-h-[88vh] flex flex-col rounded-[26px] bg-white border border-[#DCE4E4] card-3d overflow-hidden"
          >
            <div className="px-6 py-5 border-b border-[#EDF2F2] bg-[#FAFDFD] flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  <span className="rounded-lg bg-[#E7F3F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#016563]">
                    {formatTargetLabel(previewTarget.target_group)}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      previewTarget.status === 'sent'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-[#FEF5E2] text-[#9A6700]'
                    }`}
                  >
                    {previewTarget.status === 'sent' ? 'Broadcast Sent' : 'Pending Draft'}
                  </span>
                </div>
                <h3
                  id="preview-circular-title"
                  className="text-base font-bold text-[#101A1A] leading-snug"
                >
                  {previewTarget.title}
                </h3>
                <p className="text-[11px] text-[#7C8C8C] mt-1">
                  {previewTarget.status === 'sent'
                    ? `Sent ${formatDateTime(previewTarget.sent_at)}`
                    : `Created ${formatDateTime(previewTarget.created_at)}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTarget(null)}
                aria-label="Close preview"
                className="h-9 w-9 rounded-full bg-[#F2F6F6] hover:bg-[#E5EEEE] text-[#556666] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto">
              <div className="rounded-2xl bg-[#F6F9F9] p-4 text-sm text-[#1E2C2C] whitespace-pre-line leading-relaxed">
                {previewTarget.message_body}
              </div>

              {previewTarget.status === 'sent' && (
                <div className="grid grid-cols-2 gap-3 text-center">
                  <div className="rounded-2xl bg-[#E7F3F2] p-3">
                    <p className="text-[11px] font-semibold text-[#016563]">
                      Delivered
                    </p>
                    <p className="text-lg font-mono font-bold text-[#016563]">
                      {previewTarget.sent_count}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#F4F7F7] p-3">
                    <p className="text-[11px] font-semibold text-[#556666]">
                      Read Confirmed
                    </p>
                    <p className="text-lg font-mono font-bold text-[#101A1A]">
                      {previewTarget.read_count}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-[#EDF2F2] bg-[#FAFDFD] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPreviewTarget(null)}
                className="rounded-xl bg-white hover:bg-[#EFF4F4] border border-[#DCE4E4] px-4 py-2.5 text-xs font-semibold text-[#556666] cursor-pointer"
              >
                Close
              </button>
              {role === 'admin' && previewTarget.status !== 'sent' && (
                <button
                  type="button"
                  disabled={broadcastingId === previewTarget.id}
                  onClick={() => handleBroadcast(previewTarget.id)}
                  className="btn-3d-brand inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                >
                  {broadcastingId === previewTarget.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  <span>Approve &amp; Broadcast</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
