import { requireAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  TransferCertificatesManager,
  type TcStudentOption,
  type TransferCertificateRow,
} from "@/components/principal/TransferCertificatesManager";

export default async function PrincipalTcPage() {
  const { school } = await requireAuth(["principal"]);
  const adminSupabase = createAdminClient();

  const [tcsRes, studentsRes, feesRes, ayRes] = await Promise.all([
    adminSupabase
      .from("transfer_certificates")
      .select("*")
      .eq("school_id", school.id)
      .order("issued_at", { ascending: false }),
    adminSupabase
      .from("students")
      .select(
        "id, admission_no, roll_no, name, class_section, date_of_birth, parent_name, parent_whatsapp",
      )
      .eq("school_id", school.id),
    adminSupabase
      .from("fee_ledger")
      .select("student_id, total_due, paid_amount")
      .eq("school_id", school.id),
    adminSupabase
      .from("academic_years")
      .select("name")
      .eq("school_id", school.id)
      .eq("is_active", true)
      .limit(1)
      .single(),
  ]);

  const certificates = (tcsRes.data ?? []) as TransferCertificateRow[];

  const pendingByStudent = new Map<string, number>();
  for (const f of feesRes.data ?? []) {
    const dueLeft = Math.max(
      0,
      Number(f.total_due || 0) - Number(f.paid_amount || 0),
    );
    if (dueLeft > 0) {
      pendingByStudent.set(
        f.student_id,
        Number(
          ((pendingByStudent.get(f.student_id) || 0) + dueLeft).toFixed(2),
        ),
      );
    }
  }

  const activeTcStudentIds = new Set(
    certificates
      .filter((tc) => tc.status === "Issued" && tc.student_id)
      .map((tc) => tc.student_id as string),
  );

  const students: TcStudentOption[] = (studentsRes.data ?? [])
    .map((s) => ({
      ...s,
      admission_no: s.admission_no ?? null,
      date_of_birth: s.date_of_birth ?? null,
      pending_fee: pendingByStudent.get(s.id) || 0,
      has_active_tc: activeTcStudentIds.has(s.id),
    }))
    .sort((a, b) => {
      const clsCmp = a.class_section.localeCompare(b.class_section, undefined, {
        numeric: true,
      });
      if (clsCmp !== 0) return clsCmp;
      return a.roll_no.localeCompare(b.roll_no, undefined, { numeric: true });
    });

  const year = new Date().getFullYear();
  const academicSession =
    ayRes.data?.name || `${year}-${String(year + 1).slice(-2)}`;

  return (
    <TransferCertificatesManager
      academicSession={academicSession}
      initialCertificates={certificates}
      initialStudents={students}
    />
  );
}
