// Vercel Serverless Function — keeps the recipient email strictly server-side
// so visitors cannot inspect or scrape it from browser HTML/JS.

interface ContactRequestPayload {
  senderName?: unknown;
  senderEmail?: unknown;
  message?: unknown;
  appLanguage?: unknown;
}

interface NodeLikeResponse {
  status: (code: number) => NodeLikeResponse;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

interface NodeLikeRequest {
  method?: string;
  body?: unknown;
}

const DEFAULT_RECIPIENT_EMAIL = 'maahircade106@gmail.com';

function sanitizeSingleLine(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n]+/g, ' ').trim().slice(0, maxLen);
}

function sanitizeMessageBody(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function isValidEmail(value: string): boolean {
  if (!value) return true; // optional in contact modal
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 120;
}

export default async function handler(req: NodeLikeRequest, res: NodeLikeResponse) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  let rawBody: ContactRequestPayload = {};
  if (typeof req.body === 'string') {
    try {
      rawBody = JSON.parse(req.body) as ContactRequestPayload;
    } catch {
      res.status(400).json({ ok: false, error: 'Invalid JSON payload' });
      return;
    }
  } else if (req.body && typeof req.body === 'object') {
    rawBody = req.body as ContactRequestPayload;
  }

  const senderName = sanitizeSingleLine(rawBody.senderName, 80) || 'Anonymous Visitor';
  const senderEmail = sanitizeSingleLine(rawBody.senderEmail, 120);
  const message = sanitizeMessageBody(rawBody.message, 2000);
  const appLanguage = rawBody.appLanguage === 'en' ? 'en' : 'so';

  if (message.length < 2) {
    res.status(400).json({ ok: false, error: 'Message is required' });
    return;
  }

  if (!isValidEmail(senderEmail)) {
    res.status(400).json({ ok: false, error: 'Invalid email address' });
    return;
  }

  const env =
    (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
  const recipientEmail = env.CONTACT_TO_EMAIL?.trim() || DEFAULT_RECIPIENT_EMAIL;
  const resendApiKey = env.RESEND_API_KEY?.trim();
  const brevoApiKey = env.BREVO_API_KEY?.trim();

  const subject = `Fariin Cusub (${appLanguage.toUpperCase()}) — Somali Super Toolkit`;
  const textBody = [
    `Magaca / Name: ${senderName}`,
    `Email-ka soo diraha / Sender Email: ${senderEmail || 'Lama sheegin'}`,
    `Luqadda / Language: ${appLanguage}`,
    '',
    'Fariinta / Message:',
    message,
  ].join('\n');

  try {
    if (resendApiKey) {
      const resendResp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: 'Somali Super Toolkit <onboarding@resend.dev>',
          to: [recipientEmail],
          reply_to: senderEmail || undefined,
          subject,
          text: textBody,
        }),
      });
      if (resendResp.ok) {
        res.status(200).json({ ok: true, relayed: true });
        return;
      }
    }

    if (brevoApiKey) {
      const brevoResp = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': brevoApiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sender: { name: 'Somali Super Toolkit', email: recipientEmail },
          to: [{ email: recipientEmail }],
          replyTo: senderEmail ? { email: senderEmail, name: senderName } : undefined,
          subject,
          textContent: textBody,
        }),
      });
      if (brevoResp.ok) {
        res.status(200).json({ ok: true, relayed: true });
        return;
      }
    }

    // Stored in Firestore contact_messages; email relay skipped if provider key not yet set
    res.status(200).json({ ok: true, relayed: false });
  } catch {
    res.status(200).json({ ok: true, relayed: false });
  }
}
