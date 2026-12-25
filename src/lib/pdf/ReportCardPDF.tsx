import React from "react";
import {
  Document,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";
import { computeAcademicResult, subjectGrade } from "@/lib/academics/grading";

export interface TermMarks {
  periodicTest: number; // out of 10
  multipleAssessment: number; // out of 5
  portfolio: number; // out of 5
  exam: number; // out of 80 (half yearly / final)
}

export interface GradeRow {
  subject: string;
  term1: string;
  term2: string;
}

export interface ReportCardPdfData {
  schoolName: string;
  schoolAddress: string;
  examName: string;
  generatedDate: string;
  studentName: string;
  rollNo: string;
  classSection: string; // e.g. "7A", "3-A", "NURSERY-A"
  parentName: string;
  subjects: Record<string, number>;
  attendancePct: number | null;
  // Optional metadata (auto-populated from students / school_classes / users / academic_years)
  grade?: string | null;
  section?: string | null;
  session?: string | null; // e.g. "2026-27"
  admissionNo?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  motherName?: string | null;
  schoolPhone?: string | null;
  email?: string | null;
  website?: string | null;
  classTeacherName?: string | null;
  principalName?: string | null;
  attendanceDays?: { present: number; total: number };
  termMarks?: Record<string, { term1: TermMarks; term2: TermMarks }>;
  coScholastic?: GradeRow[];
  activities?: GradeRow[];
  teacherRemarks?: string;
  promotedTo?: string;
}

const BRAND = "#016563";
const BRAND_DEEP = "#014241";
const BRAND_TINT = "#E7F3F2";
const SURFACE_SUBTLE = "#F5F9F9";
const BORDER = "#C5D4D4";
const INK = "#101A1A";
const INK_MUTED = "#556666";
const PASS_BG = "#ECFDF5";
const PASS_TEXT = "#047857";
const FAIL_BG = "#FEF2F2";
const FAIL_TEXT = "#B91C1C";

const s = StyleSheet.create({
  page: {
    paddingVertical: 26,
    paddingHorizontal: 30,
    fontFamily: "Helvetica",
    fontSize: 8.5,
    color: INK,
    backgroundColor: "#FFFFFF",
  },
  outerBorder: {
    flex: 1,
    borderWidth: 1.8,
    borderColor: BRAND,
    borderRadius: 6,
    paddingVertical: 18,
    paddingHorizontal: 18,
    position: "relative",
  },
  header: {
    alignItems: "center",
    borderBottomWidth: 1.4,
    borderBottomColor: BRAND,
    paddingBottom: 10,
    marginBottom: 10,
  },
  schoolName: {
    fontFamily: "Helvetica-Bold",
    fontSize: 17.5,
    color: BRAND_DEEP,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    textAlign: "center",
  },
  address: {
    fontSize: 8.5,
    color: INK_MUTED,
    marginTop: 3,
    textAlign: "center",
  },
  contact: {
    fontSize: 7.8,
    color: INK_MUTED,
    marginTop: 2,
    textAlign: "center",
  },
  examBand: {
    marginTop: 8,
    backgroundColor: BRAND,
    color: "#FFFFFF",
    borderRadius: 4,
    paddingVertical: 4.5,
    paddingHorizontal: 16,
    fontFamily: "Helvetica-Bold",
    fontSize: 9.5,
    letterSpacing: 0.7,
    textTransform: "uppercase",
  },
  infoWrap: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  infoTable: {
    width: "49.2%",
    borderTopWidth: 0.75,
    borderLeftWidth: 0.75,
    borderColor: BORDER,
  },
  infoRow: {
    flexDirection: "row",
  },
  infoLabel: {
    width: "42%",
    backgroundColor: SURFACE_SUBTLE,
    color: BRAND_DEEP,
    fontFamily: "Helvetica-Bold",
    fontSize: 8,
    paddingVertical: 3.5,
    paddingHorizontal: 5,
    borderRightWidth: 0.75,
    borderBottomWidth: 0.75,
    borderColor: BORDER,
  },
  infoValue: {
    width: "58%",
    color: INK,
    fontSize: 8.2,
    paddingVertical: 3.5,
    paddingHorizontal: 5,
    borderRightWidth: 0.75,
    borderBottomWidth: 0.75,
    borderColor: BORDER,
  },
  table: {
    borderTopWidth: 0.75,
    borderLeftWidth: 0.75,
    borderColor: BORDER,
  },
  row: {
    flexDirection: "row",
  },
  cell: {
    borderRightWidth: 0.75,
    borderBottomWidth: 0.75,
    borderColor: BORDER,
    paddingVertical: 4,
    paddingHorizontal: 4,
    justifyContent: "center",
  },
  head: {
    fontFamily: "Helvetica-Bold",
    fontSize: 7.6,
    backgroundColor: BRAND_DEEP,
    color: "#FFFFFF",
  },
  subHead: {
    fontFamily: "Helvetica-Bold",
    fontSize: 7.4,
    backgroundColor: BRAND_TINT,
    color: BRAND_DEEP,
  },
  rowAlt: {
    backgroundColor: "#FAFDFD",
  },
  gap: {
    marginTop: 9,
  },
  summaryWrap: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 9,
  },
  summaryCard: {
    width: "24%",
    borderWidth: 0.75,
    borderColor: BORDER,
    borderRadius: 4,
    backgroundColor: SURFACE_SUBTLE,
    paddingVertical: 6,
    paddingHorizontal: 6,
    alignItems: "center",
  },
  summaryLabel: {
    fontSize: 7.2,
    color: INK_MUTED,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  summaryValue: {
    fontSize: 10.5,
    fontFamily: "Helvetica-Bold",
    color: BRAND_DEEP,
    marginTop: 2,
  },
  two: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  half: {
    width: "49.2%",
  },
  remarksBox: {
    marginTop: 9,
    borderWidth: 0.75,
    borderColor: BORDER,
    borderRadius: 4,
    backgroundColor: SURFACE_SUBTLE,
    paddingVertical: 7,
    paddingHorizontal: 9,
    lineHeight: 1.4,
  },
  resultRow: {
    marginTop: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 4,
    borderWidth: 0.75,
  },
  resultPass: {
    backgroundColor: PASS_BG,
    borderColor: "#A7F3D0",
  },
  resultFail: {
    backgroundColor: FAIL_BG,
    borderColor: "#FECACA",
  },
  resultTextPass: {
    fontFamily: "Helvetica-Bold",
    fontSize: 8.5,
    color: PASS_TEXT,
  },
  resultTextFail: {
    fontFamily: "Helvetica-Bold",
    fontSize: 8.5,
    color: FAIL_TEXT,
  },
  issuedText: {
    fontSize: 7.8,
    color: INK_MUTED,
  },
  bold: {
    fontFamily: "Helvetica-Bold",
  },
  bottomArea: {
    position: "absolute",
    bottom: 16,
    left: 18,
    right: 18,
  },
  signatures: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: 22,
    marginBottom: 10,
  },
  sigBlock: {
    width: "30%",
    alignItems: "center",
  },
  sigLine: {
    width: "100%",
    borderBottomWidth: 0.85,
    borderBottomColor: "#839494",
    marginBottom: 4,
  },
  sigRole: {
    fontSize: 8.2,
    fontFamily: "Helvetica-Bold",
    color: BRAND_DEEP,
  },
  sigName: {
    fontSize: 7.8,
    color: INK_MUTED,
    marginTop: 2,
    textAlign: "center",
  },
  digitalNote: {
    borderTopWidth: 0.6,
    borderTopColor: "#DCE6E6",
    paddingTop: 5,
    textAlign: "center",
    fontSize: 7.3,
    color: INK_MUTED,
  },
});

const round1 = (n: number) => Math.round(n * 10) / 10;
const termTotal = (t: TermMarks) =>
  round1(t.periodicTest + t.multipleAssessment + t.portfolio + t.exam);

function parseClassAndSection(
  classSection: string,
  explicitGrade?: string | null,
  explicitSection?: string | null,
): { className: string; sectionName: string } {
  if (explicitGrade?.trim() || explicitSection?.trim()) {
    return {
      className: explicitGrade?.trim() || classSection.trim() || "—",
      sectionName: explicitSection?.trim().toUpperCase() || "—",
    };
  }

  const raw = (classSection || "").trim();
  if (!raw) return { className: "—", sectionName: "—" };

  // Handles "3-A", "NURSERY-A", "7 A", "10 - B"
  const sepMatch = raw.match(/^(.+?)[\s-]+([A-Za-z0-9]+)$/);
  if (sepMatch) {
    return {
      className: sepMatch[1].trim(),
      sectionName: sepMatch[2].trim().toUpperCase(),
    };
  }

  // Handles compact ERP labels like "7A", "10B", "12SCI"
  const compactMatch = raw.match(/^(\d+)([A-Za-z]+)$/);
  if (compactMatch) {
    return {
      className: compactMatch[1],
      sectionName: compactMatch[2].toUpperCase(),
    };
  }

  return { className: raw, sectionName: "—" };
}

function InfoTable({ rows }: { rows: [string, string][] }) {
  return (
    <View style={s.infoTable}>
      {rows.map(([label, value]) => (
        <View key={label} style={s.infoRow}>
          <Text style={s.infoLabel}>{label}</Text>
          <Text style={s.infoValue}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

function TableRow({
  cells,
  widths,
  variant = "body",
  leftCount = 1,
}: {
  cells: (string | number)[];
  widths: number[];
  variant?: "head" | "subHead" | "body" | "alt";
  leftCount?: number;
}) {
  const variantStyle =
    variant === "head"
      ? s.head
      : variant === "subHead"
        ? s.subHead
        : variant === "alt"
          ? s.rowAlt
          : {};

  return (
    <View style={s.row} wrap={false}>
      {cells.map((c, i) => (
        <View key={i} style={[s.cell, variantStyle, { flex: widths[i] }]}>
          <Text style={{ textAlign: i < leftCount ? "left" : "center" }}>
            {c}
          </Text>
        </View>
      ))}
    </View>
  );
}

function GradeTable({ title, rows }: { title: string; rows: GradeRow[] }) {
  return (
    <View style={[s.table, s.half]}>
      <TableRow variant="head" cells={[title]} widths={[1]} leftCount={0} />
      <TableRow
        variant="subHead"
        cells={["Area / Activity", "Term 1", "Term 2"]}
        widths={[3, 1, 1]}
      />
      {rows.map((r, idx) => (
        <TableRow
          key={r.subject}
          variant={idx % 2 === 1 ? "alt" : "body"}
          cells={[r.subject, r.term1, r.term2]}
          widths={[3, 1, 1]}
        />
      ))}
    </View>
  );
}

const SCHOLASTIC_W = [2.2, 1, 1.4, 1.1, 1, 1, 1, 1.4, 1.1, 1, 1, 1.2, 1];

function ScholasticTable({
  terms,
  overall,
}: {
  terms: NonNullable<ReportCardPdfData["termMarks"]>;
  overall: Record<string, number>;
}) {
  const marks = (t: TermMarks) => [
    t.periodicTest,
    t.multipleAssessment,
    t.portfolio,
    t.exam,
    termTotal(t),
  ];
  return (
    <View style={s.table}>
      <TableRow
        variant="head"
        cells={["Scholastic Subjects", "Term 1", "Term 2", "Overall"]}
        widths={[2.2, 5.5, 5.5, 2.2]}
      />
      <TableRow
        variant="subHead"
        widths={SCHOLASTIC_W}
        cells={[
          "Subjects",
          "PT\n(10)",
          "Mult.\nAssess\n(5)",
          "Port-\nfolio\n(5)",
          "Half\nYearly\n(80)",
          "Total\n(100)",
          "PT\n(10)",
          "Mult.\nAssess\n(5)",
          "Port-\nfolio\n(5)",
          "Final\n(80)",
          "Total\n(100)",
          "Marks\nObt.",
          "Grade",
        ]}
      />
      {Object.entries(terms).map(([subject, t], idx) => (
        <TableRow
          key={subject}
          variant={idx % 2 === 1 ? "alt" : "body"}
          widths={SCHOLASTIC_W}
          cells={[
            subject,
            ...marks(t.term1),
            ...marks(t.term2),
            overall[subject],
            subjectGrade(overall[subject]),
          ]}
        />
      ))}
    </View>
  );
}

function ReportCardDocument({ data }: { data: ReportCardPdfData }) {
  const overall = data.termMarks
    ? Object.fromEntries(
        Object.entries(data.termMarks).map(([sub, t]) => [
          sub,
          round1((termTotal(t.term1) + termTotal(t.term2)) / 2),
        ]),
      )
    : data.subjects;

  const result = computeAcademicResult(overall);

  const { className, sectionName } = parseClassAndSection(
    data.classSection,
    data.grade,
    data.section,
  );

  const contactLine = [
    data.schoolPhone ? `Ph: ${data.schoolPhone}` : null,
    data.email ? `Email: ${data.email}` : null,
    data.website ? `Web: ${data.website}` : null,
  ]
    .filter(Boolean)
    .join("   |   ");

  const leftInfo: [string, string][] = [
    ["Student's Name", data.studentName],
    ["Parent / Guardian", data.parentName],
    ["Date of Birth", data.dateOfBirth || "—"],
    [
      data.motherName ? "Mother's Name" : "Gender",
      data.motherName || data.gender || "—",
    ],
  ];

  const rightInfo: [string, string][] = [
    ["Admission No.", data.admissionNo || "—"],
    ["Class", className],
    ["Section", sectionName],
    ["Roll No.", `#${data.rollNo}`],
  ];

  const attendanceLabel = data.attendanceDays
    ? `${data.attendanceDays.present}/${data.attendanceDays.total}`
    : data.attendancePct !== null
      ? `${data.attendancePct}%`
      : "N/A";

  const examBanner = data.session
    ? `${data.examName}  •  Session ${data.session}`
    : data.examName;

  const summaryItems: [string, string][] = [
    ["Total Marks", `${round1(result.totalObtained)} / ${result.totalMax}`],
    ["Percentage", `${result.percentage}%`],
    ["Overall Grade", result.grade],
    ["Attendance", attendanceLabel],
  ];

  return (
    <Document
      title={`Report Card - ${data.studentName} - ${data.examName}`}
      author={data.schoolName}
    >
      <Page size="A4" style={s.page}>
        <View style={s.outerBorder}>
          {/* School Letterhead (Text-only, zero images) */}
          <View style={s.header}>
            <Text style={s.schoolName}>{data.schoolName}</Text>
            <Text style={s.address}>{data.schoolAddress}</Text>
            {contactLine ? <Text style={s.contact}>{contactLine}</Text> : null}
            <Text style={s.examBand}>{examBanner}</Text>
          </View>

          {/* Student Particulars Grid (Separate Class, Section & Admission No.) */}
          <View style={s.infoWrap}>
            <InfoTable rows={leftInfo} />
            <InfoTable rows={rightInfo} />
          </View>

          {/* Scholastic Marks Table */}
          {data.termMarks ? (
            <ScholasticTable terms={data.termMarks} overall={overall} />
          ) : (
            <View style={s.table}>
              <TableRow
                variant="head"
                cells={[
                  "Sl.",
                  "Subject",
                  "Max Marks",
                  "Marks Obtained",
                  "Grade",
                ]}
                widths={[0.6, 3.2, 1.2, 1.3, 1]}
                leftCount={2}
              />
              {Object.entries(overall).map(([sub, m], idx) => (
                <TableRow
                  key={sub}
                  variant={idx % 2 === 1 ? "alt" : "body"}
                  cells={[idx + 1, sub, 100, m, subjectGrade(m)]}
                  widths={[0.6, 3.2, 1.2, 1.3, 1]}
                  leftCount={2}
                />
              ))}
            </View>
          )}

          {/* Performance Summary Strip */}
          <View style={s.summaryWrap}>
            {summaryItems.map(([label, value]) => (
              <View key={label} style={s.summaryCard}>
                <Text style={s.summaryLabel}>{label}</Text>
                <Text style={s.summaryValue}>{value}</Text>
              </View>
            ))}
          </View>

          {/* Optional Co-Scholastic & Activities */}
          {data.coScholastic?.length || data.activities?.length ? (
            <View style={[s.two, s.gap]}>
              <GradeTable
                title="Co-Scholastic Areas (5-Point Scale)"
                rows={data.coScholastic ?? []}
              />
              <GradeTable
                title="Activities / Skills (3-Point Scale)"
                rows={data.activities ?? []}
              />
            </View>
          ) : null}

          {/* 8-Point Scholastic Grading Scale */}
          <View style={[s.table, s.gap]}>
            <TableRow
              variant="subHead"
              cells={["Scholastic Grading Scale (8-Point Scale)"]}
              widths={[1]}
              leftCount={0}
            />
            <TableRow
              widths={[2, 1, 1, 1, 1, 1, 1, 1, 1]}
              cells={[
                "Marks Range (%)",
                "91-100",
                "81-90",
                "71-80",
                "61-70",
                "51-60",
                "41-50",
                "33-40",
                "0-32",
              ]}
            />
            <TableRow
              variant="alt"
              widths={[2, 1, 1, 1, 1, 1, 1, 1, 1]}
              cells={["Grade", "A1", "A2", "B1", "B2", "C1", "C2", "D", "E"]}
            />
          </View>

          {/* Teacher Remarks */}
          <View style={s.remarksBox}>
            <Text>
              <Text style={s.bold}>Class Teacher&apos;s Remarks: </Text>
              {data.teacherRemarks || result.remark}
            </Text>
          </View>

          {/* Result Status & Issued Date */}
          <View
            style={[s.resultRow, result.passed ? s.resultPass : s.resultFail]}
          >
            <Text style={result.passed ? s.resultTextPass : s.resultTextFail}>
              {result.passed
                ? data.promotedTo
                  ? `RESULT: PASSED  •  PROMOTED TO ${data.promotedTo.toUpperCase()}`
                  : "RESULT: PASSED"
                : "RESULT: NEEDS IMPROVEMENT"}
            </Text>
            <Text style={s.issuedText}>Issued on: {data.generatedDate}</Text>
          </View>

          {/* Signatures (Text-only with Teacher & Principal Names) + Digital Footer */}
          <View style={s.bottomArea}>
            <View style={s.signatures}>
              <View style={s.sigBlock}>
                <View style={s.sigLine} />
                <Text style={s.sigRole}>Parent / Guardian</Text>
                <Text style={s.sigName}>{data.parentName}</Text>
              </View>

              <View style={s.sigBlock}>
                <View style={s.sigLine} />
                <Text style={s.sigRole}>Class Teacher</Text>
                <Text style={s.sigName}>
                  {data.classTeacherName || "Class Incharge"}
                </Text>
              </View>

              <View style={s.sigBlock}>
                <View style={s.sigLine} />
                <Text style={s.sigRole}>Principal (Seal)</Text>
                <Text style={s.sigName}>
                  {data.principalName || data.schoolName}
                </Text>
              </View>
            </View>

            <Text style={s.digitalNote}>
              This is a digitally generated official academic progress report
              issued by {data.schoolName} via Smart School Office.
            </Text>
          </View>
        </View>
      </Page>
    </Document>
  );
}

export async function renderReportCardPdfBuffer(
  data: ReportCardPdfData,
): Promise<Buffer> {
  return await renderToBuffer(<ReportCardDocument data={data} />);
}
