"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";

export interface TransferCertificateRow {
  id: string;
  student_id: string | null;
  tc_number: string;
  student_name: string;
  roll_no: string;
  class_section: string;
  parent_name: string;
  parent_whatsapp: string;
  admission_no: string | null;
  date_of_birth: string | null;
  date_of_leaving: string;
  promotion_status: string;
  fee_dues_cleared: boolean;
  pending_fee_at_issue: number;
  conduct: string;
  reason_for_leaving: string;
  remarks: string | null;
  status: "Issued" | "Revoked";
  wa_sent: boolean;
  issued_at: string;
}

export interface TcStudentOption {
  id: string;
  admission_no: string | null;
  roll_no: string;
  name: string;
  class_section: string;
  date_of_birth: string | null;
  parent_name: string;
  parent_whatsapp: string;
  pending_fee: number;
  has_active_tc: boolean;
}

const PROMOTION_PRESETS = [
  "Promoted to next class",
  "Studying in current class",
  "Passed Board Examination",
  "Detained / Not Promoted",
];

const CONDUCT_OPTIONS = ["Excellent", "Very Good", "Good", "Satisfactory"];

const REASON_PRESETS = [
  "Parent Transfer / Relocation",
  "Parent Request",
  "Completed Highest Class in School",
  "Higher Studies",
  "Personal / Family Reasons",
];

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

export function TransferCertificatesManager({
  academicSession,
  initialCertificates,
  initialStudents,
}: {
  academicSession: string;
  initialCertificates: TransferCertificateRow[];
  initialStudents: TcStudentOption[];
}) {
  const [certificates, setCertificates] =
    useState<TransferCertificateRow[]>(initialCertificates);
  const [students, setStudents] = useState<TcStudentOption[]>(initialStudents);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "Issued" | "Revoked"
  >("ALL");
  const [busyId, setBusyId] = useState<string | null>(null);

  // Centered Modal 1: Issue New TC
  const [issueOpen, setIssueOpen] = useState(false);
  const [issuing, setIssuing] = useState(false);
  const [form, setForm] = useState({
    student_id: "",
    admission_no: "",
    date_of_birth: "",
    date_of_leaving: toLocalIsoDate(new Date()),
    promotion_status: PROMOTION_PRESETS[0],
    conduct: "Good",
    reason_for_leaving: REASON_PRESETS[0],
    remarks: "",
    override_pending_dues: false,
    send_whatsapp: true,
  });

  // Centered Modal 2: TC Detail & Audit Modal
  const [detailTarget, setDetailTarget] =
    useState<TransferCertificateRow | null>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setIssueOpen(false);
        setDetailTarget(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const eligibleStudents = useMemo(
    () => students.filter((s) => !s.has_active_tc),
    [students],
  );

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === form.student_id) ?? null,
    [students, form.student_id],
  );

  const stats = useMemo(() => {
    const active = certificates.filter((c) => c.status === "Issued");
    const revoked = certificates.filter((c) => c.status === "Revoked");
    const duesCleared = active.filter((c) => c.fee_dues_cleared).length;
    const waSent = active.filter((c) => c.wa_sent).length;
    return {
      total: certificates.length,
      activeCount: active.length,
      revokedCount: revoked.length,
      duesCleared,
      waSent,
    };
  }, [certificates]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return certificates.filter((c) => {
      if (statusFilter !== "ALL" && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.tc_number.toLowerCase().includes(q) ||
        c.student_name.toLowerCase().includes(q) ||
        c.class_section.toLowerCase().includes(q) ||
        c.parent_name.toLowerCase().includes(q) ||
        c.reason_for_leaving.toLowerCase().includes(q)
      );
    });
  }, [certificates, search, statusFilter]);

  async function refreshData() {
    const res = await fetch("/api/principal/tc");
    const data = await res.json();
    if (res.ok) {
      const nextCerts: TransferCertificateRow[] = data.certificates ?? [];
      setCertificates(nextCerts);
      setStudents(data.students ?? []);
      setDetailTarget((prev) =>
        prev ? (nextCerts.find((c) => c.id === prev.id) ?? null) : null,
      );
    }
  }

  function openIssueModal() {
    const firstEligible = eligibleStudents[0] ?? null;
    setForm({
      student_id: firstEligible?.id || "",
      admission_no: firstEligible?.admission_no || "",
      date_of_birth: firstEligible?.date_of_birth || "",
      date_of_leaving: toLocalIsoDate(new Date()),
      promotion_status: PROMOTION_PRESETS[0],
      conduct: "Good",
      reason_for_leaving: REASON_PRESETS[0],
      remarks: "",
      override_pending_dues: false,
      send_whatsapp: true,
    });
    setIssueOpen(true);
  }

  async function handleIssueTc(e: React.FormEvent) {
    e.preventDefault();
    if (!form.student_id) {
      toast.error("Please select a student.");
      return;
    }

    if (
      selectedStudent &&
      selectedStudent.pending_fee > 0 &&
      !form.override_pending_dues
    ) {
      toast.error(
        `Pending fee of ${formatInr(selectedStudent.pending_fee)} must be cleared or overridden by Principal.`,
      );
      return;
    }

    setIssuing(true);
    const toastId = toast.loading(
      `Generating official Transfer Certificate for ${selectedStudent?.name || "student"}...`,
    );

    try {
      const res = await fetch("/api/principal/tc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_id: form.student_id,
          admission_no: form.admission_no.trim() || null,
          date_of_birth: form.date_of_birth || null,
          date_of_leaving: form.date_of_leaving,
          promotion_status: form.promotion_status.trim(),
          conduct: form.conduct,
          reason_for_leaving: form.reason_for_leaving.trim(),
          remarks: form.remarks.trim() || null,
          override_pending_dues: form.override_pending_dues,
          send_whatsapp: form.send_whatsapp,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not issue Transfer Certificate.", {
          id: toastId,
        });
        return;
      }

      await refreshData();
      setIssueOpen(false);
      toast.success(
        `Issued ${data.certificate.tc_number} for ${data.certificate.student_name}.${
          data.certificate.wa_sent
            ? " Sent on WhatsApp."
            : " PDF ready to download."
        }`,
        { id: toastId },
      );
    } catch {
      toast.error("Network error issuing Transfer Certificate.", {
        id: toastId,
      });
    } finally {
      setIssuing(false);
    }
  }

  async function handleSendWhatsApp(tc: TransferCertificateRow) {
    setBusyId(tc.id);
    const toastId = toast.loading(
      `Sending ${tc.tc_number} PDF to +${tc.parent_whatsapp}...`,
    );

    try {
      const res = await fetch(`/api/principal/tc/${tc.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ send_whatsapp: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "WhatsApp delivery failed.", { id: toastId });
        return;
      }

      await refreshData();
      toast.success(`Sent ${tc.tc_number} PDF to ${tc.parent_name}.`, {
        id: toastId,
      });
    } catch {
      toast.error("Network error sending TC on WhatsApp.", { id: toastId });
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleStatus(tc: TransferCertificateRow) {
    const nextStatus = tc.status === "Issued" ? "Revoked" : "Issued";
    setBusyId(tc.id);
    const toastId = toast.loading(
      nextStatus === "Revoked"
        ? `Revoking ${tc.tc_number}...`
        : `Reinstating ${tc.tc_number}...`,
    );

    try {
      const res = await fetch(`/api/principal/tc/${tc.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not update TC status.", {
          id: toastId,
        });
        return;
      }

      await refreshData();
      toast.success(
        nextStatus === "Revoked"
          ? `${tc.tc_number} marked Revoked / Cancelled.`
          : `${tc.tc_number} reinstated as Issued.`,
        { id: toastId },
      );
    } catch {
      toast.error("Network error updating TC status.", { id: toastId });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5 min-w-0">
      {/* Header & Action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#101A1A]">
            Transfer Certificates (TC)
          </h2>
          <p className="text-xs sm:text-sm text-[#556666] mt-0.5">
            AY {academicSession} · Automatic fee-dues verification, sequential
            TC numbering, branded A4 PDFs &amp; WhatsApp dispatch.
          </p>
        </div>

        <button
          type="button"
          onClick={openIssueModal}
          className="btn-3d-brand inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-white cursor-pointer shrink-0 self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>Issue Transfer Certificate</span>
        </button>
      </div>

      {/* 4 Borderless KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="rounded-[20px] surface-card p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Active TCs Issued
            </p>
            <span className="h-8 w-8 rounded-xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center shrink-0">
              <FileCheck2 className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-[#016563] font-mono">
            {stats.activeCount}
          </p>
          <p className="text-[11px] text-[#7C8C8C] mt-0.5 truncate">
            {stats.revokedCount} revoked
          </p>
        </div>

        <div className="rounded-[20px] surface-card p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              No-Dues Verified
            </p>
            <span className="h-8 w-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <ShieldCheck className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-[#101A1A] font-mono">
            {stats.duesCleared}
            <span className="text-sm font-normal text-[#94A3A3]">
              /{stats.activeCount}
            </span>
          </p>
          <p className="text-[11px] text-[#7C8C8C] mt-0.5 truncate">
            Cleared fee ledger at issue
          </p>
        </div>

        <div className="rounded-[20px] surface-card p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              WhatsApp Delivered
            </p>
            <span className="h-8 w-8 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
              <Send className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-[#101A1A] font-mono">
            {stats.waSent}
          </p>
          <p className="text-[11px] text-[#7C8C8C] mt-0.5 truncate">
            Official PDF sent to parents
          </p>
        </div>

        <div className="rounded-[20px] surface-card p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Active Session
            </p>
            <span className="h-8 w-8 rounded-xl bg-[#FEF5E2] text-[#B87D14] flex items-center justify-center shrink-0">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-xl font-bold text-[#101A1A] font-mono truncate">
            AY {academicSession}
          </p>
          <p className="text-[11px] text-[#7C8C8C] mt-0.5 truncate">
            Printed on certificate header
          </p>
        </div>
      </section>

      {/* Main TC Register Card */}
      <section className="rounded-[22px] surface-card overflow-hidden">
        {/* Search & Status Tabs Toolbar */}
        <div className="p-4 sm:p-5 border-b border-[#EEF3F3] flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-[#839494] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              placeholder="Search TC no, student, class, or parent..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl bg-[#F4F7F7] focus:bg-white border border-transparent focus:border-[#016563] pl-10 pr-4 py-2.5 text-sm text-[#101A1A] placeholder:text-[#839494] focus:outline-none focus:ring-3 focus:ring-[#016563]/12 transition"
            />
          </div>

          <div className="inline-flex items-center gap-1 rounded-xl bg-[#F4F7F7] p-1 self-start md:self-auto">
            {(
              [
                { id: "ALL", label: `All (${certificates.length})` },
                { id: "Issued", label: `Issued (${stats.activeCount})` },
                { id: "Revoked", label: `Revoked (${stats.revokedCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  statusFilter === tab.id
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
              <FileCheck2 className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#101A1A]">
                {certificates.length === 0
                  ? "No Transfer Certificates issued yet"
                  : "No certificates match your filter"}
              </p>
              <p className="text-xs text-[#647474] mt-1 max-w-sm">
                {certificates.length === 0
                  ? "Issue an official TC for a departing student with automatic fee clearance verification and instant PDF download."
                  : "Try clearing your search query or switching tabs."}
              </p>
            </div>
            {certificates.length === 0 && (
              <button
                type="button"
                onClick={openIssueModal}
                className="mt-1 btn-3d-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Issue First TC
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
                    <th className="px-5 py-3.5">TC Number</th>
                    <th className="px-4 py-3.5">Student &amp; Class</th>
                    <th className="px-4 py-3.5">Leaving Date &amp; Reason</th>
                    <th className="px-4 py-3.5">Fee Clearance</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF3F3]">
                  {filtered.map((tc) => {
                    const isBusy = busyId === tc.id;
                    const isRevoked = tc.status === "Revoked";

                    return (
                      <tr
                        key={tc.id}
                        className="hover:bg-[#F7FAFA] transition-colors"
                      >
                        <td className="px-5 py-3.5">
                          <span className="font-mono text-xs font-bold text-[#016563] bg-[#E7F3F2] px-2.5 py-1 rounded-lg">
                            {tc.tc_number}
                          </span>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            <span className="h-8 w-8 rounded-full bg-[#E7F3F2] text-[#016563] text-xs font-bold flex items-center justify-center shrink-0">
                              {getInitials(tc.student_name)}
                            </span>
                            <div className="min-w-0">
                              <p className="font-semibold text-[#101A1A] truncate">
                                {tc.student_name}
                              </p>
                              <p className="text-[11px] text-[#647474] truncate">
                                Class {tc.class_section} · Roll #{tc.roll_no} ·{" "}
                                {tc.parent_name}
                              </p>
                            </div>
                          </div>
                        </td>


                        <td className="px-4 py-3.5">
                          <p className="font-mono text-xs font-semibold text-[#101A1A]">
                            {tc.date_of_leaving}
                          </p>
                          <p className="text-xs text-[#647474] truncate max-w-[200px]">
                            {tc.reason_for_leaving}
                          </p>
                        </td>

                        <td className="px-4 py-3.5">
                          {tc.fee_dues_cleared ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3 w-3" />
                              No Dues
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF5E2] px-2.5 py-1 text-xs font-semibold text-[#9A6700]">
                              <AlertTriangle className="h-3 w-3" />
                              {formatInr(tc.pending_fee_at_issue)} Due
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                                isRevoked
                                  ? "bg-rose-50 text-rose-700"
                                  : "bg-[#E7F3F2] text-[#016563]"
                              }`}
                            >
                              {tc.status}
                            </span>
                            {tc.wa_sent && !isRevoked && (
                              <span
                                title="Sent on WhatsApp"
                                className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full"
                              >
                                WA
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-5 py-3.5">
                          <div className="flex items-center justify-end gap-1.5">
                            <a
                              href={`/api/principal/tc/${tc.id}/pdf`}
                              className="inline-flex items-center gap-1 rounded-xl bg-[#E7F3F2] hover:bg-[#D8ECEB] px-3 py-1.5 text-xs font-semibold text-[#016563] transition"
                            >
                              <Download className="h-3.5 w-3.5" />
                              PDF
                            </a>

                            {!isRevoked && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleSendWhatsApp(tc)}
                                title="Send TC PDF on WhatsApp"
                                className="inline-flex items-center gap-1 rounded-xl bg-[#F3F7F7] hover:bg-[#E7F3F2] px-2.5 py-1.5 text-xs font-semibold text-[#3E4E4E] hover:text-[#016563] transition cursor-pointer disabled:opacity-50"
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Send className="h-3.5 w-3.5" />
                                )}
                                WA
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => setDetailTarget(tc)}
                              title="View full certificate details"
                              className="inline-flex items-center justify-center rounded-xl bg-[#F3F7F7] hover:bg-[#E5EEEE] p-2 text-[#556666] hover:text-[#101A1A] transition cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet Cards */}
            <div className="lg:hidden divide-y divide-[#EEF3F3]">
              {filtered.map((tc) => {
                const isBusy = busyId === tc.id;
                const isRevoked = tc.status === "Revoked";

                return (
                  <div key={tc.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-mono text-[11px] font-bold text-[#016563] bg-[#E7F3F2] px-2 py-0.5 rounded-md">
                          {tc.tc_number}
                        </span>
                        <p className="text-sm font-bold text-[#101A1A] mt-1.5 truncate">
                          {tc.student_name}
                        </p>
                        <p className="text-xs text-[#647474]">
                          Class {tc.class_section} · Roll #{tc.roll_no} · Left{" "}
                          <span className="font-mono">
                            {tc.date_of_leaving}
                          </span>
                        </p>
                      </div>

                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          isRevoked
                            ? "bg-rose-50 text-rose-700"
                            : "bg-[#E7F3F2] text-[#016563]"
                        }`}
                      >
                        {tc.status}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#556666] truncate">
                        {tc.reason_for_leaving}
                      </span>
                      {tc.fee_dues_cleared ? (
                        <span className="shrink-0 font-semibold text-emerald-700">
                          No Dues
                        </span>
                      ) : (
                        <span className="shrink-0 font-semibold text-[#9A6700]">
                          {formatInr(tc.pending_fee_at_issue)} Due
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <a
                        href={`/api/principal/tc/${tc.id}/pdf`}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#E7F3F2] px-3 py-1.5 text-xs font-semibold text-[#016563]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        PDF
                      </a>
                      {!isRevoked && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSendWhatsApp(tc)}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#F3F7F7] px-3 py-1.5 text-xs font-semibold text-[#3E4E4E] cursor-pointer"
                        >
                          <Send className="h-3.5 w-3.5" />
                          WhatsApp
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDetailTarget(tc)}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#F3F7F7] px-3 py-1.5 text-xs font-semibold text-[#556666] cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Details
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* CENTERED MODAL 1: Issue New Transfer Certificate */}
      {issueOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="issue-tc-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#101A1A]/50 backdrop-blur-[3px]"
          onClick={() => setIssueOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[600px] max-h-[90vh] flex flex-col rounded-[26px] bg-white border border-[#DCE4E4] card-3d overflow-hidden"
          >
            <div className="px-6 py-5 border-b border-[#EDF2F2] bg-[#FAFDFD] flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="h-10 w-10 rounded-2xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center shrink-0">
                  <FileCheck2 className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="issue-tc-title"
                    className="text-base font-bold text-[#101A1A]"
                  >
                    Issue Transfer Certificate (TC)
                  </h3>
                  <p className="text-xs text-[#647474] mt-0.5 truncate">
                    Generates a numbered official A4 PDF with automatic fee
                    clearance audit.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIssueOpen(false)}
                aria-label="Close modal"
                className="h-9 w-9 rounded-full bg-[#F2F6F6] hover:bg-[#E5EEEE] text-[#556666] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleIssueTc} className="flex flex-col min-h-0">
              <div className="p-6 space-y-4 overflow-y-auto">
                {/* Student Selector */}
                <div>
                  <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                    Select Student <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required
                    value={form.student_id}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      const picked = students.find((s) => s.id === nextId);
                      setForm({
                        ...form,
                        student_id: nextId,
                        admission_no: picked?.admission_no || "",
                        date_of_birth: picked?.date_of_birth || "",
                        override_pending_dues: false,
                      });
                    }}
                    className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm font-medium text-[#101A1A] focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14"
                  >
                    {eligibleStudents.length === 0 ? (
                      <option value="">
                        No eligible students without an active TC
                      </option>
                    ) : (
                      eligibleStudents.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.admission_no ? `${s.admission_no} · ` : ""}Class{" "}
                          {s.class_section} #{s.roll_no} — {s.name}
                          {s.pending_fee > 0
                            ? ` (Pending: ${formatInr(s.pending_fee)})`
                            : " (No Dues)"}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                {/* Live Fee Dues Clearance Check */}
                {selectedStudent && (
                  <div
                    className={`rounded-2xl p-4 space-y-3 ${
                      selectedStudent.pending_fee === 0
                        ? "bg-[#EEF6F6] text-[#014746]"
                        : "bg-[#FEF7E8] text-[#8A5A00]"
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      {selectedStudent.pending_fee === 0 ? (
                        <CheckCircle2 className="h-4 w-4 text-[#016563] shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 text-[#B87D14] shrink-0 mt-0.5" />
                      )}
                      <div className="text-xs leading-relaxed">
                        {selectedStudent.pending_fee === 0 ? (
                          <p>
                            <strong>No Dues Verified:</strong>{" "}
                            {selectedStudent.name} has ₹0 pending balance in the
                            Fee Ledger.
                          </p>
                        ) : (
                          <p>
                            <strong>Pending Fee Alert:</strong>{" "}
                            {selectedStudent.name} still has{" "}
                            <span className="font-mono font-bold">
                              {formatInr(selectedStudent.pending_fee)}
                            </span>{" "}
                            unpaid in the Fee Ledger. Collect payment first or
                            enable Principal override below.
                          </p>
                        )}
                      </div>
                    </div>

                    {selectedStudent.pending_fee > 0 && (
                      <label className="flex items-center gap-2.5 text-xs font-semibold text-[#101A1A] bg-white/80 rounded-xl px-3 py-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.override_pending_dues}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              override_pending_dues: e.target.checked,
                            })
                          }
                          className="h-4 w-4 rounded accent-[#016563]"
                        />
                        <span>
                          Principal Override: Issue TC noting pending balance
                        </span>
                      </label>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Admission No.
                    </label>
                    <input
                      placeholder="e.g. ADM-2024-089"
                      value={form.admission_no}
                      onChange={(e) =>
                        setForm({ ...form, admission_no: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3 py-2.5 text-xs font-mono text-[#101A1A] placeholder:font-sans focus:border-[#016563] focus:outline-none"
                    />
                  </div>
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
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3 py-2.5 text-xs font-mono text-[#101A1A] focus:border-[#016563] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Date of Leaving <span className="text-rose-500">*</span>
                    </label>
                    <input
                      required
                      type="date"
                      value={form.date_of_leaving}
                      onChange={(e) =>
                        setForm({ ...form, date_of_leaving: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3 py-2.5 text-xs font-mono text-[#101A1A] focus:border-[#016563] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Promotion Status <span className="text-rose-500">*</span>
                    </label>
                    <input
                      required
                      list="tc-promotion-list"
                      value={form.promotion_status}
                      onChange={(e) =>
                        setForm({ ...form, promotion_status: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm text-[#101A1A] focus:border-[#016563] focus:outline-none"
                    />
                    <datalist id="tc-promotion-list">
                      {PROMOTION_PRESETS.map((p) => (
                        <option key={p} value={p} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      General Conduct <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={form.conduct}
                      onChange={(e) =>
                        setForm({ ...form, conduct: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm font-medium text-[#101A1A] focus:border-[#016563] focus:outline-none"
                    >
                      {CONDUCT_OPTIONS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                    Reason for Leaving <span className="text-rose-500">*</span>
                  </label>
                  <input
                    required
                    list="tc-reason-list"
                    value={form.reason_for_leaving}
                    onChange={(e) =>
                      setForm({ ...form, reason_for_leaving: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm text-[#101A1A] focus:border-[#016563] focus:outline-none"
                  />
                  <datalist id="tc-reason-list">
                    {REASON_PRESETS.map((r) => (
                      <option key={r} value={r} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                    Additional Remarks (Optional)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="e.g. Library books returned, active in sports & science club."
                    value={form.remarks}
                    onChange={(e) =>
                      setForm({ ...form, remarks: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2 text-sm text-[#101A1A] focus:border-[#016563] focus:outline-none resize-y"
                  />
                </div>

                {/* WhatsApp Delivery Toggle */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={form.send_whatsapp}
                  onClick={() =>
                    setForm({ ...form, send_whatsapp: !form.send_whatsapp })
                  }
                  className="w-full flex items-center justify-between gap-3 rounded-2xl bg-[#F4F8F8] hover:bg-[#ECF4F4] px-4 py-3 text-left transition cursor-pointer"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="h-9 w-9 rounded-xl bg-white text-[#016563] flex items-center justify-center shrink-0 shadow-2xs">
                      <Send className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-bold text-[#101A1A]">
                        Send Official TC PDF on WhatsApp
                      </span>
                      <span className="block text-[11px] text-[#647474]">
                        Delivers digital copy directly to parent&apos;s
                        registered number
                      </span>
                    </span>
                  </span>

                  <span
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      form.send_whatsapp ? "bg-[#016563]" : "bg-[#CBD6D6]"
                    }`}
                  >
                    <span
                      className={`inline-block h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform ${
                        form.send_whatsapp ? "translate-x-5.5" : "translate-x-1"
                      }`}
                    />
                  </span>
                </button>
              </div>

              <div className="px-6 py-4 border-t border-[#EDF2F2] bg-[#FAFDFD] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIssueOpen(false)}
                  className="rounded-xl bg-white hover:bg-[#EFF4F4] border border-[#DCE4E4] px-4 py-2.5 text-xs font-semibold text-[#556666] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    issuing ||
                    !form.student_id ||
                    Boolean(
                      selectedStudent &&
                      selectedStudent.pending_fee > 0 &&
                      !form.override_pending_dues,
                    )
                  }
                  className="btn-3d-brand inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                >
                  {issuing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {issuing ? "Issuing TC..." : "Issue Official TC"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CENTERED MODAL 2: Full TC Details, Download & Revoke/Reinstate */}
      {detailTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="tc-detail-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#101A1A]/50 backdrop-blur-[3px]"
          onClick={() => setDetailTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[560px] max-h-[88vh] flex flex-col rounded-[26px] bg-white border border-[#DCE4E4] card-3d overflow-hidden"
          >
            <div className="px-6 py-5 border-b border-[#EDF2F2] bg-[#FAFDFD] flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-mono text-xs font-bold text-[#016563] bg-[#E7F3F2] px-2.5 py-0.5 rounded-lg">
                    {detailTarget.tc_number}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      detailTarget.status === "Revoked"
                        ? "bg-rose-50 text-rose-700"
                        : "bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    {detailTarget.status}
                  </span>
                </div>
                <h3
                  id="tc-detail-title"
                  className="text-base font-bold text-[#101A1A]"
                >
                  {detailTarget.student_name}
                </h3>
                <p className="text-xs text-[#647474] mt-0.5">
                  Class {detailTarget.class_section} · Roll #
                  {detailTarget.roll_no} · Parent: {detailTarget.parent_name} (+
                  {detailTarget.parent_whatsapp})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                aria-label="Close modal"
                className="h-9 w-9 rounded-full bg-[#F2F6F6] hover:bg-[#E5EEEE] text-[#556666] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-3 overflow-y-auto text-xs sm:text-sm">
              <div className="rounded-2xl bg-[#F6F9F9] p-4 space-y-2.5">
                {[
                  ["Admission No.", detailTarget.admission_no || "—"],
                  ["Date of Birth", detailTarget.date_of_birth || "—"],
                  ["Date of Leaving", detailTarget.date_of_leaving],
                  ["Promotion Status", detailTarget.promotion_status],
                  [
                    "Fee Clearance",
                    detailTarget.fee_dues_cleared
                      ? "All Dues Cleared (No Dues)"
                      : `Pending at issue: ${formatInr(detailTarget.pending_fee_at_issue)}`,
                  ],
                  ["General Conduct", detailTarget.conduct],
                  ["Reason for Leaving", detailTarget.reason_for_leaving],
                  ["Remarks", detailTarget.remarks || "Nil"],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="flex items-start justify-between gap-4 border-b border-[#EAEFEF] last:border-0 pb-2 last:pb-0"
                  >
                    <span className="text-xs text-[#647474] shrink-0">
                      {label}
                    </span>
                    <span className="text-xs font-semibold text-[#101A1A] text-right">
                      {value}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="px-6 py-4 border-t border-[#EDF2F2] bg-[#FAFDFD] flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                disabled={busyId === detailTarget.id}
                onClick={() => handleToggleStatus(detailTarget)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                  detailTarget.status === "Issued"
                    ? "bg-rose-50 hover:bg-rose-100 text-rose-700"
                    : "bg-[#E7F3F2] hover:bg-[#D8ECEB] text-[#016563]"
                }`}
              >
                {detailTarget.status === "Issued" ? (
                  <>
                    <Ban className="h-3.5 w-3.5" />
                    <span>Revoke TC</span>
                  </>
                ) : (
                  <>
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reinstate TC</span>
                  </>
                )}
              </button>

              <div className="flex items-center gap-2">
                <a
                  href={`/api/principal/tc/${detailTarget.id}/pdf`}
                  className="btn-3d-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download A4 PDF
                </a>
                <button
                  type="button"
                  onClick={() => setDetailTarget(null)}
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
