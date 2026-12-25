import { requireAuth } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  AdmissionLeadsManager,
  type AdmissionLeadRow,
} from "@/components/admin/AdmissionLeadsManager";

export default async function AdminLeadsPage() {
  const { school } = await requireAuth(["admin"]);
  const supabase = await createClient();

  const { data } = await supabase
    .from("admission_leads")
    .select("*")
    .eq("school_id", school.id)
    .order("created_at", { ascending: false });

  return (
    <AdmissionLeadsManager initialLeads={(data ?? []) as AdmissionLeadRow[]} />
  );
}
