import {
  Body,
  Container,
  Column,
  Head,
  Heading,
  Html,
  Preview,
  Row,
  Section,
  Text,
  Hr,
} from "@react-email/components";
import { formatCartonAmount } from "@/lib/carton-format";

export interface MovementLine {
  productName: string;
  sku: string;
  previousQuantity: number;
  changeQuantity: number;
  newQuantity: number;
  unit: string;
  minStockLevel: number;
  cartonBreakdown?: { lotNumber: string; quantity: number; isFullCarton: boolean }[];
}

export interface MovementReportEmailProps {
  companyName: string;
  reportTitle: string; // e.g. "STOCK-OUT NOTIFICATION"
  transactionRef: string;
  transactionTypeLabel: string; // "Stock Received" | "Stock Issued" | "Stock Adjustment"
  dateLabel: string;
  timeLabel: string;
  performedByName: string;
  supervisorName?: string | null;
  reason?: string | null;
  notes?: string | null;
  status: string;
  approvedByName?: string | null;
  lines: MovementLine[];
}

function statusLabel(qty: number, min: number): { label: string; color: string } {
  if (qty <= 0) return { label: "OUT OF STOCK", color: COLORS.rose };
  if (qty <= min) return { label: "LOW STOCK", color: COLORS.amber };
  return { label: "In Stock", color: COLORS.emerald };
}

export default function MovementReportEmail({
  companyName,
  reportTitle,
  transactionRef,
  transactionTypeLabel,
  dateLabel,
  timeLabel,
  performedByName,
  supervisorName,
  reason,
  notes,
  status,
  approvedByName,
  lines,
}: MovementReportEmailProps) {
  const warnings = lines.filter((l) => l.newQuantity <= l.minStockLevel);

  return (
    <Html>
      <Head />
      <Preview>
        {reportTitle} {transactionRef} — {transactionTypeLabel}
      </Preview>
      <Body style={main}>
        <Container style={container}>
          <Section style={headerBand}>
            <Text style={headerBrand}>{companyName}</Text>
            <Heading style={h1}>{reportTitle}</Heading>
          </Section>

          <Section style={bodyPadding}>
            <Section>
              <Row>
                <Column><Text style={label}>Transaction</Text><Text style={value}>{transactionRef}</Text></Column>
                <Column><Text style={label}>Type</Text><Text style={value}>{transactionTypeLabel}</Text></Column>
              </Row>
              <Row>
                <Column><Text style={label}>Date</Text><Text style={value}>{dateLabel}</Text></Column>
                <Column><Text style={label}>Time</Text><Text style={value}>{timeLabel}</Text></Column>
              </Row>
              <Row>
                <Column><Text style={label}>Performed By</Text><Text style={value}>{performedByName}</Text></Column>
                <Column><Text style={label}>Supervisor</Text><Text style={value}>{supervisorName || "—"}</Text></Column>
              </Row>
              {reason ? (
                <Row>
                  <Column><Text style={label}>Reason</Text><Text style={value}>{reason}</Text></Column>
                </Row>
              ) : null}
              <Row>
                <Column>
                  <Text style={label}>Status</Text>
                  <Text style={value}>{status}</Text>
                </Column>
                {approvedByName ? (
                  <Column><Text style={label}>Approved By</Text><Text style={value}>{approvedByName}</Text></Column>
                ) : null}
              </Row>
            </Section>

            <Hr style={hr} />

            <Heading as="h2" style={h2}>Stock Detail</Heading>

            <table style={table} cellPadding={0} cellSpacing={0}>
              <thead>
                <tr>
                  <th style={th}>Product</th>
                  <th style={thRight}>Previous Stock</th>
                  <th style={thRight}>Quantity Changed</th>
                  <th style={thRight}>Remaining Stock</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l, i) => {
                  const st = statusLabel(l.newQuantity, l.minStockLevel);
                  return (
                    <tr key={i}>
                      <td style={td}>
                        {l.productName}
                        <br />
                        <span style={skuStyle}>SKU: {l.sku}</span>
                        {l.cartonBreakdown && l.cartonBreakdown.length > 0 ? (
                          <div style={cartonList}>
                            {l.cartonBreakdown.map((c, ci) => (
                              <div key={ci} style={cartonRow}>
                                {c.lotNumber} → {formatCartonAmount(c.quantity, c.isFullCarton, l.unit)}
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </td>
                      <td style={tdRight}>{l.previousQuantity} {l.unit}</td>
                      <td style={tdRight}>{l.changeQuantity} {l.unit}</td>
                      <td style={tdRight}>
                        <strong style={{ color: st.color }}>
                          {l.newQuantity} {l.unit}
                        </strong>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {warnings.length > 0 ? (
              <Section style={warningBox}>
                <Text style={warningTitle}>⚠ LOW STOCK WARNING</Text>
                {warnings.map((w, i) => (
                  <Text style={warningText} key={i}>
                    {w.newQuantity <= 0 ? (
                      <>
                        <strong>{w.productName}</strong> is now <strong>OUT OF STOCK</strong>.
                      </>
                    ) : (
                      <>
                        <strong>{w.productName}</strong> now has only <strong>{w.newQuantity} {w.unit}</strong> remaining
                        (minimum stock level: {w.minStockLevel} {w.unit}).
                      </>
                    )}
                  </Text>
                ))}
              </Section>
            ) : null}

            {notes ? (
              <Section>
                <Text style={label}>Notes</Text>
                <Text style={value}>{notes}</Text>
              </Section>
            ) : null}

            <Hr style={hr} />
            <Text style={footer}>
              This is an automated notification from {companyName}&apos;s Stock Management System.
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
  emerald: "#059669",
  amber: "#b45309",
  rose: "#e11d48",
  slate900: "#0f172a",
  slate500: "#64748b",
  slate400: "#94a3b8",
  slate200: "#e2e8f0",
  slate100: "#f1f5f9",
  slate50: "#f8fafc",
};

const main = { backgroundColor: COLORS.slate100, fontFamily: "Helvetica, Arial, sans-serif", padding: "24px 0" };
const container = { backgroundColor: "#ffffff", margin: "0 auto", maxWidth: "600px", borderRadius: "12px", overflow: "hidden" as const };
const headerBand = { background: `linear-gradient(135deg, ${COLORS.indigo}, ${COLORS.indigoDark})`, padding: "24px 32px" };
const headerBrand = { fontSize: "12px", fontWeight: 600, color: "#c7d2fe", margin: "0 0 6px", textTransform: "uppercase" as const, letterSpacing: "0.05em" };
const h1 = { fontSize: "20px", fontWeight: 700, color: "#ffffff", margin: 0 };
const bodyPadding = { padding: "28px 32px 32px" };
const h2 = { fontSize: "15px", fontWeight: 700, color: COLORS.slate900, margin: "16px 0 8px" };
const hr = { borderColor: COLORS.slate200, margin: "16px 0" };
const label = { fontSize: "11px", color: COLORS.slate400, textTransform: "uppercase" as const, margin: "0 0 2px", letterSpacing: "0.03em" };
const value = { fontSize: "14px", color: COLORS.slate900, margin: "0 0 12px", fontWeight: 600 };
const table = { width: "100%", borderCollapse: "collapse" as const, marginTop: "8px" };
const th = { textAlign: "left" as const, fontSize: "11px", textTransform: "uppercase" as const, color: COLORS.slate400, borderBottom: `2px solid ${COLORS.slate200}`, padding: "8px 6px" };
const thRight = { ...th, textAlign: "right" as const };
const td = { fontSize: "13px", color: COLORS.slate900, borderBottom: `1px solid ${COLORS.slate100}`, padding: "10px 6px", verticalAlign: "top" as const };
const tdRight = { ...td, textAlign: "right" as const };
const skuStyle = { fontSize: "11px", color: COLORS.slate400 };
const cartonList = { marginTop: "6px" };
const cartonRow = { fontSize: "11px", color: COLORS.slate500, lineHeight: "1.6" };
const warningBox = { backgroundColor: "#fffbeb", border: "1px solid #fde68a", borderRadius: "8px", padding: "12px 16px", marginTop: "16px" };
const warningTitle = { fontSize: "13px", fontWeight: 700, color: COLORS.amber, margin: "0 0 6px" };
const warningText = { fontSize: "13px", color: COLORS.amber, margin: "0 0 4px" };
const footer = { fontSize: "11px", color: COLORS.slate400, margin: 0 };
