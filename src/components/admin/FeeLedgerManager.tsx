"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BellRing,
  Check,
  CheckCircle2,
  Download,
  IndianRupee,
  Loader2,
  Minus,
  Plus,
  Search,
  Send,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { FeeStatus } from "@/types/database";

export interface FeeLedgerRow {
  id: string;
  student_id: string;
  term_name: string;
  total_due: number;
  paid_amount: number;
  due_date: string;
  status: FeeStatus;
  receipt_no: string | null;
  receipt_pdf_url: string | null;
  paid_at: string | null;
  last_reminder_at: string | null;
  students: {
    id: string;
    roll_no: string;
    name: string;
    class_section: string;
    parent_name: string;
    parent_whatsapp: string;
  };
}

export interface FeeStudentOption {
  id: string;
  roll_no: string;
  name: string;
  class_section: string;
}

function formatInr(amount: number) {
  return `₹${Number(amount).toLocaleString("en-IN")}`;
}

function toLocalIsoDate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getDefaultDueDate() {
  const d = new Date();
  d.setDate(d.getDate() + 3);
  return toLocalIsoDate(d);
}

function getInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

export function FeeLedgerManager({
  initialFees,
  classes,
  students,
}: {
  initialFees: FeeLedgerRow[];
  classes: string[];
  students: FeeStudentOption[];
}) {
  const sortedClasses = useMemo(
    () =>
      [...classes].sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true }),
      ),
    [classes],
  );

  const sortedStudents = useMemo(
    () =>
      [...students].sort((a, b) => {
        const clsCmp = a.class_section.localeCompare(
          b.class_section,
          undefined,
          { numeric: true },
        );
        if (clsCmp !== 0) return clsCmp;
        return a.roll_no.localeCompare(b.roll_no, undefined, { numeric: true });
      }),
    [students],
  );

  const [fees, setFees] = useState<FeeLedgerRow[]>(initialFees);
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | FeeStatus>("ALL");
  const [runningCron, setRunningCron] = useState(false);

  // Per-row inline payment inputs & loading state
  const [payInputs, setPayInputs] = useState<Record<string, string>>({});
  const [busyRowId, setBusyRowId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // Inline +/- fee amount adjuster
  const [adjusting, setAdjusting] = useState<{
    feeId: string;
    mode: "add" | "remove";
    amount: string;
  } | null>(null);

  // Centered Assign Fee Modal
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignMode, setAssignMode] = useState<"bulk_class" | "single">(
    "bulk_class",
  );
  const [termName, setTermName] = useState("Term 2 Tuition Fee (2026-27)");
  const [amount, setAmount] = useState("12500");
  const [targetClass, setTargetClass] = useState(sortedClasses[0] || "ALL");
  const [selectedStudentId, setSelectedStudentId] = useState(
    sortedStudents[0]?.id || "",
  );
  const [dueDate, setDueDate] = useState(getDefaultDueDate);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    setDueDate(getDefaultDueDate());
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setAssignOpen(false);
        setAdjusting(null);
        setDeleteConfirmId(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const kpis = useMemo(() => {
    const totalBilled = fees.reduce((acc, f) => acc + Number(f.total_due), 0);
    const collected = fees.reduce((acc, f) => acc + Number(f.paid_amount), 0);
    const pending = Math.max(0, totalBilled - collected);
    const partialCount = fees.filter((f) => f.status === "Partial").length;
    const overdueCount = fees.filter((f) => f.status === "Overdue").length;
    const collectionPct =
      totalBilled > 0 ? Math.round((collected / totalBilled) * 100) : 0;
    return {
      totalBilled,
      collected,
      pending,
      partialCount,
      overdueCount,
      collectionPct,
    };
  }, [fees]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return fees.filter((f) => {
      if (statusFilter !== "ALL" && f.status !== statusFilter) return false;
      if (classFilter !== "ALL" && f.students.class_section !== classFilter)
        return false;
      if (!q) return true;
      return (
        f.students.name.toLowerCase().includes(q) ||
        f.students.roll_no.toLowerCase().includes(q) ||
        f.students.class_section.toLowerCase().includes(q) ||
        f.term_name.toLowerCase().includes(q) ||
        (f.receipt_no || "").toLowerCase().includes(q)
      );
    });
  }, [fees, search, classFilter, statusFilter]);

  async function refreshFees() {
    const res = await fetch("/api/fees");
    const data = await res.json();
    if (res.ok) {
      const normalized = (data.fees ?? []).map(
        (
          f: FeeLedgerRow & {
            students: FeeLedgerRow["students"] | FeeLedgerRow["students"][];
          },
        ) => ({
          ...f,
          students: Array.isArray(f.students) ? f.students[0] : f.students,
        }),
      );
      setFees(normalized);
    }
  }

  function clearRowPayInput(feeId: string) {
    setPayInputs((prev) => {
      const next = { ...prev };
      delete next[feeId];
      return next;
    });
  }

  async function handleInlinePay(fee: FeeLedgerRow) {
    const balanceLeft = Math.max(
      0,
      Number((Number(fee.total_due) - Number(fee.paid_amount)).toFixed(2)),
    );
    const rawValue = payInputs[fee.id] ?? String(balanceLeft);
    const paymentAmount = Number(rawValue);

    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
      toast.error("Enter a valid payment amount greater than ₹0.");
      return;
    }
    if (paymentAmount > balanceLeft) {
      toast.error(
        `Amount ${formatInr(paymentAmount)} exceeds remaining due of ${formatInr(balanceLeft)}.`,
      );
      return;
    }

    setBusyRowId(fee.id);
    setDeleteConfirmId(null);
    const toastId = toast.loading(
      `Recording ${formatInr(paymentAmount)} for ${fee.students.name}...`,
    );

    try {
      const res = await fetch("/api/fees/mark-paid", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fee_id: fee.id,
          payment_amount: paymentAmount,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to record payment.", { id: toastId });
        return;
      }

      clearRowPayInput(fee.id);
      await refreshFees();
      toast.success(
        `Paid ${formatInr(data.payment_received)} (${data.status} · Due left: ${formatInr(
          data.balance_left,
        )}). Receipt ${data.receipt_no} ready.`,
        { id: toastId },
      );
    } catch {
      toast.error("Network error recording payment.", { id: toastId });
    } finally {
      setBusyRowId(null);
    }
  }

  async function handleApplyFeeDelta(fee: FeeLedgerRow) {
    if (!adjusting || adjusting.feeId !== fee.id) return;

    const delta = Number(adjusting.amount);
    if (!Number.isFinite(delta) || delta <= 0) {
      toast.error("Enter an amount greater than ₹0.");
      return;
    }

    const currentTotal = Number(fee.total_due);
    const currentPaid = Number(fee.paid_amount);
    const nextTotal =
      adjusting.mode === "add"
        ? Number((currentTotal + delta).toFixed(2))
        : Number((currentTotal - delta).toFixed(2));

    if (nextTotal < 1) {
      toast.error("Total fee must remain at least ₹1.");
      return;
    }
    if (nextTotal < currentPaid) {
      toast.error(
        `Total fee cannot drop below already paid amount (${formatInr(currentPaid)}).`,
      );
      return;
    }

    setBusyRowId(fee.id);
    const verb = adjusting.mode === "add" ? "Adding" : "Removing";
    const toastId = toast.loading(
      `${verb} ${formatInr(delta)} on ${fee.students.name}'s fee...`,
    );

    try {
      const res = await fetch(`/api/fees/${fee.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          term_name: fee.term_name,
          total_due: nextTotal,
          paid_amount: currentPaid,
          due_date: fee.due_date,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not adjust fee amount.", {
          id: toastId,
        });
        return;
      }

      setAdjusting(null);
      clearRowPayInput(fee.id);
      await refreshFees();
      toast.success(
        `${
          adjusting.mode === "add" ? "Added" : "Removed"
        } ${formatInr(delta)} · New total: ${formatInr(nextTotal)} (${data.status}).`,
        { id: toastId },
      );
    } catch {
      toast.error("Network error adjusting fee amount.", { id: toastId });
    } finally {
      setBusyRowId(null);
    }
  }

  async function handleDeleteUnpaid(fee: FeeLedgerRow) {
    if (deleteConfirmId !== fee.id) {
      setDeleteConfirmId(fee.id);
      return;
    }

    setBusyRowId(fee.id);
    const toastId = toast.loading(`Removing fee for ${fee.students.name}...`);
    try {
      const res = await fetch(`/api/fees/${fee.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to remove fee record.", {
          id: toastId,
        });
        return;
      }

      setDeleteConfirmId(null);
      await refreshFees();
      toast.success("Unpaid fee record removed.", { id: toastId });
    } catch {
      toast.error("Network error removing fee record.", { id: toastId });
    } finally {
      setBusyRowId(null);
    }
  }

  async function handleAssignFee(e: React.FormEvent) {
    e.preventDefault();
    if (assignMode === "single" && !selectedStudentId) {
      toast.error("Select a student before assigning a fee.");
      return;
    }

    setCreating(true);
    const toastId = toast.loading(`Assigning "${termName}"...`);
    try {
      const payload =
        assignMode === "single"
          ? {
              mode: "single",
              student_id: selectedStudentId,
              term_name: termName,
              total_due: Number(amount),
              due_date: dueDate,
            }
          : {
              mode: "bulk_class",
              class_section: targetClass,
              term_name: termName,
              total_due: Number(amount),
              due_date: dueDate,
            };

      const res = await fetch("/api/fees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not assign fee.", { id: toastId });
        return;
      }

      await refreshFees();
      setAssignOpen(false);
      toast.success(
        `Assigned "${termName}" to ${data.created} student(s)${
          data.skipped ? ` (${data.skipped} already billed)` : ""
        }.`,
        { id: toastId },
      );
    } catch {
      toast.error("Network error while assigning fee.", { id: toastId });
    } finally {
      setCreating(false);
    }
  }

  async function handleRunReminders(includeAll: boolean) {
    setRunningCron(true);
    const toastId = toast.loading(
      includeAll
        ? "Sending WhatsApp reminders to all unpaid accounts..."
        : "Running scheduled (-3d / Due / +7d) fee reminders...",
    );
    try {
      const res = await fetch("/api/fees/cron", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ include_all_unpaid: includeAll }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Reminder run failed.", { id: toastId });
        return;
      }

      await refreshFees();
      toast.success(
        `Checked ${data.checked_unpaid} unpaid/partial account(s) · sent ${data.reminders_sent} WhatsApp reminder(s).`,
        { id: toastId },
      );
    } catch {
      toast.error("Network error running fee reminders.", { id: toastId });
    } finally {
      setRunningCron(false);
    }
  }

  const statusBadge = (status: FeeStatus) => {
    switch (status) {
      case "Paid":
        return "bg-[#E7F3F2] text-[#016563]";
      case "Partial":
        return "bg-sky-50 text-sky-700";
      case "Overdue":
        return "bg-rose-50 text-rose-700";
      default:
        return "bg-[#FEF5E2] text-[#9A6700]";
    }
  };

  return (
    <div className="space-y-5 min-w-0">
      {/* Header & Action Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#101A1A]">
            Fee Ledger &amp; Automated Reminders
          </h2>
          <p className="text-xs sm:text-sm text-[#556666] mt-0.5">
            Adjust fees directly with +/- on each row, enter any full or partial
            counter payment inline, and issue PDF receipts in one click.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={runningCron}
            onClick={() => handleRunReminders(false)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white hover:bg-[#F3F7F7] px-3.5 py-2.5 text-xs font-semibold text-[#556666] surface-card transition cursor-pointer disabled:opacity-50"
          >
            {runningCron ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#016563]" />
            ) : (
              <BellRing className="h-3.5 w-3.5 text-[#016563]" />
            )}
            <span>Scheduled (-3d / 0d / +7d)</span>
          </button>

          <button
            type="button"
            disabled={runningCron}
            onClick={() => handleRunReminders(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#E7F3F2] hover:bg-[#D8ECEB] px-3.5 py-2.5 text-xs font-semibold text-[#016563] transition cursor-pointer disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Remind All Unpaid</span>
          </button>

          <button
            type="button"
            onClick={() => setAssignOpen(true)}
            className="btn-3d-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Assign Fee</span>
          </button>
        </div>
      </div>

      {/* 4 Borderless KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="rounded-[20px] surface-card p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Total Billed
            </p>
            <span className="h-8 w-8 rounded-xl bg-[#F2F6F6] text-[#556666] flex items-center justify-center shrink-0">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-[#101A1A] font-mono truncate">
            {formatInr(kpis.totalBilled)}
          </p>
          <p className="text-[11px] text-[#7C8C8C] mt-0.5 truncate">
            {fees.length} ledger record(s)
          </p>
        </div>

        <div className="rounded-[20px] surface-card p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Collected
            </p>
            <span className="h-8 w-8 rounded-xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center shrink-0">
              <IndianRupee className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-[#016563] font-mono truncate">
            {formatInr(kpis.collected)}
          </p>
          <p className="text-[11px] text-[#7C8C8C] mt-0.5 truncate">
            {kpis.collectionPct}% collection rate
          </p>
        </div>

        <div className="rounded-[20px] surface-card p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Balance Due Left
            </p>
            <span className="h-8 w-8 rounded-xl bg-[#FEF5E2] text-[#B87D14] flex items-center justify-center shrink-0">
              <BellRing className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-[#B87D14] font-mono truncate">
            {formatInr(kpis.pending)}
          </p>
          <p className="text-[11px] text-[#7C8C8C] mt-0.5 truncate">
            Counter balance pending
          </p>
        </div>

        <div className="rounded-[20px] surface-card p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-[#7C8C8C] truncate">
              Partial / Overdue
            </p>
            <span className="h-8 w-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-[#101A1A] font-mono truncate">
            {kpis.partialCount}{" "}
            <span className="text-sm font-normal text-[#A0B0B0]">/</span>{" "}
            <span className="text-rose-600">{kpis.overdueCount}</span>
          </p>
          <p className="text-[11px] text-[#7C8C8C] mt-0.5 truncate">
            Needs follow-up
          </p>
        </div>
      </section>

      {/* Main Ledger Card */}
      <section className="rounded-[22px] surface-card overflow-hidden">
        {/* Search + Class & Status Toolbar */}
        <div className="p-4 sm:p-5 border-b border-[#EEF3F3] flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-[#839494] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              placeholder="Search student, roll no, term, or receipt..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl bg-[#F4F7F7] focus:bg-white border border-transparent focus:border-[#016563] pl-10 pr-4 py-2.5 text-sm text-[#101A1A] placeholder:text-[#839494] focus:outline-none focus:ring-3 focus:ring-[#016563]/12 transition"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              aria-label="Filter by class"
              className="rounded-xl bg-[#F4F7F7] hover:bg-[#E9F0F0] px-3 py-2 text-xs font-semibold text-[#101A1A] focus:outline-none cursor-pointer"
            >
              <option value="ALL">All Classes</option>
              {sortedClasses.map((c) => (
                <option key={c} value={c}>
                  Class {c}
                </option>
              ))}
            </select>

            <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#F4F7F7] p-1">
              {(["ALL", "Pending", "Partial", "Overdue", "Paid"] as const).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      statusFilter === st
                        ? "bg-[#016563] text-white shadow-2xs"
                        : "text-[#556666] hover:text-[#101A1A]"
                    }`}
                  >
                    {st}
                  </button>
                ),
              )}
            </div>
          </div>
        </div>

        {/* Empty State */}
        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center flex flex-col items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center">
              <IndianRupee className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#101A1A]">
                {fees.length === 0
                  ? "No fee bills created yet"
                  : "No matching fee records"}
              </p>
              <p className="text-xs text-[#647474] mt-1 max-w-sm">
                {fees.length === 0
                  ? "Click Assign Fee to bill an entire class or an individual student."
                  : "Try adjusting your search query, class filter, or status tab."}
              </p>
            </div>
            {fees.length === 0 && (
              <button
                type="button"
                onClick={() => setAssignOpen(true)}
                className="mt-1 btn-3d-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Assign First Fee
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
                    <th className="px-5 py-3.5">Student</th>
                    <th className="px-4 py-3.5">Term &amp; Due</th>
                    <th className="px-4 py-3.5 text-right">Total Fee (+/-)</th>
                    <th className="px-4 py-3.5 text-right">Paid</th>
                    <th className="px-4 py-3.5 text-right">Due Left</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">
                      Quick Pay / Receipt
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF3F3]">
                  {filtered.map((fee) => {
                    const balanceLeft = Math.max(
                      0,
                      Number(
                        (
                          Number(fee.total_due) - Number(fee.paid_amount)
                        ).toFixed(2),
                      ),
                    );
                    const hasAnyPayment = Number(fee.paid_amount) > 0;
                    const isRowBusy = busyRowId === fee.id;
                    const isAdjustingThis = adjusting?.feeId === fee.id;
                    const payInputVal =
                      payInputs[fee.id] ?? String(balanceLeft);

                    return (
                      <tr
                        key={fee.id}
                        className="hover:bg-[#F7FAFA] transition-colors"
                      >
                        {/* Student */}
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <span className="h-8 w-8 rounded-full bg-[#E7F3F2] text-[#016563] text-xs font-bold flex items-center justify-center shrink-0">
                              {getInitials(fee.students.name)}
                            </span>
                            <div className="min-w-0">
                              <p className="font-semibold text-[#101A1A] truncate">
                                {fee.students.name}
                              </p>
                              <p className="text-[11px] text-[#647474]">
                                Class {fee.students.class_section} · Roll #
                                {fee.students.roll_no}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* Term & Due */}
                        <td className="px-4 py-3.5">
                          <p className="font-medium text-[#101A1A] truncate max-w-[200px]">
                            {fee.term_name}
                          </p>
                          <p className="font-mono text-[11px] text-[#7C8C8C]">
                            Due: {fee.due_date}
                          </p>
                        </td>

                        {/* Direct +/- Total Fee Adjuster */}
                        <td className="px-4 py-3.5 text-right">
                          {isAdjustingThis ? (
                            <div className="inline-flex items-center gap-1 rounded-xl bg-[#F2F7F7] p-1 ring-1 ring-[#016563]/30">
                              <span
                                className={`px-1.5 py-0.5 rounded-md text-[11px] font-bold ${
                                  adjusting.mode === "add"
                                    ? "bg-[#E7F3F2] text-[#016563]"
                                    : "bg-rose-100 text-rose-700"
                                }`}
                              >
                                {adjusting.mode === "add" ? "+₹" : "-₹"}
                              </span>
                              <input
                                type="number"
                                autoFocus
                                min="1"
                                step="1"
                                placeholder="Amt"
                                value={adjusting.amount}
                                onChange={(e) =>
                                  setAdjusting({
                                    ...adjusting,
                                    amount: e.target.value,
                                  })
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    handleApplyFeeDelta(fee);
                                  }
                                }}
                                className="w-20 rounded-lg bg-white px-2 py-1 text-xs font-mono font-semibold text-[#101A1A] focus:outline-none"
                              />
                              <button
                                type="button"
                                disabled={isRowBusy}
                                onClick={() => handleApplyFeeDelta(fee)}
                                title="Apply fee change"
                                className="h-6 w-6 rounded-lg bg-[#016563] hover:bg-[#01514F] text-white flex items-center justify-center cursor-pointer disabled:opacity-50"
                              >
                                {isRowBusy ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Check className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => setAdjusting(null)}
                                title="Cancel"
                                className="h-6 w-6 rounded-lg bg-white hover:bg-[#E5EEEE] text-[#647474] flex items-center justify-center cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={isRowBusy || balanceLeft <= 0}
                                onClick={() =>
                                  setAdjusting({
                                    feeId: fee.id,
                                    mode: "remove",
                                    amount: "",
                                  })
                                }
                                title="Remove / deduct from total fee"
                                className="h-6 w-6 rounded-lg bg-[#F3F7F7] hover:bg-rose-50 text-[#647474] hover:text-rose-600 disabled:opacity-35 flex items-center justify-center transition cursor-pointer"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="font-mono font-semibold text-[#101A1A] min-w-[74px] text-right">
                                {formatInr(fee.total_due)}
                              </span>
                              <button
                                type="button"
                                disabled={isRowBusy}
                                onClick={() =>
                                  setAdjusting({
                                    feeId: fee.id,
                                    mode: "add",
                                    amount: "",
                                  })
                                }
                                title="Add extra charge to total fee"
                                className="h-6 w-6 rounded-lg bg-[#F3F7F7] hover:bg-[#E7F3F2] text-[#647474] hover:text-[#016563] disabled:opacity-35 flex items-center justify-center transition cursor-pointer"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                          )}
                        </td>

                        {/* Paid */}
                        <td className="px-4 py-3.5 text-right font-mono font-semibold text-[#016563]">
                          {formatInr(fee.paid_amount)}
                        </td>

                        {/* Due Left */}
                        <td className="px-4 py-3.5 text-right font-mono font-bold text-[#B87D14]">
                          {formatInr(balanceLeft)}
                        </td>

                        {/* Status */}
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${statusBadge(
                              fee.status,
                            )}`}
                          >
                            {fee.status === "Paid" && (
                              <CheckCircle2 className="h-3 w-3" />
                            )}
                            {fee.status}
                          </span>
                        </td>

                        {/* Inline Pay Amount + Pay Button + PDF */}
                        <td className="px-5 py-3.5">
                          <div className="flex items-center justify-end gap-1.5">
                            {balanceLeft > 0 && (
                              <div className="inline-flex items-center rounded-xl bg-[#F3F7F7] p-1 ring-1 ring-[#DCE4E4] focus-within:ring-[#016563] focus-within:bg-white transition">
                                <span className="pl-2 pr-1 text-xs font-bold text-[#647474]">
                                  ₹
                                </span>
                                <input
                                  type="number"
                                  min="1"
                                  max={balanceLeft}
                                  step="0.01"
                                  disabled={isRowBusy}
                                  value={payInputVal}
                                  onChange={(e) =>
                                    setPayInputs((prev) => ({
                                      ...prev,
                                      [fee.id]: e.target.value,
                                    }))
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      handleInlinePay(fee);
                                    }
                                  }}
                                  aria-label={`Pay amount for ${fee.students.name}`}
                                  className="w-[78px] bg-transparent py-1 pr-1.5 text-xs font-mono font-bold text-[#101A1A] focus:outline-none"
                                />
                                <button
                                  type="button"
                                  disabled={isRowBusy}
                                  onClick={() => handleInlinePay(fee)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#016563] hover:bg-[#01514F] disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-white transition cursor-pointer shrink-0"
                                >
                                  {isRowBusy && !isAdjustingThis ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    "Pay"
                                  )}
                                </button>
                              </div>
                            )}

                            {hasAnyPayment && (
                              <a
                                href={`/api/fees/${fee.id}/receipt`}
                                className="inline-flex items-center gap-1 rounded-xl bg-[#E7F3F2] hover:bg-[#D8ECEB] px-3 py-2 text-xs font-semibold text-[#016563] transition shrink-0"
                              >
                                <Download className="h-3.5 w-3.5" />
                                PDF
                              </a>
                            )}

                            {!hasAnyPayment && (
                              <button
                                type="button"
                                disabled={isRowBusy}
                                onClick={() => handleDeleteUnpaid(fee)}
                                title={
                                  deleteConfirmId === fee.id
                                    ? "Click again to confirm delete"
                                    : "Delete unpaid fee entry"
                                }
                                className={`inline-flex items-center justify-center rounded-xl p-2 text-xs font-semibold transition cursor-pointer shrink-0 ${
                                  deleteConfirmId === fee.id
                                    ? "bg-rose-600 text-white px-2.5"
                                    : "bg-[#F3F7F7] hover:bg-rose-50 text-[#7C8C8C] hover:text-rose-600"
                                }`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                {deleteConfirmId === fee.id && (
                                  <span className="ml-1">Sure?</span>
                                )}
                              </button>
                            )}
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
              {filtered.map((fee) => {
                const balanceLeft = Math.max(
                  0,
                  Number(
                    (Number(fee.total_due) - Number(fee.paid_amount)).toFixed(
                      2,
                    ),
                  ),
                );
                const hasAnyPayment = Number(fee.paid_amount) > 0;
                const isRowBusy = busyRowId === fee.id;
                const isAdjustingThis = adjusting?.feeId === fee.id;
                const payInputVal = payInputs[fee.id] ?? String(balanceLeft);

                return (
                  <div key={fee.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#101A1A] truncate">
                          {fee.students.name}
                        </p>
                        <p className="text-xs text-[#647474]">
                          Class {fee.students.class_section} · Roll #
                          {fee.students.roll_no} · Due{" "}
                          <span className="font-mono">{fee.due_date}</span>
                        </p>
                        <p className="text-xs text-[#3E4E4E] mt-0.5 truncate">
                          {fee.term_name}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusBadge(
                          fee.status,
                        )}`}
                      >
                        {fee.status}
                      </span>
                    </div>

                    {/* Total (+/-) | Paid | Due Left */}
                    <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[#F6F9F9] p-3 text-center">
                      <div>
                        <p className="text-[10px] text-[#7C8C8C]">Total Fee</p>
                        <div className="mt-0.5 flex items-center justify-center gap-1">
                          <button
                            type="button"
                            disabled={isRowBusy || balanceLeft <= 0}
                            onClick={() =>
                              setAdjusting({
                                feeId: fee.id,
                                mode: "remove",
                                amount: "",
                              })
                            }
                            aria-label="Remove from total fee"
                            className="h-5 w-5 rounded-md bg-white text-[#647474] hover:text-rose-600 disabled:opacity-35 flex items-center justify-center shadow-2xs cursor-pointer"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="text-xs font-mono font-bold text-[#101A1A]">
                            {formatInr(fee.total_due)}
                          </span>
                          <button
                            type="button"
                            disabled={isRowBusy}
                            onClick={() =>
                              setAdjusting({
                                feeId: fee.id,
                                mode: "add",
                                amount: "",
                              })
                            }
                            aria-label="Add to total fee"
                            className="h-5 w-5 rounded-md bg-white text-[#647474] hover:text-[#016563] disabled:opacity-35 flex items-center justify-center shadow-2xs cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                      <div>
                        <p className="text-[10px] text-[#7C8C8C]">Paid</p>
                        <p className="text-xs font-mono font-bold text-[#016563] mt-1">
                          {formatInr(fee.paid_amount)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-[#7C8C8C]">Due Left</p>
                        <p className="text-xs font-mono font-bold text-[#B87D14] mt-1">
                          {formatInr(balanceLeft)}
                        </p>
                      </div>
                    </div>

                    {/* Inline +/- Adjust Bar (Mobile) */}
                    {isAdjustingThis && (
                      <div className="flex items-center gap-2 rounded-xl bg-[#EFF6F6] p-2 ring-1 ring-[#016563]/30">
                        <span
                          className={`px-2 py-1 rounded-lg text-xs font-bold shrink-0 ${
                            adjusting.mode === "add"
                              ? "bg-[#016563] text-white"
                              : "bg-rose-600 text-white"
                          }`}
                        >
                          {adjusting.mode === "add" ? "Add ₹" : "Remove ₹"}
                        </span>
                        <input
                          type="number"
                          autoFocus
                          min="1"
                          step="1"
                          placeholder="Enter amount"
                          value={adjusting.amount}
                          onChange={(e) =>
                            setAdjusting({
                              ...adjusting,
                              amount: e.target.value,
                            })
                          }
                          className="flex-1 min-w-0 rounded-lg bg-white px-2.5 py-1.5 text-xs font-mono font-bold text-[#101A1A] focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={() => handleApplyFeeDelta(fee)}
                          className="rounded-lg bg-[#016563] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                        >
                          Apply
                        </button>
                        <button
                          type="button"
                          onClick={() => setAdjusting(null)}
                          className="p-1.5 text-[#647474] cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    )}

                    {/* Inline Quick Pay + PDF Row (Mobile) */}
                    <div className="flex items-center gap-2">
                      {balanceLeft > 0 && (
                        <div className="flex-1 flex items-center rounded-xl bg-[#F3F7F7] p-1 ring-1 ring-[#DCE4E4] focus-within:ring-[#016563] focus-within:bg-white">
                          <span className="pl-2.5 pr-1 text-xs font-bold text-[#647474]">
                            ₹
                          </span>
                          <input
                            type="number"
                            min="1"
                            max={balanceLeft}
                            step="0.01"
                            disabled={isRowBusy}
                            value={payInputVal}
                            onChange={(e) =>
                              setPayInputs((prev) => ({
                                ...prev,
                                [fee.id]: e.target.value,
                              }))
                            }
                            className="flex-1 min-w-0 bg-transparent py-1.5 text-xs font-mono font-bold text-[#101A1A] focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={isRowBusy}
                            onClick={() => handleInlinePay(fee)}
                            className="rounded-lg bg-[#016563] hover:bg-[#01514F] px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer shrink-0"
                          >
                            {isRowBusy && !isAdjustingThis
                              ? "Saving..."
                              : "Pay"}
                          </button>
                        </div>
                      )}

                      {hasAnyPayment && (
                        <a
                          href={`/api/fees/${fee.id}/receipt`}
                          className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#E7F3F2] px-3.5 py-2.5 text-xs font-semibold text-[#016563] shrink-0"
                        >
                          <Download className="h-3.5 w-3.5" />
                          PDF
                        </a>
                      )}

                      {!hasAnyPayment && (
                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={() => handleDeleteUnpaid(fee)}
                          className={`inline-flex items-center justify-center rounded-xl p-2.5 text-xs font-semibold shrink-0 cursor-pointer ${
                            deleteConfirmId === fee.id
                              ? "bg-rose-600 text-white px-3"
                              : "bg-[#F3F7F7] text-[#7C8C8C]"
                          }`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* CENTERED MODAL: Assign Fee (Bulk Class or Single Student) */}
      {assignOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="assign-fee-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#101A1A]/50 backdrop-blur-[3px]"
          onClick={() => setAssignOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[540px] max-h-[90vh] flex flex-col rounded-[26px] bg-white border border-[#DCE4E4] card-3d overflow-hidden"
          >
            <div className="px-6 py-5 border-b border-[#EDF2F2] bg-[#FAFDFD] flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="h-10 w-10 rounded-2xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center shrink-0">
                  <Plus className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="assign-fee-title"
                    className="text-base font-bold text-[#101A1A]"
                  >
                    Assign Fee Entry
                  </h3>
                  <p className="text-xs text-[#647474] mt-0.5 truncate">
                    Bill an entire class or add a custom fee for one student.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAssignOpen(false)}
                aria-label="Close modal"
                className="h-9 w-9 rounded-full bg-[#F2F6F6] hover:bg-[#E5EEEE] text-[#556666] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAssignFee} className="flex flex-col min-h-0">
              <div className="p-6 space-y-4 overflow-y-auto">
                <div className="grid grid-cols-2 rounded-xl bg-[#F2F6F6] p-1">
                  <button
                    type="button"
                    onClick={() => setAssignMode("bulk_class")}
                    className={`rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
                      assignMode === "bulk_class"
                        ? "bg-white text-[#016563] shadow-2xs"
                        : "text-[#556666]"
                    }`}
                  >
                    Bulk Class Billing
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssignMode("single")}
                    className={`rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
                      assignMode === "single"
                        ? "bg-white text-[#016563] shadow-2xs"
                        : "text-[#556666]"
                    }`}
                  >
                    Single Student
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                    Fee / Term Description{" "}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    required
                    placeholder="e.g. Term 2 Tuition Fee (2026-27)"
                    value={termName}
                    onChange={(e) => setTermName(e.target.value)}
                    className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm text-[#101A1A] focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                    {assignMode === "bulk_class"
                      ? "Target Class"
                      : "Select Student"}{" "}
                    <span className="text-rose-500">*</span>
                  </label>
                  {assignMode === "bulk_class" ? (
                    <select
                      value={targetClass}
                      onChange={(e) => setTargetClass(e.target.value)}
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm text-[#101A1A] focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14"
                    >
                      <option value="ALL">All Students</option>
                      {sortedClasses.map((c) => (
                        <option key={c} value={c}>
                          Class {c}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      required
                      value={selectedStudentId}
                      onChange={(e) => setSelectedStudentId(e.target.value)}
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm text-[#101A1A] focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14"
                    >
                      {sortedStudents.length === 0 ? (
                        <option value="">No students available</option>
                      ) : (
                        sortedStudents.map((s) => (
                          <option key={s.id} value={s.id}>
                            Class {s.class_section} · #{s.roll_no} — {s.name}
                          </option>
                        ))
                      )}
                    </select>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Fee Amount (₹) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      required
                      type="number"
                      min="1"
                      step="1"
                      placeholder="12500"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm font-mono text-[#101A1A] focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#3E4E4E] mb-1.5">
                      Due Date <span className="text-rose-500">*</span>
                    </label>
                    <input
                      required
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="w-full rounded-xl border border-[#CBD6D6] bg-white px-3.5 py-2.5 text-sm font-mono text-[#101A1A] focus:border-[#016563] focus:outline-none focus:ring-3 focus:ring-[#016563]/14"
                    />
                  </div>
                </div>
              </div>

              <div className="px-6 py-4 border-t border-[#EDF2F2] bg-[#FAFDFD] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setAssignOpen(false)}
                  className="rounded-xl bg-white hover:bg-[#EFF4F4] border border-[#DCE4E4] px-4 py-2.5 text-xs font-semibold text-[#556666] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="btn-3d-brand inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-60 cursor-pointer"
                >
                  {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {creating ? "Assigning..." : "Create Fee Bill"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
