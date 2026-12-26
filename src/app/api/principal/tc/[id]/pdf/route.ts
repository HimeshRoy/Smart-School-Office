import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/api-guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { renderTransferCertificatePdfBuffer } from "@/lib/pdf/TransferCertificatePDF";

const uuidSchema = z.string().uuid();

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiRole(["principal", "admin"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "Invalid Transfer Certificate ID." },
      { status: 400 },
    );
  }

  const adminSupabase = createAdminClient();

  const { data: tc, error } = await adminSupabase
    .from("transfer_certificates")
    .select("*")
    .eq("id", id)
    .eq("school_id", auth.school.id)
    .single();

  if (error || !tc) {
    return NextResponse.json(
      { error: "Transfer Certificate not found." },
      { status: 404 },
    );
  }

  const [ayRes, issuerRes] = await Promise.all([
    adminSupabase
      .from("academic_years")
      .select("name")
      .eq("school_id", auth.school.id)
      .eq("is_active", true)
      .limit(1)
      .single(),
    tc.issued_by
      ? adminSupabase
          .from("users")
          .select("full_name")
          .eq("id", tc.issued_by)
          .eq("school_id", auth.school.id)
          .single()
      : Promise.resolve({ data: null }),
  ]);

  const year = new Date().getFullYear();
  const academicSession =
    ayRes.data?.name || `${year}-${String(year + 1).slice(-2)}`;

  const pdfBuffer = await renderTransferCertificatePdfBuffer({
    schoolName: auth.school.name,
    schoolAddress: auth.school.address || "Main Campus",
    academicSession,
    tcNumber: tc.tc_number,
    issuedDate: new Date(tc.issued_at).toISOString().slice(0, 10),
    status: tc.status === "Revoked" ? "Revoked" : "Issued",
    studentName: tc.student_name,
    rollNo: tc.roll_no,
    classSection: tc.class_section,
    parentName: tc.parent_name,
    admissionNo: tc.admission_no,
    dateOfBirth: tc.date_of_birth,
    dateOfLeaving: tc.date_of_leaving,
    promotionStatus: tc.promotion_status,
    feeDuesCleared: Boolean(tc.fee_dues_cleared),
    pendingFeeAtIssue: Number(tc.pending_fee_at_issue || 0),
    conduct: tc.conduct,
    reasonForLeaving: tc.reason_for_leaving,
    remarks: tc.remarks,
    principalName: issuerRes.data?.full_name || auth.user.full_name,
  });

  const safeFile = tc.tc_number.replace(/[^a-zA-Z0-9_-]+/g, "_");

  return new NextResponse(new Uint8Array(pdfBuffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="TransferCertificate_${safeFile}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
