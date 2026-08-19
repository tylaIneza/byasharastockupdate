import { Body, Container, Head, Heading, Html, Preview, Section, Text } from "@react-email/components";

export interface ReportDeliveryEmailProps {
  companyName: string;
  reportTitle: string;
  requestedByName: string;
  dateLabel: string;
  timeLabel: string;
}

export default function ReportDeliveryEmail({
  companyName,
  reportTitle,
  requestedByName,
  dateLabel,
  timeLabel,
}: ReportDeliveryEmailProps) {
  return (
    <Html>
      <Head />
      <Preview>{reportTitle} — attached as PDF</Preview>
      <Body style={main}>
        <Container style={container}>
          <Section style={headerBand}>
            <Text style={headerBrand}>{companyName}</Text>
            <Heading style={h1}>{reportTitle}</Heading>
          </Section>

          <Section style={bodyPadding}>
            <Text style={intro}>
              The report you requested is attached to this email as a PDF.
            </Text>
            <Text style={meta}>
              Requested by <strong>{requestedByName}</strong> on {dateLabel} at {timeLabel}.
            </Text>
            <Text style={footer}>
              This is an automated message from {companyName}&apos;s Stock Management System.
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

const COLORS = {
  indigo: "#4f46e5",
  indigoDark: "#4338ca",
  slate900: "#0f172a",
  slate500: "#64748b",
  slate400: "#94a3b8",
  slate100: "#f1f5f9",
};

const main = { backgroundColor: COLORS.slate100, fontFamily: "Helvetica, Arial, sans-serif", padding: "24px 0" };
const container = { backgroundColor: "#ffffff", margin: "0 auto", maxWidth: "600px", borderRadius: "12px", overflow: "hidden" as const };
const headerBand = { background: `linear-gradient(135deg, ${COLORS.indigo}, ${COLORS.indigoDark})`, padding: "24px 32px" };
const headerBrand = { fontSize: "12px", fontWeight: 600, color: "#c7d2fe", margin: "0 0 6px", textTransform: "uppercase" as const, letterSpacing: "0.05em" };
const h1 = { fontSize: "20px", fontWeight: 700, color: "#ffffff", margin: 0 };
const bodyPadding = { padding: "28px 32px 32px" };
const intro = { fontSize: "14px", color: COLORS.slate900, margin: "0 0 12px", lineHeight: "1.5" };
const meta = { fontSize: "13px", color: COLORS.slate500, margin: "0 0 20px" };
const footer = { fontSize: "11px", color: COLORS.slate400, margin: 0 };
