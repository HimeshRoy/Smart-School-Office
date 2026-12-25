import React from "react";
import {
  Document,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";

export interface FeeItem {
  name: string;
  amount: number;
}

export interface ReceiptPdfData {
  receiptNo: string;
  paidAt: string;
  schoolName: string;
  schoolAddress: string;
  studentName: string;
  rollNo: string;
  classSection: string;
  parentName: string;
  parentWhatsApp: string;
  termName: string;
  totalDue: number;
  paidAmount: number;
  latestPayment?: number;
  dueDate: string;
  // Optional metadata
  schoolPhone?: string;
  session?: string; // e.g. "2026-27"
  admissionNo?: string | null;
  paymentMode?: string;
  feeItems?: FeeItem[];
}

const BRAND = "#016563";
const BRAND_DEEP = "#014241";
const BRAND_TINT = "#E7F3F2";
const SURFACE_SUBTLE = "#F5F9F9";
const BORDER = "#C5D4D4";
const INK = "#101A1A";
const INK_MUTED = "#556666";
const AMBER = "#B45309";
const AMBER_BG = "#FEF7E8";

type ViewStyleProp = React.ComponentProps<typeof View>["style"];

const styles = StyleSheet.create({
  page: {
    paddingTop: 22,
    paddingBottom: 20,
    paddingHorizontal: 32,
    fontFamily: "Helvetica",
    fontSize: 9,
    color: INK,
    backgroundColor: "#FFFFFF",
    justifyContent: "space-between",
  },
  copyCard: {
    borderWidth: 1,
    borderColor: BRAND,
    borderRadius: 5,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  schoolName: {
    fontSize: 14.5,
    fontFamily: "Helvetica-Bold",
    color: BRAND_DEEP,
    textAlign: "center",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  address: {
    fontSize: 8,
    color: INK_MUTED,
    textAlign: "center",
    marginTop: 2,
  },
  band: {
    backgroundColor: BRAND,
    color: "#FFFFFF",
    fontFamily: "Helvetica-Bold",
    fontSize: 9.5,
    letterSpacing: 0.8,
    textAlign: "center",
    paddingVertical: 4,
    borderRadius: 3,
    marginTop: 6,
    marginBottom: 8,
  },
  infoWrap: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8,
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
    width: "40%",
    backgroundColor: SURFACE_SUBTLE,
    color: BRAND_DEEP,
    fontFamily: "Helvetica-Bold",
    fontSize: 8.2,
    paddingVertical: 3,
    paddingHorizontal: 5,
    borderRightWidth: 0.75,
    borderBottomWidth: 0.75,
    borderColor: BORDER,
  },
  infoValue: {
    width: "60%",
    color: INK,
    fontSize: 8.4,
    paddingVertical: 3,
    paddingHorizontal: 5,
    borderRightWidth: 0.75,
    borderBottomWidth: 0.75,
    borderColor: BORDER,
  },
  statusPaid: {
    fontFamily: "Helvetica-Bold",
    color: BRAND,
  },
  statusPartial: {
    fontFamily: "Helvetica-Bold",
    color: AMBER,
  },
  table: {
    borderTopWidth: 0.75,
    borderLeftWidth: 0.75,
    borderColor: BORDER,
  },
  row: {
    flexDirection: "row",
    minHeight: 15,
    alignItems: "center",
  },
  colSl: {
    width: "9%",
    textAlign: "center",
    paddingVertical: 2.8,
    paddingHorizontal: 4,
    borderRightWidth: 0.75,
    borderBottomWidth: 0.75,
    borderColor: BORDER,
  },
  colDesc: {
    width: "67%",
    paddingVertical: 2.8,
    paddingHorizontal: 6,
    borderRightWidth: 0.75,
    borderBottomWidth: 0.75,
    borderColor: BORDER,
  },
  colAmt: {
    width: "24%",
    textAlign: "right",
    paddingVertical: 2.8,
    paddingHorizontal: 6,
    borderRightWidth: 0.75,
    borderBottomWidth: 0.75,
    borderColor: BORDER,
  },
  headRow: {
    backgroundColor: BRAND_DEEP,
    color: "#FFFFFF",
    fontFamily: "Helvetica-Bold",
    fontSize: 8.5,
  },
  totalRow: {
    backgroundColor: BRAND_TINT,
    color: BRAND_DEEP,
    fontFamily: "Helvetica-Bold",
    fontSize: 9.2,
  },
  summaryRow: {
    backgroundColor: SURFACE_SUBTLE,
    color: INK,
    fontSize: 8.5,
  },
  balanceRow: {
    backgroundColor: AMBER_BG,
    color: AMBER,
    fontFamily: "Helvetica-Bold",
    fontSize: 8.8,
  },
  words: {
    fontFamily: "Helvetica-BoldOblique",
    fontSize: 8.4,
    color: BRAND_DEEP,
    marginTop: 5,
  },
  copyFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginTop: 14,
  },
  refundNote: {
    fontSize: 7.6,
    fontFamily: "Helvetica-Oblique",
    color: INK_MUTED,
  },
  signBox: {
    alignItems: "center",
    minWidth: 120,
  },
  signLine: {
    width: 120,
    borderBottomWidth: 0.75,
    borderBottomColor: "#839494",
    marginBottom: 3,
  },
  signLabel: {
    fontSize: 8,
    fontFamily: "Helvetica-Bold",
    color: BRAND_DEEP,
  },
  cut: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 8,
  },
  cutLine: {
    flex: 1,
    borderTopWidth: 0.85,
    borderStyle: "dashed",
    borderColor: "#94A3A3",
  },
  cutText: {
    fontSize: 7.5,
    color: INK_MUTED,
    letterSpacing: 0.6,
    marginHorizontal: 8,
    textTransform: "uppercase",
  },
  pageBottomNotice: {
    marginTop: 6,
    paddingTop: 5,
    borderTopWidth: 0.6,
    borderTopColor: "#DCE6E6",
    textAlign: "center",
    fontSize: 7.6,
    color: INK_MUTED,
    lineHeight: 1.35,
  },
});

function formatAmount(n: number): string {
  const safe = Number.isFinite(n) ? n : 0;
  return safe.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

// Indian numbering system: Crore, Lakh, Thousand, Hundred
function numberToWords(raw: number): string {
  const n = Math.floor(Math.max(0, raw));
  if (n === 0) return "";
  if (n < 20) return ONES[n];
  if (n < 100) {
    return [TENS[Math.floor(n / 10)], ONES[n % 10]].filter(Boolean).join(" ");
  }
  const units: [number, string][] = [
    [10000000, "Crore"],
    [100000, "Lakh"],
    [1000, "Thousand"],
    [100, "Hundred"],
  ];
  const matched = units.find(([size]) => n >= size);
  if (!matched) return "";
  const [size, label] = matched;
  return [numberToWords(Math.floor(n / size)), label, numberToWords(n % size)]
    .filter(Boolean)
    .join(" ");
}

function rupeesInWords(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  const totalPaise = Math.round(safe * 100);
  const rupees = Math.floor(totalPaise / 100);
  const paise = totalPaise % 100;
  const rupeesText = numberToWords(rupees) || "Zero";
  const paiseText = paise > 0 ? ` and ${numberToWords(paise)} Paise` : "";
  return `Amount in Words: Rupees ${rupeesText}${paiseText} Only`;
}

function InfoTable({
  rows,
}: {
  rows: { label: string; value: string; tone?: "paid" | "partial" }[];
}) {
  return (
    <View style={styles.infoTable}>
      {rows.map((r) => (
        <View key={r.label} style={styles.infoRow}>
          <Text style={styles.infoLabel}>{r.label}</Text>
          <Text
            style={[
              styles.infoValue,
              r.tone === "paid" ? styles.statusPaid : {},
              r.tone === "partial" ? styles.statusPartial : {},
            ]}
          >
            {r.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

function LedgerRow({
  sl,
  name,
  amount,
  style,
}: {
  sl: string;
  name: string;
  amount: string;
  style?: ViewStyleProp;
}) {
  return (
    <View style={style ? [styles.row, style] : styles.row}>
      <Text style={styles.colSl}>{sl}</Text>
      <Text style={styles.colDesc}>{name}</Text>
      <Text style={styles.colAmt}>{amount}</Text>
    </View>
  );
}

function ReceiptCopy({ data, copy }: { data: ReceiptPdfData; copy: string }) {
  const totalDue = Math.max(0, Number(data.totalDue || 0));
  const paidAmount = Math.max(0, Number(data.paidAmount || 0));
  const balance = Math.max(0, Number((totalDue - paidAmount).toFixed(2)));
  const isFullPaid = balance <= 0;

  const received =
    typeof data.latestPayment === "number" && data.latestPayment > 0
      ? data.latestPayment
      : paidAmount;

  const showPaymentBreakdown = !isFullPaid || received !== totalDue;

  const items: FeeItem[] = data.feeItems?.length
    ? data.feeItems
    : [{ name: data.termName, amount: totalDue }];

  // Dynamically cap blank filler rows so both copies always fit strictly on 1 A4 page
  const targetRows = showPaymentBreakdown ? 3 : 5;
  const blanks = Math.max(0, targetRows - items.length);

  const contactLine = [
    data.schoolAddress,
    data.schoolPhone ? `Ph. ${data.schoolPhone}` : null,
  ]
    .filter(Boolean)
    .join("  |  ");

  const bandTitle = [
    "FEE RECEIPT",
    copy,
    data.session ? `Session ${data.session}` : null,
  ]
    .filter(Boolean)
    .join("  •  ");

  const classRollLabel = `Class ${data.classSection} (Roll #${data.rollNo})`;

  return (
    <View style={styles.copyCard} wrap={false}>
      <Text style={styles.schoolName}>{data.schoolName}</Text>
      {contactLine ? <Text style={styles.address}>{contactLine}</Text> : null}
      <Text style={styles.band}>{bandTitle}</Text>

      <View style={styles.infoWrap}>
        <InfoTable
          rows={[
            { label: "Receipt No.", value: data.receiptNo },
            { label: "Student Name", value: data.studentName },
            { label: "Parent / Guardian", value: data.parentName },
            { label: "Fee Term", value: data.termName },
          ]}
        />
        <InfoTable
          rows={[
            { label: "Receipt Date", value: data.paidAt },
            {
              label: data.admissionNo ? "Adm. No." : "Due Date",
              value: data.admissionNo || data.dueDate,
            },
            { label: "Class & Roll", value: classRollLabel },
            data.paymentMode
              ? { label: "Payment Mode", value: data.paymentMode }
              : {
                  label: "Payment Status",
                  value: isFullPaid ? "PAID IN FULL" : "PARTIAL PAYMENT",
                  tone: isFullPaid ? "paid" : "partial",
                },
          ]}
        />
      </View>

      <View style={styles.table}>
        <LedgerRow
          sl="Sl."
          name="Particulars"
          amount="Amount (Rs.)"
          style={styles.headRow}
        />
        {items.map((item, i) => (
          <LedgerRow
            key={`${item.name}-${i}`}
            sl={String(i + 1)}
            name={item.name}
            amount={formatAmount(item.amount)}
          />
        ))}
        {Array.from({ length: blanks }, (_, i) => (
          <LedgerRow key={`blank-${i}`} sl=" " name=" " amount=" " />
        ))}
        <LedgerRow
          sl=" "
          name="TOTAL FEE BILLED"
          amount={formatAmount(totalDue)}
          style={styles.totalRow}
        />
        {showPaymentBreakdown && (
          <>
            <LedgerRow
              sl=" "
              name="Received with this Receipt"
              amount={formatAmount(received)}
              style={styles.summaryRow}
            />
            <LedgerRow
              sl=" "
              name="Total Paid to Date"
              amount={formatAmount(paidAmount)}
              style={styles.summaryRow}
            />
            <LedgerRow
              sl=" "
              name="Balance Remaining Due"
              amount={formatAmount(balance)}
              style={styles.balanceRow}
            />
          </>
        )}
      </View>

      <Text style={styles.words}>{rupeesInWords(received)}</Text>

      <View style={styles.copyFooter}>
        <Text style={styles.refundNote}>
          Fees once paid are non-refundable. Registered WA: +
          {data.parentWhatsApp}
        </Text>
        <View style={styles.signBox}>
          <View style={styles.signLine} />
          <Text style={styles.signLabel}>Accounts Office / Signatory</Text>
        </View>
      </View>
    </View>
  );
}

function ReceiptDocument({ data }: { data: ReceiptPdfData }) {
  return (
    <Document title={`Fee Receipt ${data.receiptNo}`} author={data.schoolName}>
      <Page size="A4" style={styles.page}>
        <View>
          <ReceiptCopy data={data} copy="PARENT COPY" />

          <View style={styles.cut}>
            <View style={styles.cutLine} />
            <Text style={styles.cutText}>Cut Here</Text>
            <View style={styles.cutLine} />
          </View>

          <ReceiptCopy data={data} copy="OFFICE COPY" />
        </View>

        <Text style={styles.pageBottomNotice}>
          This is a digitally generated official receipt issued by{" "}
          {data.schoolName} via Smart School Office. Please retain this PDF for
          your academic records.
        </Text>
      </Page>
    </Document>
  );
}

export async function renderReceiptPdfBuffer(
  data: ReceiptPdfData,
): Promise<Buffer> {
  return await renderToBuffer(<ReceiptDocument data={data} />);
}
