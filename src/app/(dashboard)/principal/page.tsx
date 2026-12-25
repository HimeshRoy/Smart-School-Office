import { requireAuth } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { PrincipalDashboard } from "@/components/principal/PrincipalDashboard";

export default async function PrincipalPage() {
  const { user, school } = await requireAuth(["principal"]);
  const supabase = await createClient();

  const [studentsRes, attendanceRes, feesRes, leadsRes, circularsRes] =
    await Promise.all([
      supabase
        .from("students")
        .select("id", { count: "exact", head: true })
        .eq("school_id", school.id),
      supabase
        .from("attendance_logs")
        .select("date, status")
        .eq("school_id", school.id)
        .order("date", { ascending: false })
        .limit(1000),
      supabase
        .from("fee_ledger")
        .select("total_due, paid_amount, status")
        .eq("school_id", school.id),
      supabase
        .from("admission_leads")
        .select(
          "id, parent_name, parent_phone, grade_interested, visit_date, status, transcript, created_at",
        )
        .eq("school_id", school.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("circulars")
        .select(
          "id, title, target_group, status, sent_count, read_count, sent_at",
        )
        .eq("school_id", school.id)
        .order("created_at", { ascending: false })
        .limit(8),
    ]);

  // 1. Aggregate daily attendance trend (last 7 active dates)
  const dateBuckets = new Map<string, { present: number; absent: number }>();
  for (const row of attendanceRes.data ?? []) {
    const cur = dateBuckets.get(row.date) || { present: 0, absent: 0 };
    if (row.status === "P") cur.present += 1;
    else cur.absent += 1;
    dateBuckets.set(row.date, cur);
  }

  const sortedDates = Array.from(dateBuckets.keys()).sort();
  const recentDates = sortedDates.slice(-7);
  const attendanceTrend = recentDates.map((d) => {
    const b = dateBuckets.get(d)!;
    const total = b.present + b.absent;
    return {
      date: d.slice(5), // MM-DD
      pct: total > 0 ? Number(((b.present / total) * 100).toFixed(1)) : 0,
      present: b.present,
      absent: b.absent,
    };
  });

  const latestDate = sortedDates[sortedDates.length - 1];
  const latestBucket = latestDate ? dateBuckets.get(latestDate) : null;
  const latestTotal = latestBucket
    ? latestBucket.present + latestBucket.absent
    : 0;
  const todayAttendancePct =
    latestBucket && latestTotal > 0
      ? Number(((latestBucket.present / latestTotal) * 100).toFixed(1))
      : null;

  // 2. Fee totals
  const fees = feesRes.data ?? [];
  const totalBilled = fees.reduce(
    (sum, f) => sum + Number(f.total_due || 0),
    0,
  );
  const totalCollected = fees.reduce(
    (sum, f) => sum + Number(f.paid_amount || 0),
    0,
  );
  const totalPending = Math.max(0, totalBilled - totalCollected);
  const collectionRatePct =
    totalBilled > 0
      ? Number(((totalCollected / totalBilled) * 100).toFixed(1))
      : 0;

  // 3. Admission funnel
  const leads = leadsRes.data ?? [];
  const stageCounts = new Map<string, number>();
  for (const l of leads) {
    stageCounts.set(l.status, (stageCounts.get(l.status) || 0) + 1);
  }
  const leadFunnel = ["New", "Visit Booked", "Visited", "Enrolled"].map(
    (stage) => ({
      stage,
      count: stageCounts.get(stage) || 0,
    }),
  );

  const circulars = circularsRes.data ?? [];
  const circularsSent = circulars.filter((c) => c.status === "sent").length;

  return (
    <PrincipalDashboard
      principalName={user.full_name}
      schoolName={school.name}
      kpis={{
        totalStudents: studentsRes.count ?? 0,
        todayAttendancePct,
        todayPresent: latestBucket?.present ?? 0,
        todayAbsent: latestBucket?.absent ?? 0,
        totalBilled,
        totalCollected,
        totalPending,
        collectionRatePct,
        totalLeads: leads.length,
        visitsBooked: stageCounts.get("Visit Booked") || 0,
        enrolledLeads: stageCounts.get("Enrolled") || 0,
        circularsSent,
      }}
      attendanceTrend={attendanceTrend}
      leadFunnel={leadFunnel}
      recentLeads={leads.slice(0, 6)}
      recentCirculars={circulars}
    />
  );
}
