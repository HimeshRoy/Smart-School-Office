import { requireAuth } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";

export default async function AdminPage() {
  const { user, school } = await requireAuth(["admin"]);
  const supabase = await createClient();
  const todayStr = new Date().toISOString().slice(0, 10);

  const [studentsRes, todayAttRes, feesRes, marksRes, leadsRes, draftsRes] =
    await Promise.all([
      supabase
        .from("students")
        .select("id, class_section")
        .eq("school_id", school.id),
      supabase
        .from("attendance_logs")
        .select("status")
        .eq("school_id", school.id)
        .eq("date", todayStr),
      supabase
        .from("fee_ledger")
        .select(
          `
          id,
          term_name,
          total_due,
          paid_amount,
          due_date,
          status,
          students!inner (class_section)
        `,
        )
        .eq("school_id", school.id),
      supabase
        .from("exam_marks")
        .select(
          `
          id,
          exam_name,
          percentage,
          grade,
          students!inner (name, class_section, roll_no)
        `,
        )
        .eq("school_id", school.id)
        .order("percentage", { ascending: false })
        .limit(4),
      supabase
        .from("admission_leads")
        .select(
          "id, parent_name, parent_phone, grade_interested, visit_date, status",
        )
        .eq("school_id", school.id)
        .order("created_at", { ascending: false })
        .limit(12),
      supabase
        .from("circulars")
        .select("id, title, target_group")
        .eq("school_id", school.id)
        .eq("status", "draft")
        .order("created_at", { ascending: false })
        .limit(5),
    ]);

  const students = studentsRes.data ?? [];
  const uniqueClasses = new Set(students.map((s) => s.class_section));

  const todayLogs = todayAttRes.data ?? [];
  const todayPresent = todayLogs.filter((l) => l.status === "P").length;
  const todayAbsent = todayLogs.filter((l) => l.status === "A").length;
  const todayAttendancePct =
    todayLogs.length > 0
      ? Number(((todayPresent / todayLogs.length) * 100).toFixed(1))
      : null;

  // Aggregate Fee Collection by Class + Calendar Deadlines
  const fees = feesRes.data ?? [];
  let totalBilled = 0;
  let totalCollected = 0;
  let overdueCount = 0;
  const classFeeMap = new Map<string, { collected: number; pending: number }>();
  const feeDueDateMap = new Map<string, number>();

  for (const f of fees) {
    const due = Number(f.total_due || 0);
    const paid = Number(f.paid_amount || 0);
    const pending = Math.max(0, due - paid);
    totalBilled += due;
    totalCollected += paid;
    if (f.status === "Overdue") overdueCount += 1;

    const stu = Array.isArray(f.students) ? f.students[0] : f.students;
    const cls = stu?.class_section ? `Class ${stu.class_section}` : "General";
    const cur = classFeeMap.get(cls) || { collected: 0, pending: 0 };
    cur.collected += paid;
    cur.pending += pending;
    classFeeMap.set(cls, cur);

    if (f.status !== "Paid" && f.due_date) {
      feeDueDateMap.set(f.due_date, (feeDueDateMap.get(f.due_date) || 0) + 1);
    }
  }

  const feeByClass = Array.from(classFeeMap.entries()).map(([label, vals]) => ({
    label,
    collected: Math.round(vals.collected),
    pending: Math.round(vals.pending),
  }));

  const leads = leadsRes.data ?? [];
  const visitsBooked = leads.filter((l) => l.status === "Visit Booked").length;

  const calendarEvents: {
    date: string;
    title: string;
    type: "visit" | "fee";
  }[] = [];
  for (const l of leads) {
    if (l.visit_date) {
      calendarEvents.push({
        date: l.visit_date,
        title: `Campus Visit: ${l.parent_name || "Parent"} (${l.grade_interested})`,
        type: "visit",
      });
    }
  }
  for (const [date, count] of feeDueDateMap.entries()) {
    calendarEvents.push({
      date,
      title: `Fee Due Deadline (${count} student${count > 1 ? "s" : ""})`,
      type: "fee",
    });
  }

  const topPerformers = (marksRes.data ?? []).map((m) => {
    const stu = Array.isArray(m.students) ? m.students[0] : m.students;
    return {
      id: m.id,
      name: stu?.name || "Student",
      classSection: stu?.class_section || "—",
      rollNo: stu?.roll_no || "—",
      examName: m.exam_name,
      percentage: Number(m.percentage),
      grade: m.grade,
    };
  });

  const pendingDrafts = (draftsRes.data ?? []).map((d) => ({
    id: d.id,
    title: d.title,
    targetGroup: d.target_group,
  }));

  return (
    <AdminDashboardClient
      userName={user.full_name}
      schoolName={school.name}
      kpis={{
        studentCount: students.length,
        classCount: uniqueClasses.size,
        todayPresent,
        todayAbsent,
        todayAttendancePct,
        totalBilled,
        totalCollected,
        totalPending: Math.max(0, totalBilled - totalCollected),
        overdueCount,
        leadsCount: leads.length,
        visitsBooked,
        pendingDraftsCount: pendingDrafts.length,
      }}
      feeByClass={feeByClass}
      topPerformers={topPerformers}
      recentLeads={leads.slice(0, 4).map((l) => ({
        id: l.id,
        parentName: l.parent_name || "Parent Caller",
        grade: l.grade_interested,
        phone: l.parent_phone,
        visitDate: l.visit_date,
        status: l.status,
      }))}
      pendingDrafts={pendingDrafts}
      calendarEvents={calendarEvents}
    />
  );
}
