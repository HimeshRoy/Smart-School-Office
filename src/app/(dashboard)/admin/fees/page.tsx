import { requireAuth } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  FeeLedgerManager,
  type FeeLedgerRow,
  type FeeStudentOption,
} from "@/components/admin/FeeLedgerManager";

export default async function AdminFeesPage() {
  const { school } = await requireAuth(["admin"]);
  const supabase = await createClient();

  const [feesRes, studentsRes] = await Promise.all([
    supabase
      .from("fee_ledger")
      .select(
        `
        id,
        student_id,
        term_name,
        total_due,
        paid_amount,
        due_date,
        status,
        receipt_no,
        receipt_pdf_url,
        paid_at,
        last_reminder_at,
        students!inner (
          id,
          roll_no,
          name,
          class_section,
          parent_name,
          parent_whatsapp
        )
      `,
      )
      .eq("school_id", school.id)
      .order("due_date", { ascending: true }),
    supabase
      .from("students")
      .select("id, roll_no, name, class_section")
      .eq("school_id", school.id)
      .order("class_section", { ascending: true })
      .order("roll_no", { ascending: true }),
  ]);

  const initialFees: FeeLedgerRow[] = (feesRes.data ?? []).map((row) => ({
    ...(row as unknown as FeeLedgerRow),
    students: Array.isArray(row.students) ? row.students[0] : row.students,
  }));

  const students = (studentsRes.data ?? []) as FeeStudentOption[];
  const classes = Array.from(
    new Set(students.map((s) => s.class_section)),
  ).sort();

  return (
    <FeeLedgerManager
      initialFees={initialFees}
      classes={classes}
      students={students}
    />
  );
}
