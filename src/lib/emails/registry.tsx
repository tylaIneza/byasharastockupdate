import MovementReportEmail, { type MovementReportEmailProps } from "./MovementReportEmail";
import ApprovalRequestEmail, { type ApprovalRequestEmailProps } from "./ApprovalRequestEmail";
import ApprovalDecisionEmail, { type ApprovalDecisionEmailProps } from "./ApprovalDecisionEmail";

export type EmailTemplateKey = "MOVEMENT_REPORT" | "APPROVAL_REQUEST" | "APPROVAL_DECISION";

export type TemplatePayloadMap = {
  MOVEMENT_REPORT: MovementReportEmailProps;
  APPROVAL_REQUEST: ApprovalRequestEmailProps;
  APPROVAL_DECISION: ApprovalDecisionEmailProps;
};

export function renderEmailTemplate<K extends EmailTemplateKey>(
  key: K,
  payload: TemplatePayloadMap[K]
) {
  switch (key) {
    case "MOVEMENT_REPORT":
      return <MovementReportEmail {...(payload as MovementReportEmailProps)} />;
    case "APPROVAL_REQUEST":
      return <ApprovalRequestEmail {...(payload as ApprovalRequestEmailProps)} />;
    case "APPROVAL_DECISION":
      return <ApprovalDecisionEmail {...(payload as ApprovalDecisionEmailProps)} />;
    default: {
      const _exhaustive: never = key;
      throw new Error(`Unknown email template key: ${_exhaustive}`);
    }
  }
}
