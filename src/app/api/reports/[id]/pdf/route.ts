import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/api-guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { renderReportCardPdfBuffer } from "@/lib/pdf/ReportCardPDF";

const uuidSchema = z.string().uuid();

export async function GET(
     _request: Request,
     context: { params: Promise<{ id: string }> },
) {
     const auth = await requireApiRole(["principal", "admin", "faculty"]);
     if (!auth.ok) return auth.response;

     const { id } = await context.params;
     if (!uuidSchema.safeParse(id).success) {
          return NextResponse.json(
               { error: "Invalid report card ID." },
               { status: 400 },
          );
     }

     if (auth.user.role === "faculty" && !auth.user.assigned_class) {
          return NextResponse.json(
               { error: "No class is assigned to your faculty account." },
               { status: 403 },
          );
     }

     const adminSupabase = createAdminClient();

     const { data: mark, error } = await adminSupabase
          .from("exam_marks")
          .select(
               `
      id, exam_name, subjects_json, attendance_pct, created_at,
      students!inner (
        id, admission_no, roll_no, name, class_section, date_of_birth, gender, parent_name
      )
    `,
          )
          .eq("id", id)
          .eq("school_id", auth.school.id)
          .single();

     if (error || !mark) {
          return NextResponse.json(
               { error: "Report card record not found." },
               { status: 404 },
          );
     }

     const student = Array.isArray(mark.students)
          ? mark.students[0]
          : mark.students;

     if (
          auth.user.role === "faculty" &&
          student.class_section !== auth.user.assigned_class
     ) {
          return NextResponse.json(
               { error: "Forbidden for this class." },
               { status: 403 },
          );
     }

     const [ayRes, classRes, teacherFallbackRes, principalRes] = await Promise.all(
          [
               adminSupabase
                    .from("academic_years")
                    .select("name")
                    .eq("school_id", auth.school.id)
                    .eq("is_active", true)
                    .limit(1)
                    .single(),
               adminSupabase
                    .from("school_classes")
                    .select("grade, section, class_teacher_id")
                    .eq("school_id", auth.school.id)
                    .eq("class_section", student.class_section)
                    .limit(1)
                    .single(),
               adminSupabase
                    .from("users")
                    .select("full_name")
                    .eq("school_id", auth.school.id)
                    .eq("role", "faculty")
                    .eq("assigned_class", student.class_section)
                    .limit(1)
                    .single(),
               adminSupabase
                    .from("users")
                    .select("full_name")
                    .eq("school_id", auth.school.id)
                    .eq("role", "principal")
                    .limit(1)
                    .single(),
          ],
     );

     let classTeacherName = teacherFallbackRes.data?.full_name || null;
     if (classRes.data?.class_teacher_id) {
          const { data: linkedTeacher } = await adminSupabase
               .from("users")
               .select("full_name")
               .eq("id", classRes.data.class_teacher_id)
               .eq("school_id", auth.school.id)
               .single();
          if (linkedTeacher?.full_name) {
               classTeacherName = linkedTeacher.full_name;
          }
     }

     const pdfBuffer = await renderReportCardPdfBuffer({
          schoolName: auth.school.name,
          schoolAddress: auth.school.address || "Main Campus",
          examName: mark.exam_name,
          generatedDate: new Date().toISOString().slice(0, 10),
          studentName: student.name,
          rollNo: student.roll_no,
          classSection: student.class_section,
          grade: classRes.data?.grade ?? null,
          section: classRes.data?.section ?? null,
          session: ayRes.data?.name ?? null,
          admissionNo: student.admission_no ?? null,
          dateOfBirth: student.date_of_birth ?? null,
          gender: student.gender ?? null,
          parentName: student.parent_name,
          subjects: (mark.subjects_json as Record<string, number>) ?? {},
          attendancePct:
               mark.attendance_pct !== null ? Number(mark.attendance_pct) : null,
          classTeacherName,
          principalName: principalRes.data?.full_name ?? null,
     });

     const safeExam = mark.exam_name.replace(/[^a-zA-Z0-9_-]+/g, "_");
     const safeStudent = student.name.replace(/[^a-zA-Z0-9_-]+/g, "_");

     return new NextResponse(new Uint8Array(pdfBuffer), {
          headers: {
               "Content-Type": "application/pdf",
               "Content-Disposition": `attachment; filename="ReportCard_${safeExam}_${safeStudent}.pdf"`,
               "Cache-Control": "private, no-store",
          },
     });
}
