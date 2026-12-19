"use client";
// The contact form: the site's own way to reach the owner. It posts to the
// site's Worker, which stores the message in D1 and says so; every word the
// form writes comes from lib/ui-strings.ts.
import { useState, type FormEvent } from "react";
import { uiStringsFor } from "../../lib/ui-strings";

type FormState = "idle" | "sending" | "sent" | "invalid" | "error";

export function ContactForm() {
  const ui = uiStringsFor();
  const [state, setState] = useState<FormState>("idle");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "").trim();
    const message = String(data.get("message") ?? "").trim();
    if (!email || !message) {
      setState("invalid");
      return;
    }
    setState("sending");
    try {
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: String(data.get("name") ?? "").trim(),
          email,
          message,
          path: window.location.pathname,
        }),
      });
      if (!response.ok) throw new Error(`contact ${response.status}`);
      form.reset();
      setState("sent");
    } catch {
      setState("error");
    }
  }

  const status =
    state === "sent"
      ? ui.contactSent
      : state === "invalid"
        ? ui.contactMissing
        : state === "error"
          ? ui.contactError
          : "";

  return (
    <form className="ss-form" data-shipsite-contact onSubmit={onSubmit} noValidate>
      <div className="ss-form-field">
        <label htmlFor="contact-email">{ui.contactEmailLabel}</label>
        <input
          id="contact-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          aria-describedby="contact-email-hint"
        />
        <p className="ss-form-hint" id="contact-email-hint">
          {ui.contactEmailHint}
        </p>
      </div>
      <div className="ss-form-field">
        <label htmlFor="contact-message">{ui.contactMessageLabel}</label>
        <textarea
          id="contact-message"
          name="message"
          rows={6}
          required
          aria-describedby="contact-message-hint"
        />
        <p className="ss-form-hint" id="contact-message-hint">
          {ui.contactMessageHint}
        </p>
      </div>
      <button className="ss-primary" type="submit" aria-busy={state === "sending"} disabled={state === "sending"}>
        {state === "sending" ? ui.contactSending : ui.contactSend}
      </button>
      <p className="ss-form-status" data-shipsite-status role="status" aria-live="polite">
        {status}
      </p>
    </form>
  );
}
