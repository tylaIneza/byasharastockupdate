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
} from "@react-email/components";

export interface ApprovalDecisionEmailProps {
  companyName: string;
  transactionRef: string;
  decision: "APPROVED" | "REJECTED";
  decidedByName: string;
  requestedByName: string;
  rejectionReason?: string | null;
  itemSummary: string;
  dateLabel: string;
  timeLabel: string;
}

export default function ApprovalDecisionEmail({
  companyName,
  transactionRef,
  decision,
  decidedByName,
  requestedByName,
  rejectionReason,
  itemSummary,
  dateLabel,
  timeLabel,
}: ApprovalDecisionEmailProps) {
  const approved = decision === "APPROVED";
  const accent = approved ? COLORS.emerald : COLORS.rose;
  const accentDark = approved ? COLORS.emeraldDark : COLORS.roseDark;

  return (
    <Html>
      <Head />
      <Preview>
        {transactionRef} {approved ? "approved" : "rejected"}
      </Preview>
      <Body style={main}>
        <Container style={container}>
          <Section style={{ ...headerBand, background: `linear-gradient(135deg, ${accent}, ${accentDark})` }}>
            <Text style={headerBrand}>{companyName}</Text>
            <Heading style={h1}>Stock-Out {approved ? "Approved" : "Rejected"}</Heading>
          </Section>

          <Section style={bodyPadding}>
            <Section style={{ ...card, borderLeft: `4px solid ${accent}` }}>
              <Text style={label}>Transaction</Text>
              <Text style={value}>{transactionRef}</Text>
              <Text style={label}>Requested By</Text>
              <Text style={value}>{requestedByName}</Text>
              <Text style={label}>{approved ? "Approved" : "Rejected"} By</Text>
              <Text style={value}>{decidedByName}</Text>
              <Text style={label}>Items</Text>
              <Text style={value}>{itemSummary}</Text>
              {!approved && rejectionReason ? (
                <>
                  <Text style={label}>Rejection Reason</Text>
                  <Text style={value}>{rejectionReason}</Text>
                </>
              ) : null}
              <Text style={label}>Date</Text>
              <Text style={{ ...value, marginBottom: 0 }}>{dateLabel} at {timeLabel}</Text>
            </Section>

            <Hr style={hr} />
            {approved ? (
              <Text style={footer}>Stock has been deducted. See the full stock report email for before/after quantities.</Text>
            ) : (
              <Text style={footer}>No stock was deducted for this request.</Text>
            )}
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

const COLORS = {
  emerald: "#059669",
  emeraldDark: "#047857",
  rose: "#e11d48",
  roseDark: "#be123c",
  slate900: "#0f172a",
  slate400: "#94a3b8",
  slate200: "#e2e8f0",
  slate100: "#f1f5f9",
};

const main = { backgroundColor: COLORS.slate100, fontFamily: "Helvetica, Arial, sans-serif", padding: "24px 0" };
const container = { backgroundColor: "#ffffff", margin: "0 auto", maxWidth: "600px", borderRadius: "12px", overflow: "hidden" as const };
const headerBand = { padding: "24px 32px" };
const headerBrand = { fontSize: "12px", fontWeight: 600, color: "rgba(255,255,255,0.85)", margin: "0 0 6px", textTransform: "uppercase" as const, letterSpacing: "0.05em" };
const h1 = { fontSize: "20px", fontWeight: 700, color: "#ffffff", margin: 0 };
const bodyPadding = { padding: "28px 32px 32px" };
const card = { backgroundColor: COLORS.slate100, borderRadius: "8px", padding: "16px 18px" };
const label = { fontSize: "11px", color: COLORS.slate400, textTransform: "uppercase" as const, margin: "0 0 2px", letterSpacing: "0.03em" };
const value = { fontSize: "14px", color: COLORS.slate900, margin: "0 0 12px", fontWeight: 600 };
const hr = { borderColor: COLORS.slate200, margin: "20px 0 12px" };
const footer = { fontSize: "12px", color: COLORS.slate400, margin: 0 };
