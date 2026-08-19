import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Section,
  Text,
  Hr,
  Button,
} from "@react-email/components";

export interface ApprovalRequestEmailProps {
  companyName: string;
  transactionRef: string;
  requestedByName: string;
  supervisorName?: string | null;
  reason: string;
  itemSummary: string; // "Printer Paper (25 pcs), Pens (30 pcs)"
  dateLabel: string;
  timeLabel: string;
  approvalUrl?: string;
}

export default function ApprovalRequestEmail({
  companyName,
  transactionRef,
  requestedByName,
  supervisorName,
  reason,
  itemSummary,
  dateLabel,
  timeLabel,
  approvalUrl,
}: ApprovalRequestEmailProps) {
  return (
    <Html>
      <Head />
      <Preview>Approval needed: {transactionRef}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Section style={headerBand}>
            <Text style={headerBrand}>{companyName}</Text>
            <Heading style={h1}>Approval Required</Heading>
          </Section>

          <Section style={bodyPadding}>
            <Text style={intro}>
              <strong>{requestedByName}</strong> has requested to issue stock and is waiting for your approval.
            </Text>

            <Section style={card}>
              <Text style={label}>Transaction</Text>
              <Text style={value}>{transactionRef}</Text>
              <Text style={label}>Items</Text>
              <Text style={value}>{itemSummary}</Text>
              <Text style={label}>Reason</Text>
              <Text style={value}>{reason}</Text>
              <Text style={label}>Supervisor</Text>
              <Text style={value}>{supervisorName || "—"}</Text>
              <Text style={label}>Submitted</Text>
              <Text style={{ ...value, marginBottom: 0 }}>{dateLabel} at {timeLabel}</Text>
            </Section>

            {approvalUrl ? (
              <Section style={{ textAlign: "center" as const, margin: "24px 0 8px" }}>
                <Button href={approvalUrl} style={ctaButton}>
                  Review Request
                </Button>
              </Section>
            ) : null}

            <Hr style={hr} />
            <Text style={footer}>
              Sign in to the Stock Management System to approve or reject this request.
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
  slate400: "#94a3b8",
  slate200: "#e2e8f0",
  slate100: "#f1f5f9",
};

const main = { backgroundColor: COLORS.slate100, fontFamily: "Helvetica, Arial, sans-serif", padding: "24px 0" };
const container = { backgroundColor: "#ffffff", margin: "0 auto", maxWidth: "600px", borderRadius: "12px", overflow: "hidden" as const };
const headerBand = { background: `linear-gradient(135deg, ${COLORS.indigo}, ${COLORS.indigoDark})`, padding: "24px 32px" };
const headerBrand = { fontSize: "12px", fontWeight: 600, color: "#c7d2fe", margin: "0 0 6px", textTransform: "uppercase" as const, letterSpacing: "0.05em" };
const h1 = { fontSize: "20px", fontWeight: 700, color: "#ffffff", margin: 0 };
const bodyPadding = { padding: "28px 32px 32px" };
const intro = { fontSize: "14px", color: COLORS.slate900, margin: "0 0 16px", lineHeight: "1.5" };
const card = { backgroundColor: COLORS.slate100, borderRadius: "8px", padding: "16px 18px" };
const label = { fontSize: "11px", color: COLORS.slate400, textTransform: "uppercase" as const, margin: "0 0 2px", letterSpacing: "0.03em" };
const value = { fontSize: "14px", color: COLORS.slate900, margin: "0 0 12px", fontWeight: 600 };
const ctaButton = { backgroundColor: COLORS.indigo, borderRadius: "8px", color: "#ffffff", fontSize: "14px", fontWeight: 600, padding: "12px 28px", textDecoration: "none" };
const hr = { borderColor: COLORS.slate200, margin: "20px 0 12px" };
const footer = { fontSize: "12px", color: COLORS.slate400, margin: 0 };
