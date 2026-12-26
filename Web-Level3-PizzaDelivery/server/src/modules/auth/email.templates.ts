/**
 * Responsive, table-based transactional email templates aligned with SLICECRAFT brand palette:
 * - Cream background: #FAF8F4
 * - Tomato Red accent: #D9362B
 * - Orange highlight: #EA6A2B
 * - Green accent: #23865B
 *
 * Returns both HTML and plain-text variants for email-client compatibility.
 */

export interface RenderedEmailTemplate {
  subject: string;
  html: string;
  text: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderBrandLayout(params: {
  preheader: string;
  heading: string;
  bodyHtml: string;
  ctaLabel: string;
  ctaUrl: string;
  footerNote: string;
}): string {
  const safeUrl = escapeHtml(params.ctaUrl);
  const safePreheader = escapeHtml(params.preheader);
  const safeHeading = escapeHtml(params.heading);
  const safeCtaLabel = escapeHtml(params.ctaLabel);
  const safeFooter = escapeHtml(params.footerNote);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeHeading}</title>
</head>
<body style="margin:0;padding:0;background-color:#FAF8F4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1F1D1B;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${safePreheader}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#FAF8F4;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#FFFFFF;border:1px solid #E6E0D6;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="background-color:#D9362B;padding:20px 28px;border-bottom:4px solid #EA6A2B;">
              <span style="font-size:20px;font-weight:700;letter-spacing:0.06em;color:#FFFFFF;">SLICECRAFT</span>
              <span style="display:block;font-size:12px;color:#FAF8F4;opacity:0.9;margin-top:2px;">Artisanal Pizza Delivery</span>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <h1 style="margin:0 0 12px 0;font-size:22px;line-height:1.3;color:#1F1D1B;">${safeHeading}</h1>
              ${params.bodyHtml}
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0;">
                <tr>
                  <td align="center" style="border-radius:8px;background-color:#D9362B;">
                    <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 24px;font-size:15px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:8px;">${safeCtaLabel}</a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 8px 0;font-size:13px;line-height:1.5;color:#5C554E;">
                Or copy and paste this link into your browser:
              </p>
              <p style="margin:0 0 16px 0;font-size:12px;line-height:1.5;color:#D9362B;word-break:break-all;">
                <a href="${safeUrl}" style="color:#D9362B;text-decoration:underline;">${safeUrl}</a>
              </p>
              <p style="margin:0;padding-top:16px;border-top:1px solid #E6E0D6;font-size:12px;line-height:1.5;color:#6E665E;">
                ${safeFooter}
              </p>
            </td>
          </tr>
          <tr>
            <td style="background-color:#FAF8F4;padding:14px 28px;border-top:1px solid #E6E0D6;text-align:center;">
              <span style="font-size:11px;color:#6E665E;">SLICECRAFT • OIBSIP Level 3 Web Application</span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function renderEmailVerificationTemplate(verificationUrl: string): RenderedEmailTemplate {
  return {
    subject: 'Verify your SLICECRAFT email address',
    html: renderBrandLayout({
      preheader: 'Confirm your email address to start placing SLICECRAFT orders.',
      heading: 'Verify your email address',
      bodyHtml: `
        <p style="margin:0 0 12px 0;font-size:15px;line-height:1.6;color:#3E3833;">
          Welcome to SLICECRAFT! Please confirm your email address to activate your account and place orders.
        </p>
        <p style="margin:0;font-size:14px;line-height:1.5;color:#23865B;font-weight:600;">
          This verification link expires in 24 hours and can only be used once.
        </p>
      `,
      ctaLabel: 'Verify Email Address',
      ctaUrl: verificationUrl,
      footerNote:
        'If you did not create a SLICECRAFT account, you can safely ignore this email.',
    }),
    text: [
      'SLICECRAFT — Verify your email address',
      '',
      'Welcome to SLICECRAFT! Confirm your email address using the link below:',
      verificationUrl,
      '',
      'This verification link expires in 24 hours and can only be used once.',
      'If you did not create a SLICECRAFT account, you can safely ignore this email.',
    ].join('\n'),
  };
}

export function renderPasswordResetTemplate(resetUrl: string): RenderedEmailTemplate {
  return {
    subject: 'Reset your SLICECRAFT password',
    html: renderBrandLayout({
      preheader: 'Use this one-time link to reset your SLICECRAFT password.',
      heading: 'Reset your password',
      bodyHtml: `
        <p style="margin:0 0 12px 0;font-size:15px;line-height:1.6;color:#3E3833;">
          We received a request to reset the password for your SLICECRAFT account. Use the button below to choose a new password.
        </p>
        <p style="margin:0;font-size:14px;line-height:1.5;color:#EA6A2B;font-weight:600;">
          This link expires in 1 hour and can only be used once.
        </p>
      `,
      ctaLabel: 'Reset Password',
      ctaUrl: resetUrl,
      footerNote:
        'If you did not request a password reset, you can safely ignore this email. Your existing password remains unchanged.',
    }),
    text: [
      'SLICECRAFT — Reset your password',
      '',
      'We received a request to reset your password. Open the link below to continue:',
      resetUrl,
      '',
      'This link expires in 1 hour and can only be used once.',
      'If you did not request a password reset, you can safely ignore this email.',
    ].join('\n'),
  };
}
