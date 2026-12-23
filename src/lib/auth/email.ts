type EmailPayload = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

export async function sendEmail(payload: EmailPayload): Promise<{
  sent: boolean;
  provider: "resend" | "dev-log";
  id?: string;
}> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL || "MeetAt <onboarding@resend.dev>";

  if (!apiKey) {
    // Graceful local-dev fallback so OTP / reset flows can be tested immediately.
    console.info(
      `[MeetAt email:dev-log] To: ${payload.to} | Subject: ${payload.subject}\n${payload.text}`
    );
    return { sent: true, provider: "dev-log" };
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [payload.to],
      subject: payload.subject,
      html: payload.html,
      text: payload.text,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    console.error("[MeetAt email:resend] Error:", res.status, body);
    throw new Error("Failed to send email via Resend.");
  }

  const data = (await res.json()) as { id?: string };
  return { sent: true, provider: "resend", id: data.id };
}

function wrapEmailHtml(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html>
  <body style="margin:0;padding:32px;background:#0b0e14;color:#edf1f7;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif;">
    <table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#111620;border:1px solid rgba(237,241,247,0.1);border-radius:14px;overflow:hidden;">
      <tr>
        <td style="padding:24px 28px;border-bottom:1px solid rgba(237,241,247,0.08);">
          <strong style="font-size:16px;letter-spacing:-0.02em;color:#edf1f7;">MeetAt</strong>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          <h1 style="margin:0 0 12px;font-size:20px;font-weight:600;color:#edf1f7;">${title}</h1>
          ${bodyHtml}
        </td>
      </tr>
      <tr>
        <td style="padding:18px 28px;border-top:1px solid rgba(237,241,247,0.08);font-size:12px;color:#768196;">
          If you did not request this email, you can safely ignore it.
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export async function sendOtpEmail(to: string, code: string, purpose: "verify" | "login") {
  const heading =
    purpose === "verify" ? "Verify your email address" : "Your MeetAt sign-in code";
  const text = `${heading}\n\nYour 6-digit code is: ${code}\n\nThis code expires in 10 minutes.`;
  const html = wrapEmailHtml(
    heading,
    `<p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#9aa4b6;">Enter this 6-digit verification code in MeetAt. It expires in 10 minutes.</p>
     <div style="display:inline-block;padding:12px 20px;border-radius:10px;background:#07090d;border:1px solid rgba(45,212,191,0.35);font-family:ui-monospace,monospace;font-size:26px;letter-spacing:0.22em;color:#2dd4bf;font-weight:600;">${code}</div>`
  );
  return sendEmail({ to, subject: `${code} is your MeetAt code`, html, text });
}

export async function sendPasswordResetEmail(to: string, resetUrl: string, code: string) {
  const text = `Reset your MeetAt password\n\nCode: ${code}\nOr open: ${resetUrl}\n\nThis link expires in 30 minutes.`;
  const html = wrapEmailHtml(
    "Reset your password",
    `<p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#9aa4b6;">Use the reset code below or click the button to choose a new password. Both expire in 30 minutes.</p>
     <div style="margin:0 0 20px;display:inline-block;padding:10px 18px;border-radius:9px;background:#07090d;border:1px solid rgba(237,241,247,0.12);font-family:ui-monospace,monospace;font-size:22px;letter-spacing:0.18em;color:#edf1f7;">${code}</div>
     <div><a href="${resetUrl}" style="display:inline-block;padding:11px 20px;border-radius:9px;background:#edf1f7;color:#07090d;text-decoration:none;font-size:14px;font-weight:600;">Reset password</a></div>`
  );
  return sendEmail({ to, subject: "Reset your MeetAt password", html, text });
}
