import { Body, Container, Head, Heading, Html, Preview, Section, Text } from "@react-email/components";

export interface OtpEmailProps {
  companyName: string;
  code: string;
  expiresInMinutes: number;
}

export default function OtpEmail({ companyName, code, expiresInMinutes }: OtpEmailProps) {
  return (
    <Html>
      <Head />
      <Preview>Your {companyName} verification code is {code}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Section style={headerBand}>
            <Text style={headerBrand}>{companyName}</Text>
            <Heading style={h1}>Verification Code</Heading>
          </Section>

          <Section style={bodyPadding}>
            <Text style={intro}>Use this code to finish signing in:</Text>

            <Section style={codeBox}>
              <Text style={codeText}>{code}</Text>
            </Section>

            <Text style={meta}>This code expires in {expiresInMinutes} minutes.</Text>
            <Text style={footer}>
              If you didn&apos;t try to sign in, you can safely ignore this email — don&apos;t share this code with
              anyone.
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
const intro = { fontSize: "14px", color: COLORS.slate900, margin: "0 0 16px" };
const codeBox = { backgroundColor: COLORS.slate100, borderRadius: "10px", padding: "20px", textAlign: "center" as const, marginBottom: "16px" };
const codeText = { fontSize: "32px", fontWeight: 700, letterSpacing: "0.3em", color: COLORS.indigo, margin: 0 };
const meta = { fontSize: "13px", color: COLORS.slate500, margin: "0 0 20px" };
const footer = { fontSize: "12px", color: COLORS.slate400, margin: 0 };
