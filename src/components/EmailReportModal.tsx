"use client";

import { useState, useEffect } from "react";
import { Modal, Field, Input, Button } from "@/components/ui";

export function EmailReportModal({
  open,
  onClose,
  onSend,
  reportLabel,
  defaultEmail,
}: {
  open: boolean;
  onClose: () => void;
  onSend: (email: string) => Promise<void>;
  reportLabel: string;
  defaultEmail?: string;
}) {
  const [email, setEmail] = useState(defaultEmail || "");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setEmail(defaultEmail || "");
      setError(null);
    }
  }, [open, defaultEmail]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSending(true);
    try {
      await onSend(email);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send email");
    } finally {
      setSending(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={`Email "${reportLabel}"`}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Send to" hint="The PDF will be attached to the email">
          <Input
            type="email"
            required
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@company.com"
          />
        </Field>
        {error ? <p className="text-sm text-rose-600">{error}</p> : null}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={sending}>
            {sending ? "Sending..." : "Send Email"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
