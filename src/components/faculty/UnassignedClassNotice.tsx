import { GraduationCap } from "lucide-react";

export function UnassignedClassNotice({
  teacherName,
  schoolName,
}: {
  teacherName: string;
  schoolName: string;
}) {
  return (
    <div className="rounded-[22px] surface-card p-8 sm:p-12 text-center max-w-xl mx-auto my-8 space-y-3">
      <div className="h-12 w-12 rounded-2xl bg-[#E7F3F2] text-[#016563] flex items-center justify-center mx-auto">
        <GraduationCap className="h-6 w-6" />
      </div>
      <h2 className="text-lg font-bold text-[#101A1A]">
        No Class Assigned Yet
      </h2>
      <p className="text-sm text-[#556666] leading-relaxed">
        Hi {teacherName}, your faculty account at <strong>{schoolName}</strong>{" "}
        is active, but a class section has not been assigned yet. Ask your
        Principal to assign your class in <strong>Teachers</strong> or{" "}
        <strong>Academics</strong> to unlock attendance, marks, and class
        circulars.
      </p>
    </div>
  );
}
