export interface GradeResult {
     totalObtained: number;
     totalMax: number;
     percentage: number;
     grade: string;
     remark: string;
     passed: boolean;
}

export function computeAcademicResult(
     subjects: Record<string, number>,
     maxPerSubject = 100
): GradeResult {
     const entries = Object.entries(subjects);
     if (entries.length === 0) {
          return {
               totalObtained: 0,
               totalMax: 0,
               percentage: 0,
               grade: 'N/A',
               remark: 'No marks entered',
               passed: false,
          };
     }

     const totalObtained = entries.reduce((sum, [, mark]) => sum + Number(mark || 0), 0);
     const totalMax = entries.length * maxPerSubject;
     const percentage = Number(((totalObtained / totalMax) * 100).toFixed(2));
     const failedAny = entries.some(([, mark]) => Number(mark) < maxPerSubject * 0.33);

     let grade = 'E';
     let remark = 'Needs Improvement';

     if (percentage >= 91) {
          grade = 'A1';
          remark = 'Outstanding Performance';
     } else if (percentage >= 81) {
          grade = 'A2';
          remark = 'Excellent Work';
     } else if (percentage >= 71) {
          grade = 'B1';
          remark = 'Very Good';
     } else if (percentage >= 61) {
          grade = 'B2';
          remark = 'Good Effort';
     } else if (percentage >= 51) {
          grade = 'C1';
          remark = 'Satisfactory';
     } else if (percentage >= 41) {
          grade = 'C2';
          remark = 'Fair — Can Do Better';
     } else if (percentage >= 33) {
          grade = 'D';
          remark = 'Pass — Requires Attention';
     }

     return {
          totalObtained: Number(totalObtained.toFixed(1)),
          totalMax,
          percentage,
          grade: failedAny && grade !== 'E' ? 'E' : grade,
          remark: failedAny ? 'Compartment / Needs Support' : remark,
          passed: !failedAny && percentage >= 33,
     };
}

export function subjectGrade(mark: number, max = 100): string {
     const pct = (mark / max) * 100;
     if (pct >= 91) return 'A1';
     if (pct >= 81) return 'A2';
     if (pct >= 71) return 'B1';
     if (pct >= 61) return 'B2';
     if (pct >= 51) return 'C1';
     if (pct >= 41) return 'C2';
     if (pct >= 33) return 'D';
     return 'E';
}
