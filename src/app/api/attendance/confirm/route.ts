import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/api-guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { sendWhatsAppTemplate } from "@/lib/whatsapp/client";

const confirmAttendanceSchema = z.object({
     class_section: z.string().min(1).max(20),
     date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format (YYYY-MM-DD)."),
     register_photo_url: z.string().max(400).optional().nullable(),
     absent_student_ids: z.array(z.string().uuid()).max(300),
});

export async function POST(request: Request) {
     const auth = await requireApiRole(["admin"]);
     if (!auth.ok) return auth.response;

     const limited = enforceRateLimit(request, {
          keyPrefix: "attendance-confirm",
          identifier: auth.user.id,
          limit: 20,
          windowMs: 60_000,
     });
     if (limited) return limited;

     let body: unknown;
     try {
          body = await request.json();
     } catch {
          return NextResponse.json(
               { error: "Invalid JSON payload." },
               { status: 400 },
          );
     }

     const parsed = confirmAttendanceSchema.safeParse(body);
     if (!parsed.success) {
          return NextResponse.json(
               { error: parsed.error.issues[0]?.message || "Invalid attendance payload." },
               { status: 400 },
          );
     }

     const classSection = parsed.data.class_section.trim().toUpperCase();
     const { date, absent_student_ids } = parsed.data;

     // Ensure any stored photo path strictly belongs to this school's storage namespace
     const rawPhoto = parsed.data.register_photo_url?.trim() || null;
     const safePhotoPath =
          rawPhoto && rawPhoto.startsWith(`${auth.school.id}/registers/`)
               ? rawPhoto
               : null;

     const adminSupabase = createAdminClient();

     // Fetch class roster strictly scoped to this school & class
     const { data: students, error: stuErr } = await adminSupabase
          .from("students")
          .select("id, roll_no, name, parent_name, parent_whatsapp")
          .eq("school_id", auth.school.id)
          .eq("class_section", classSection);

     if (stuErr) {
          return NextResponse.json({ error: stuErr.message }, { status: 500 });
     }

     if (!students || students.length === 0) {
          return NextResponse.json(
               { error: `No students registered in Class ${classSection}.` },
               { status: 404 },
          );
     }

     const absentSet = new Set(absent_student_ids);

     const upsertRows = students.map((student) => ({
          school_id: auth.school.id,
          student_id: student.id,
          date,
          status: absentSet.has(student.id) ? ("A" as const) : ("P" as const),
          register_photo_url: safePhotoPath,
          confirmed_by: auth.user.id,
          wa_sent: false,
     }));

     const { error: upsertErr } = await adminSupabase
          .from("attendance_logs")
          .upsert(upsertRows, { onConflict: "student_id,date" });

     if (upsertErr) {
          return NextResponse.json({ error: upsertErr.message }, { status: 500 });
     }

     // Dispatch WhatsApp alerts in batches of 15 for absent students only
     const absentStudents = students.filter((s) => absentSet.has(s.id));
     const whatsappResults: {
          studentName: string;
          to: string;
          mode: "live" | "sandbox";
          delivered: boolean;
          error?: string;
     }[] = [];

     const deliveredStudentIds: string[] = [];
     const BATCH_SIZE = 15;

     for (let i = 0; i < absentStudents.length; i += BATCH_SIZE) {
          const batch = absentStudents.slice(i, i + BATCH_SIZE);
          const results = await Promise.all(
               batch.map(async (student) => {
                    const wa = await sendWhatsAppTemplate({
                         to: student.parent_whatsapp,
                         templateName: "student_absent_alert",
                         bodyParams: [
                              student.parent_name,
                              student.name,
                              classSection,
                              date,
                              auth.school.name,
                         ],
                         phoneNumberId: auth.school.wa_phone_id,
                    });
                    if (wa.delivered) deliveredStudentIds.push(student.id);
                    return {
                         studentName: student.name,
                         to: student.parent_whatsapp,
                         mode: wa.mode,
                         delivered: wa.delivered,
                         error: wa.error,
                    };
               }),
          );
          whatsappResults.push(...results);
     }

     if (deliveredStudentIds.length > 0) {
          await adminSupabase
               .from("attendance_logs")
               .update({ wa_sent: true })
               .eq("school_id", auth.school.id)
               .eq("date", date)
               .in("student_id", deliveredStudentIds);
     }

     const absentCount = absentStudents.length;
     const presentCount = students.length - absentCount;

     return NextResponse.json({
          saved_count: upsertRows.length,
          present_count: presentCount,
          absent_count: absentCount,
          whatsapp_results: whatsappResults,
     });
}
