type EmailAction =
  | { kind: 'code'; value: string }
  | { kind: 'link'; url: URL; label: string; fallback: string };

interface EmailContent {
  locale: string;
  subject: string;
  instruction: string;
  action: EmailAction;
  footer: string;
}

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function renderAction(action: EmailAction) {
  if (action.kind === 'code') {
    return {
      text: action.value,
      html: `<p style="padding:16px;background:#E8F5F2;color:#115E59;border-radius:6px;word-break:break-all;"><code style="font:16px/1.6 monospace;">${escapeHtml(action.value)}</code></p>`,
    };
  }

  if (action.url.protocol !== 'https:' && action.url.protocol !== 'http:') {
    throw new Error('Email links must use HTTP or HTTPS');
  }
  const href = escapeHtml(action.url.href);
  return {
    text: `${action.label}: ${action.url.href}`,
    html: `<p style="margin:24px 0;"><a href="${href}" style="display:inline-block;padding:12px 20px;background:#0F766E;color:#FFFFFF;border-radius:6px;font-weight:bold;text-decoration:none;">${escapeHtml(action.label)}</a></p>
      <p style="font-size:14px;color:#52656D;">${escapeHtml(action.fallback)}<br>
      <a href="${href}" style="color:#115E59;word-break:break-all;">${href}</a></p>`,
  };
}

export function renderEmail({ locale, subject, instruction, action, footer }: EmailContent) {
  const body = renderAction(action);
  return {
    subject,
    text: [instruction, body.text, footer].join('\n\n'),
    html: `<!doctype html>
<html lang="${escapeHtml(locale)}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:24px 12px;background:#F5F7F8;color:#172B32;font:16px/1.5 Arial,sans-serif;">
  <table role="presentation" align="center" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid #DCE4E7;border-top:4px solid #0F766E;border-radius:8px;">
    <tr><td style="padding:24px;">
      <p style="margin:0 0 20px;color:#115E59;font-weight:bold;">Personal Finance</p>
      <h1 style="margin:0 0 12px;font-size:24px;line-height:1.25;">${escapeHtml(subject)}</h1>
      <p style="margin:0;">${escapeHtml(instruction)}</p>
      ${body.html}
    </td></tr>
    <tr><td style="padding:16px 24px;border-top:1px solid #DCE4E7;color:#52656D;font-size:14px;">${escapeHtml(footer)}</td></tr>
  </table>
</body>
</html>`,
  };
}
