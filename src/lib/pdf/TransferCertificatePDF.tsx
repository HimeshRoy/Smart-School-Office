import React from "react";
import {
  Document,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";

export interface TransferCertificatePdfData {
  schoolName: string;
  schoolAddress: string;
  academicSession: string;
  tcNumber: string;
  issuedDate: string;
  status: "Issued" | "Revoked";
  studentName: string;
  rollNo: string;
  classSection: string;
  parentName: string;
  admissionNo: string | null;
  dateOfBirth: string | null;
  dateOfLeaving: string;
  promotionStatus: string;
  feeDuesCleared: boolean;
  pendingFeeAtIssue: number;
  conduct: string;
  reasonForLeaving: string;
  remarks: string | null;
  principalName: string;
}

const styles = StyleSheet.create({
  page: {
    padding: 36,
    fontFamily: "Helvetica",
    fontSize: 10,
    color: "#101A1A",
    backgroundColor: "#FFFFFF",
  },
  outerBorder: {
    flex: 1,
    borderWidth: 2,
    borderColor: "#016563",
    borderRadius: 6,
    padding: 22,
    position: "relative",
  },
  revokedBanner: {
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FCA5A5",
    borderRadius: 4,
    paddingVertical: 5,
    paddingHorizontal: 10,
    marginBottom: 12,
    alignItems: "center",
  },
  revokedText: {
    fontSize: 9,
    fontFamily: "Helvetica-Bold",
    color: "#B91C1C",
    letterSpacing: 1.5,
  },
  header: {
    alignItems: "center",
    borderBottomWidth: 1.5,
    borderBottomColor: "#016563",
    paddingBottom: 12,
    marginBottom: 14,
  },
  schoolName: {
    fontSize: 18,
    fontFamily: "Helvetica-Bold",
    color: "#014746",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  schoolAddress: {
    fontSize: 9,
    color: "#556666",
    marginTop: 3,
  },
  titlePill: {
    marginTop: 10,
    backgroundColor: "#E7F3F2",
    borderWidth: 1,
    borderColor: "#B8DCDA",
    borderRadius: 4,
    paddingVertical: 5,
    paddingHorizontal: 18,
  },
  titleText: {
    fontSize: 11,
    fontFamily: "Helvetica-Bold",
    color: "#016563",
    letterSpacing: 1.2,
  },
  metaBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: "#F5F9F9",
    borderWidth: 1,
    borderColor: "#DCE6E6",
    borderRadius: 4,
    paddingVertical: 7,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  metaItem: {
    fontSize: 9,
    color: "#3E4E4E",
  },
  metaBold: {
    fontFamily: "Helvetica-Bold",
    color: "#101A1A",
  },
  table: {
    borderWidth: 1,
    borderColor: "#DCE6E6",
    borderRadius: 4,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#E8EFEF",
    paddingVertical: 7.5,
    paddingHorizontal: 10,
  },
  rowAlt: {
    backgroundColor: "#FAFDFD",
  },
  rowLast: {
    borderBottomWidth: 0,
  },
  colIndex: {
    width: "7%",
    fontSize: 9,
    color: "#647474",
  },
  colLabel: {
    width: "45%",
    fontSize: 9.5,
    color: "#3E4E4E",
  },
  colValue: {
    width: "48%",
    fontSize: 9.5,
    fontFamily: "Helvetica-Bold",
    color: "#101A1A",
  },
  duesClear: {
    color: "#016563",
  },
  duesPending: {
    color: "#B45309",
  },
  declarationBox: {
    marginTop: 16,
    padding: 10,
    borderRadius: 4,
    backgroundColor: "#F5F9F9",
    borderWidth: 1,
    borderColor: "#DCE6E6",
  },
  declarationText: {
    fontSize: 8.5,
    color: "#3E4E4E",
    lineHeight: 1.45,
  },
  signatures: {
    position: "absolute",
    bottom: 24,
    left: 22,
    right: 22,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: 22,
  },
  sigBlock: {
    width: "30%",
    alignItems: "center",
  },
  sigLine: {
    width: "100%",
    borderBottomWidth: 1,
    borderBottomColor: "#839494",
    marginBottom: 5,
  },
  sigTitle: {
    fontSize: 8.5,
    fontFamily: "Helvetica-Bold",
    color: "#101A1A",
  },
  sigSub: {
    fontSize: 7.5,
    color: "#647474",
    marginTop: 2,
  },
});

function formatInr(amount: number) {
  return `Rs. ${Math.round(amount).toLocaleString("en-IN")}`;
}

function TransferCertificateDocument({
  data,
}: {
  data: TransferCertificatePdfData;
}) {
  const particulars: {
    label: string;
    value: string;
    tone?: "clear" | "pending";
  }[] = [
    { label: "Name of the Pupil", value: data.studentName },
    { label: "Father's / Mother's / Guardian's Name", value: data.parentName },
    {
      label: "Class & Section Last Studied",
      value: `Class ${data.classSection} (Roll No. #${data.rollNo})`,
    },
    {
      label: "Admission / Scholar Number",
      value: data.admissionNo || "As per School Admission Register",
    },
    {
      label: "Date of Birth (as per records)",
      value: data.dateOfBirth || "As per Admission Register",
    },
    { label: "Date of Leaving the School", value: data.dateOfLeaving },
    { label: "Whether Qualified for Promotion", value: data.promotionStatus },
    {
      label: "School Fee Dues Clearance",
      value: data.feeDuesCleared
        ? "All School Dues Cleared (No Dues)"
        : `Pending Balance at Issue: ${formatInr(data.pendingFeeAtIssue)}`,
      tone: data.feeDuesCleared ? "clear" : "pending",
    },
    { label: "General Conduct & Character", value: data.conduct },
    { label: "Reason for Leaving the School", value: data.reasonForLeaving },
    { label: "Any Other Remarks", value: data.remarks || "Nil" },
  ];

  return (
    <Document
      title={`Transfer Certificate - ${data.tcNumber} - ${data.studentName}`}
      author={data.schoolName}
    >
      <Page size="A4" style={styles.page}>
        <View style={styles.outerBorder}>
          {data.status === "Revoked" && (
            <View style={styles.revokedBanner}>
              <Text style={styles.revokedText}>
                REVOKED / CANCELLED — NOT VALID FOR ADMISSION
              </Text>
            </View>
          )}

          {/* School Letterhead */}
          <View style={styles.header}>
            <Text style={styles.schoolName}>{data.schoolName}</Text>
            <Text style={styles.schoolAddress}>{data.schoolAddress}</Text>
            <View style={styles.titlePill}>
              <Text style={styles.titleText}>TRANSFER CERTIFICATE</Text>
            </View>
          </View>

          {/* Reference Strip */}
          <View style={styles.metaBar}>
            <Text style={styles.metaItem}>
              TC No.: <Text style={styles.metaBold}>{data.tcNumber}</Text>
            </Text>
            <Text style={styles.metaItem}>
              Session:{" "}
              <Text style={styles.metaBold}>AY {data.academicSession}</Text>
            </Text>
            <Text style={styles.metaItem}>
              Date of Issue:{" "}
              <Text style={styles.metaBold}>{data.issuedDate}</Text>
            </Text>
          </View>

          {/* Official Particulars Table */}
          <View style={styles.table}>
            {particulars.map((item, idx) => (
              <View
                key={item.label}
                style={[
                  styles.row,
                  idx % 2 === 1 ? styles.rowAlt : {},
                  idx === particulars.length - 1 ? styles.rowLast : {},
                ]}
              >
                <Text style={styles.colIndex}>{idx + 1}.</Text>
                <Text style={styles.colLabel}>{item.label}</Text>
                <Text
                  style={[
                    styles.colValue,
                    item.tone === "clear" ? styles.duesClear : {},
                    item.tone === "pending" ? styles.duesPending : {},
                  ]}
                >
                  {item.value}
                </Text>
              </View>
            ))}
          </View>

          {/* Official Declaration */}
          <View style={styles.declarationBox}>
            <Text style={styles.declarationText}>
              Certified that the above particulars are in accordance with the
              official Admission Register maintained by {data.schoolName}. We
              wish the pupil continued success in their future academic
              endeavors.
            </Text>
          </View>

          {/* Signature Blocks */}
          <View style={styles.signatures}>
            <View style={styles.sigBlock}>
              <View style={styles.sigLine} />
              <Text style={styles.sigTitle}>Class Teacher</Text>
              <Text style={styles.sigSub}>Prepared By</Text>
            </View>
            <View style={styles.sigBlock}>
              <View style={styles.sigLine} />
              <Text style={styles.sigTitle}>Office Superintendent</Text>
              <Text style={styles.sigSub}>Checked &amp; Verified</Text>
            </View>
            <View style={styles.sigBlock}>
              <View style={styles.sigLine} />
              <Text style={styles.sigTitle}>Principal (Seal)</Text>
              <Text style={styles.sigSub}>{data.principalName}</Text>
            </View>
          </View>
        </View>
      </Page>
    </Document>
  );
}

export async function renderTransferCertificatePdfBuffer(
  data: TransferCertificatePdfData,
): Promise<Buffer> {
  return await renderToBuffer(<TransferCertificateDocument data={data} />);
}
