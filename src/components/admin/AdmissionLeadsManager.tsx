'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Copy,
  FileText,
  Headphones,
  Loader2,
  Phone,
  PhoneCall,
  Plus,
  Search,
  Send,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import type { LeadStatus } from '@/types/database';

export interface AdmissionLeadRow {
  id: string;
  parent_name: string | null;
  parent_phone: string;
  grade_interested: string;
  call_recording_url: string | null;
  transcript: string | null;
  visit_date: string | null;
  status: LeadStatus;
  wa_brochure_sent: boolean;
  created_at: string;
}

const LEAD_STATUSES: LeadStatus[] = [
  'New',
  'Visit Booked',
  'Visited',
  'Enrolled',
  'Lost',
];

function getInitials(name: string | null) {
  if (!name) return 'PC';
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
}

function formatCreatedDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}

function statusPillClasses(status: LeadStatus) {
  switch (status) {
    case 'Enrolled':
      return 'bg-[#E7F3F2] text-[#016563] ring-1 ring-[#B8DCDA]';
    case 'Visit Booked':
      return 'bg-sky-50 text-sky-700 ring-1 ring-sky-200/80';
    case 'Visited':
      return 'bg-[#FEF5E2] text-[#9A6700] ring-1 ring-amber-200/80';
    case 'Lost':
      return 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/80';
    default:
      return 'bg-[#F2F6F6] text-[#3E4E4E] ring-1 ring-[#DCE4E4]';
  }
}

export function AdmissionLeadsManager({
  initialLeads,
}: {
  initialLeads: AdmissionLeadRow[];
}) {
  const [leads, setLeads] = useState<AdmissionLeadRow[]>(initialLeads);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | LeadStatus>('ALL');
  const [busyRowId, setBusyRowId] = useState<string | null>(null);

  // Centered Log Enquiry Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [savingNew, setSavingNew] = useState(false);
  const [form, setForm] = useState({
    parent_name: '',
    parent_phone: '',
    grade_interested: '',
    visit_date: '',
    transcript: '',
    send_brochure: true,
  });

  // Centered Transcript & Call Details Modal
  const [transcriptLead, setTranscriptLead] = useState<AdmissionLeadRow | null>(
    null
  );

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setCreateOpen(false);
        setTranscriptLead(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const stats = useMemo(() => {
    const total = leads.length;
    const visitsBooked = leads.filter((l) => l.status === 'Visit Booked').length;
    const enrolled = leads.filter((l) => l.status === 'Enrolled').length;
    const brochuresSent = leads.filter((l) => l.wa_brochure_sent).length;
    const conversionPct = total > 0 ? Math.round((enrolled / total) * 100) : 0;
    return { total, visitsBooked, enrolled, brochuresSent, conversionPct };
  }, [leads]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (statusFilter !== 'ALL' && l.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (l.parent_name || '').toLowerCase().includes(q) ||
        l.parent_phone.toLowerCase().includes(q) ||
        l.grade_interested.toLowerCase().includes(q) ||
        l.status.toLowerCase().includes(q)
      );
    });
  }, [leads, search, statusFilter]);

  async function refreshLeads() {
    const res = await fetch('/api/leads');
    const data = await res.json();
    if (res.ok) {
      const next: AdmissionLeadRow[] = data.leads ?? [];
      setLeads(next);
      setTranscriptLead((prev) =>
        prev ? next.find((l) => l.id === prev.id) ?? null : null
      );
    }
  }

  function handleCopyWebhook() {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : '';
    const url = `${origin}/api/webhooks/voice-call-end`;
    navigator.clipboard
      .writeText(url)
      .then(() => {
        toast.success('Voice AI webhook URL copied to clipboard.');
      })
      .catch(() => {
        toast.info(`Webhook endpoint: ${url}`);
      });
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSavingNew(true);
    const toastId = toast.loading(
      form.send_brochure
        ? `Saving ${form.parent_name} & sending WhatsApp brochure...`
        : `Saving enquiry for ${form.parent_name}...`
    );

    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          parent_name: form.parent_name.trim(),
          parent_phone: form.parent_phone.trim(),
          grade_interested: form.grade_interested.trim(),
          visit_date: form.visit_date || null,
          transcript: form.transcript.trim() || null,
          send_brochure: form.send_brochure,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Could not save admission enquiry.', {
          id: toastId,
        });
        return;
      }

      await refreshLeads();
      setForm({
        parent_name: '',
        parent_phone: '',
        grade_interested: '',
        visit_date: '',
        transcript: '',
        send_brochure: true,
      });
      setCreateOpen(false);
      toast.success(
        form.send_brochure
          ? 'Enquiry saved & WhatsApp brochure + campus pin dispatched.'
          : 'Admission enquiry logged cleanly.',
        { id: toastId }
      );
    } catch {
      toast.error('Network error saving enquiry.', { id: toastId });
    } finally {
      setSavingNew(false);
    }
  }

  async function handleStatusChange(lead: AdmissionLeadRow, status: LeadStatus) {
    setBusyRowId(lead.id);
    const toastId = toast.loading(`Updating status to ${status}...`);
    try {
      const res = await fetch(`/api/leads/${lead.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Could not update lead status.', {
          id: toastId,
        });
        return;
      }
      await refreshLeads();
      toast.success(
        `${lead.parent_name || 'Lead'} moved to ${status}.`,
        { id: toastId }
      );
    } catch {
      toast.error('Network error updating status.', { id: toastId });
    } finally {
      setBusyRowId(null);
    }
  }

  async function handleVisitDateChange(
    lead: AdmissionLeadRow,
    nextDate: string
  ) {
    setBusyRowId(lead.id);
    const toastId = toast.loading('Updating campus visit schedule...');
    try {
      const payload: { visit_date: string | null; status?: LeadStatus } = {
        visit_date: nextDate || null,
      };
      if (nextDate && lead.status === 'New') {
        payload.status = 'Visit Booked';
      }

      const res = await fetch(`/api/leads/${lead.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Could not update visit date.', {
          id: toastId,
        });
        return;
      }
      await refreshLeads();
      toast.success(
        nextDate
          ? `Campus visit scheduled for ${nextDate}.`
          : 'Campus visit date cleared.',
        { id: toastId }
      );
    } catch {
      toast.error('Network error updating visit date.', { id: toastId });
    } finally {
      setBusyRowId(null);
    }
  }

  async function handleResendBrochure(lead: AdmissionLeadRow) {
    setBusyRowId(lead.id);
    const toastId = toast.loading(
      `Sending brochure & Maps pin to +${lead.parent_phone}...`
    );
    try {
      const res = await fetch(`/api/leads/${lead.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resend_brochure: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Could not dispatch WhatsApp brochure.', {
          id: toastId,
        });
        return;
      }
      await refreshLeads();
      toast.success(
        `Brochure & Google Maps pin sent to ${lead.parent_name || 'parent'}.`,
        { id: toastId }
      );
    } catch {
      toast.error('Network error sending brochure.', { id: toastId });
    } finally {
      setBusyRowId(null);
    }
  }

  return (
    <div className="space-y-5 min-w-0">
      {/* Header & Action Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#101A1A]">
            Admission Calls &amp; Voice AI CRM
          </h2>
          <p className="text-xs sm:text-sm text-[#556666] mt-0.5">
            Track 24/7 Voice AI enquiries, schedule campus visits, review call transcripts, and dispatch brochures on WhatsApp.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyWebhook}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white hover:bg-[#F3F7F7] px-3.5 py-2.5 text-xs font-semibold text-[#556666] surface-card transition cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5 text-[#016563]" />
            <span>Copy Voice Webhook</span>
          </button>

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="btn-3d-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Log Enquiry</span>
          </button>
        </div>
      </div>

      {/* 4 Borderless KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="rounded-[20px] surface-card p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Total Enquiries
            </p>
            <span className="h-8 w-8 rounded-xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center shrink-0">
              <PhoneCall className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-[#101A1A] font-mono">
            {stats.total}
          </p>
          <p className="text-[11px] text-[#7C8C8C] mt-0.5 truncate">
            Voice AI &amp; front-desk calls
          </p>
        </div>

        <div className="rounded-[20px] surface-card p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Visits Booked
            </p>
            <span className="h-8 w-8 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
              <Calendar className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-sky-700 font-mono">
            {stats.visitsBooked}
          </p>
          <p className="text-[11px] text-[#7C8C8C] mt-0.5 truncate">
            Synced to Office Calendar
          </p>
        </div>

        <div className="rounded-[20px] surface-card p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Enrolled
            </p>
            <span className="h-8 w-8 rounded-xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center shrink-0">
              <UserCheck className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-[#016563] font-mono">
            {stats.enrolled}
          </p>
          <p className="text-[11px] text-[#7C8C8C] mt-0.5 truncate">
            {stats.conversionPct}% conversion rate
          </p>
        </div>

        <div className="rounded-[20px] surface-card p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Brochures Sent
            </p>
            <span className="h-8 w-8 rounded-xl bg-[#FEF5E2] text-[#B87D14] flex items-center justify-center shrink-0">
              <Send className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-[#101A1A] font-mono">
            {stats.brochuresSent}
            <span className="text-sm font-normal text-[#94A3A3]">
              /{stats.total}
            </span>
          </p>
          <p className="text-[11px] text-[#7C8C8C] mt-0.5 truncate">
            WhatsApp PDF + Maps pin
          </p>
        </div>
      </section>

      {/* Main Pipeline Card */}
      <section className="rounded-[22px] surface-card overflow-hidden">
        {/* Search & Status Tabs Toolbar */}
        <div className="p-4 sm:p-5 border-b border-[#EEF3F3] flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-[#839494] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              placeholder="Search parent name, phone, or grade..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl bg-[#F4F7F7] focus:bg-white border border-transparent focus:border-[#016563] pl-10 pr-4 py-2.5 text-sm text-[#101A1A] placeholder:text-[#839494] focus:outline-none focus:ring-3 focus:ring-[#016563]/12 transition"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#F4F7F7] p-1 self-start lg:self-auto">
            {(['ALL', ...LEAD_STATUSES] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  statusFilter === st
                    ? 'bg-[#016563] text-white shadow-2xs'
                    : 'text-[#556666] hover:text-[#101A1A]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {/* Empty State */}
        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center flex flex-col items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center">
              <Users className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#101A1A]">
                {leads.length === 0
                  ? 'No admission enquiries yet'
                  : 'No enquiries match your filter'}
              </p>
              <p className="text-xs text-[#647474] mt-1 max-w-sm">
                {leads.length === 0
                  ? 'Incoming Voice AI calls log here automatically, or log a walk-in/phone parent enquiry manually.'
                  : 'Try switching status tabs or clearing your search query.'}
              </p>
            </div>
            {leads.length === 0 && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="mt-1 btn-3d-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Log First Enquiry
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
                    <th className="px-5 py-3.5">Parent &amp; Phone</th>
                    <th className="px-4 py-3.5">Grade Interested</th>
                    <th className="px-4 py-3.5">Campus Visit</th>
                    <th className="px-4 py-3.5">Brochure WA</th>
                    <th className="px-4 py-3.5">Pipeline Stage</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF3F3]">
                  {filtered.map((lead) => {
                    const isRowBusy = busyRowId === lead.id;

                    return (
                      <tr
                        key={lead.id}
                        className="hover:bg-[#F7FAFA] transition-colors"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <span className="h-8 w-8 rounded-full bg-[#E7F3F2] text-[#016563] text-xs font-bold flex items-center justify-center shrink-0">
                              {getInitials(lead.parent_name)}
                            </span>
                            <div className="min-w-0">
                              <p className="font-semibold text-[#101A1A] truncate">
                                {lead.parent_name || 'Unknown Caller'}
                              </p>
                              <p className="font-mono text-[11px] text-[#647474]">
                                +{lead.parent_phone} ·{' '}
                                <span className="font-sans text-[#839494]">
                                  {formatCreatedDate(lead.created_at)}
                                </span>
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <span className="inline-flex rounded-lg bg-[#F2F6F6] px-2.5 py-1 text-xs font-semibold text-[#1E2C2C]">
                            {lead.grade_interested}
                          </span>
                        </td>

                        {/* Inline Visit Date Picker */}
                        <td className="px-4 py-3.5">
                          <input
                            type="date"
                            disabled={isRowBusy}
                            value={lead.visit_date || ''}
                            onChange={(e) =>
                              handleVisitDateChange(lead, e.target.value)
                            }
                            aria-label={`Campus visit date for ${lead.parent_name || 'parent'}`}
                            className="rounded-xl bg-[#F4F7F7] hover:bg-[#EBF2F2] focus:bg-white border border-transparent focus:border-[#016563] px-2.5 py-1.5 text-xs font-mono text-[#101A1A] focus:outline-none transition cursor-pointer disabled:opacity-50"
                          />
                        </td>

                        <td className="px-4 py-3.5">
                          {lead.wa_brochure_sent ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#E7F3F2] px-2.5 py-1 text-xs font-semibold text-[#016563]">
                              <CheckCircle2 className="h-3 w-3" />
                              Sent
                            </span>
                          ) : (
                            <span className="rounded-full bg-[#F3F7F7] px-2.5 py-1 text-xs font-medium text-[#7C8C8C]">
                              Pending
                            </span>
                          )}
                        </td>

                        {/* Inline Stage Selector */}
                        <td className="px-4 py-3.5">
                          <select
                            disabled={isRowBusy}
                            value={lead.status}
                            onChange={(e) =>
                              handleStatusChange(
                                lead,
                                e.target.value as LeadStatus
                              )
                            }
                            aria-label={`Status for ${lead.parent_name || 'parent'}`}
                            className={`rounded-full px-3 py-1 text-xs font-semibold focus:outline-none cursor-pointer disabled:opacity-50 ${statusPillClasses(
                              lead.status
                            )}`}
                          >
                            {LEAD_STATUSES.map((st) => (
                              <option
                                key={st}
                                value={st}
                                className="bg-white text-[#101A1A]"
                              >
                                {st}
                              </option>
                            ))}
                          </select>
                        </td>

                        {/* Actions */}
                        <td className="px-5 py-3.5">
                          <div className="flex items-center justify-end gap-1.5">
                            {(lead.transcript || lead.call_recording_url) && (
                              <button
                                type="button"
                                onClick={() => setTranscriptLead(lead)}
                                className="inline-flex items-center gap-1 rounded-xl bg-[#F3F7F7] hover:bg-[#E5EEEE] px-3 py-1.5 text-xs font-semibold text-[#3E4E4E] transition cursor-pointer"
                              >
                                <FileText className="h-3.5 w-3.5 text-[#016563]" />
                                Transcript
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isRowBusy}
                              onClick={() => handleResendBrochure(lead)}
                              className="inline-flex items-center gap-1 rounded-xl bg-[#E7F3F2] hover:bg-[#D8ECEB] disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-[#016563] transition cursor-pointer"
                            >
                              {isRowBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Send className="h-3.5 w-3.5" />
                              )}
                              Brochure
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet Card List */}
            <div className="lg:hidden divide-y divide-[#EEF3F3]">
              {filtered.map((lead) => {
                const isRowBusy = busyRowId === lead.id;

                return (
                  <div key={lead.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="h-9 w-9 rounded-full bg-[#E7F3F2] text-[#016563] text-xs font-bold flex items-center justify-center shrink-0">
                          {getInitials(lead.parent_name)}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#101A1A] truncate">
                            {lead.parent_name || 'Unknown Caller'}
                          </p>
                          <p className="text-xs text-[#647474] flex items-center gap-1.5 mt-0.5">
                            <Phone className="h-3 w-3 text-[#016563]" />
                            <span className="font-mono">
                              +{lead.parent_phone}
                            </span>
                          </p>
                        </div>
                      </div>

                      <span className="shrink-0 rounded-lg bg-[#F2F6F6] px-2.5 py-1 text-[11px] font-semibold text-[#1E2C2C]">
                        {lead.grade_interested}
                      </span>
                    </div>

                    {/* Mobile Inline Visit Date + Status Controls */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#7C8C8C] mb-1">
                          Campus Visit
                        </label>
                        <input
                          type="date"
                          disabled={isRowBusy}
                          value={lead.visit_date || ''}
                          onChange={(e) =>
                            handleVisitDateChange(lead, e.target.value)
                          }
                          className="w-full rounded-xl bg-[#F4F7F7] px-2.5 py-2 text-xs font-mono text-[#101A1A] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#7C8C8C] mb-1">
                          Stage
                        </label>
                        <select
                          disabled={isRowBusy}
                          value={lead.status}
                          onChange={(e) =>
                            handleStatusChange(
                              lead,
                              e.target.value as LeadStatus
                            )
                          }
                          className={`w-full rounded-xl px-2.5 py-2 text-xs font-semibold focus:outline-none ${statusPillClasses(
                            lead.status
                          )}`}
                        >
                          {LEAD_STATUSES.map((st) => (
                            <option
                              key={st}
                              value={st}
                              className="bg-white text-[#101A1A]"
                            >
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      {lead.wa_brochure_sent ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#E7F3F2] px-2.5 py-1 text-[11px] font-semibold text-[#016563]">
                          <CheckCircle2 className="h-3 w-3" />
                          Brochure Sent
                        </span>
                      ) : (
                        <span className="text-xs text-[#7C8C8C]">
                          Brochure pending
                        </span>
                      )}

                      <div className="flex items-center gap-2">
                        {(lead.transcript || lead.call_recording_url) && (
                          <button
                            type="button"
                            onClick={() => setTranscriptLead(lead)}
                            className="inline-flex items-center gap-1 rounded-xl bg-[#F3F7F7] px-3 py-1.5 text-xs font-semibold text-[#3E4E4E] cursor-pointer"
                          >
                            <FileText className="h-3.5 w-3.5 text-[#016563]" />
                            Transcript
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={() => handleResendBrochure(lead)}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#E7F3F2] px-3 py-1.5 text-xs font-semibold text-[#016563] cursor-pointer"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Brochure
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* CENTERED MODAL 1: Log Walk-in / Phone Enquiry */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="log-enquiry-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#101A1A]/50 backdrop-blur-[3px]"
          onClick={() => setCreateOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[540px] max-h-[90vh] flex flex-col rounded-[26px] bg-white border border-[#DCE4E4] card-3d overflow-hidden"
          >
            <div className="px-6 py-5 border-b border-[#EDF2F2] bg-[#FAFDFD] flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="h-10 w-10 rounded-2xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center shrink-0">
                  <PhoneCall className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="log-enquiry-title"
                    className="text-base font-bold text-[#101A1A]"
                  >
                    Log Admission Enquiry
                  </h3>
                  <p className="text-xs text-[#647474] mt-0.5 truncate">
                    Record a walk-in or phone parent enquiry into your CRM pipeline.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close modal"
                className="h-9 w-9 rounded-full bg-[#F2F6F6] hover:bg-[#E5EEEE] text-[#556666] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleManualSubmit}
              className="flex flex-col min-h-0"
            >
              <div className="p-6 space-y-4 overflow-y-auto">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Parent Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      required
                      autoFocus
                      placeholder="e.g. Rajesh Kulkarni"
                      value={form.parent_name}
                      onChange={(e) =>
                        setForm({ ...form, parent_name: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm text-[#101A1A] placeholder:text-[#94A3A3] focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      WhatsApp / Phone <span className="text-rose-500">*</span>
                    </label>
                    <input
                      required
                      type="tel"
                      placeholder="10-digit mobile"
                      value={form.parent_phone}
                      onChange={(e) =>
                        setForm({ ...form, parent_phone: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm font-mono text-[#101A1A] placeholder:font-sans placeholder:text-[#94A3A3] focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Grade Interested <span className="text-rose-500">*</span>
                    </label>
                    <input
                      required
                      placeholder="e.g. Class 6 (CBSE)"
                      value={form.grade_interested}
                      onChange={(e) =>
                        setForm({ ...form, grade_interested: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm text-[#101A1A] placeholder:text-[#94A3A3] focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Campus Visit Date (Optional)
                    </label>
                    <input
                      type="date"
                      value={form.visit_date}
                      onChange={(e) =>
                        setForm({ ...form, visit_date: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm font-mono text-[#101A1A] focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                    Call / Walk-in Notes (Optional)
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Questions asked about transport routes, hostel, fee installments..."
                    value={form.transcript}
                    onChange={(e) =>
                      setForm({ ...form, transcript: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm text-[#101A1A] placeholder:text-[#94A3A3] focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14 resize-y"
                  />
                </div>

                {/* WhatsApp Brochure Toggle */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={form.send_brochure}
                  onClick={() =>
                    setForm({ ...form, send_brochure: !form.send_brochure })
                  }
                  className="w-full flex items-center justify-between gap-3 rounded-2xl bg-[#F4F8F8] hover:bg-[#ECF4F4] px-4 py-3.5 text-left transition cursor-pointer"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="h-9 w-9 rounded-xl bg-white text-[#016563] flex items-center justify-center shrink-0 shadow-2xs">
                      <Send className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-bold text-[#101A1A]">
                        Send WhatsApp Brochure &amp; Maps Pin
                      </span>
                      <span className="block text-[11px] text-[#647474]">
                        Dispatches digital prospectus + campus directions immediately
                      </span>
                    </span>
                  </span>

                  <span
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      form.send_brochure ? 'bg-[#016563]' : 'bg-[#CBD6D6]'
                    }`}
                  >
                    <span
                      className={`inline-block h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform ${
                        form.send_brochure ? 'translate-x-5.5' : 'translate-x-1'
                      }`}
                    />
                  </span>
                </button>
              </div>

              <div className="px-6 py-4 border-t border-[#EDF2F2] bg-[#FAFDFD] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-xl bg-white hover:bg-[#EFF4F4] border border-[#DCE4E4] px-4 py-2.5 text-xs font-semibold text-[#556666] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingNew}
                  className="btn-3d-brand inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-60 cursor-pointer"
                >
                  {savingNew && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  {savingNew
                    ? 'Saving...'
                    : form.send_brochure
                    ? 'Save & Send Brochure'
                    : 'Save Enquiry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CENTERED MODAL 2: Voice AI Call Transcript & Recording */}
      {transcriptLead && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="transcript-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#101A1A]/50 backdrop-blur-[3px]"
          onClick={() => setTranscriptLead(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[580px] max-h-[88vh] flex flex-col rounded-[26px] bg-white border border-[#DCE4E4] card-3d overflow-hidden"
          >
            <div className="px-6 py-5 border-b border-[#EDF2F2] bg-[#FAFDFD] flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="h-10 w-10 rounded-2xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center shrink-0">
                  <Headphones className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="transcript-modal-title"
                    className="text-base font-bold text-[#101A1A] truncate"
                  >
                    {transcriptLead.parent_name || 'Parent Caller'}
                  </h3>
                  <p className="text-xs text-[#647474] mt-0.5 truncate">
                    <span className="font-mono">
                      +{transcriptLead.parent_phone}
                    </span>{' '}
                    · {transcriptLead.grade_interested}
                    {transcriptLead.visit_date
                      ? ` · Visit ${transcriptLead.visit_date}`
                      : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTranscriptLead(null)}
                aria-label="Close transcript"
                className="h-9 w-9 rounded-full bg-[#F2F6F6] hover:bg-[#E5EEEE] text-[#556666] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto">
              {/* Optional Call Recording Audio Player */}
              {transcriptLead.call_recording_url && (
                <div className="rounded-2xl bg-[#F4F8F8] p-3.5 space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#556666]">
                    Call Audio Recording
                  </p>
                  <audio
                    controls
                    src={transcriptLead.call_recording_url}
                    className="w-full h-9"
                  />
                </div>
              )}

              {/* Formatted Transcript */}
              {transcriptLead.transcript && (
                <div className="space-y-2.5">
                  {transcriptLead.transcript
                    .split('\n')
                    .filter((line) => line.trim())
                    .map((line, idx) => {
                      const isAi =
                        line.toLowerCase().startsWith('school') ||
                        line.toLowerCase().startsWith('ai') ||
                        line.toLowerCase().startsWith('assistant');
                      return (
                        <div
                          key={idx}
                          className={`rounded-2xl px-4 py-3 text-xs sm:text-[13px] leading-relaxed ${
                            isAi
                              ? 'bg-[#E7F3F2] text-[#014645] ml-4'
                              : 'bg-[#F4F7F7] text-[#101A1A] mr-4'
                          }`}
                        >
                          {line}
                        </div>
                      );
                    })}
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-[#EDF2F2] bg-[#FAFDFD] flex flex-wrap items-center justify-between gap-2.5">
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${statusPillClasses(
                  transcriptLead.status
                )}`}
              >
                Stage: {transcriptLead.status}
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busyRowId === transcriptLead.id}
                  onClick={() => handleResendBrochure(transcriptLead)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#E7F3F2] hover:bg-[#D8ECEB] px-3.5 py-2 text-xs font-semibold text-[#016563] cursor-pointer disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  Resend Brochure
                </button>
                <button
                  type="button"
                  onClick={() => setTranscriptLead(null)}
                  className="rounded-xl bg-white hover:bg-[#EFF4F4] border border-[#DCE4E4] px-4 py-2 text-xs font-semibold text-[#556666] cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
