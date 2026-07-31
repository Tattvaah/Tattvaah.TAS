import { config } from '@/config/index.js'
import { logger } from '@/lib/logger.js'

/**
 * Email with a provider abstraction. The default driver writes to the log, so
 * every flow that sends mail works end to end before any credentials exist —
 * password reset included.
 */

export interface Message {
  to: string
  subject: string
  html: string
  text: string
}

export interface SendResult {
  delivered: boolean
  driver: string
  id?: string
  error?: string
}

async function postJson(url: string, headers: Record<string, string>, body: unknown) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`${res.status} ${await res.text().catch(() => res.statusText)}`)
  return (await res.json().catch(() => ({}))) as Record<string, unknown>
}

async function sendVia(message: Message): Promise<SendResult> {
  switch (config.EMAIL_DRIVER) {
    case 'log':
      logger.info(
        { to: message.to, subject: message.subject, body: message.text },
        'email (log driver — not delivered)',
      )
      return { delivered: false, driver: 'log' }

    case 'resend': {
      if (!config.RESEND_API_KEY) throw new Error('RESEND_API_KEY is not set')
      const data = await postJson(
        'https://api.resend.com/emails',
        { authorization: `Bearer ${config.RESEND_API_KEY}` },
        { from: config.EMAIL_FROM, to: [message.to], subject: message.subject, html: message.html, text: message.text },
      )
      return { delivered: true, driver: 'resend', id: String(data.id ?? '') }
    }

    case 'sendgrid': {
      if (!config.SENDGRID_API_KEY) throw new Error('SENDGRID_API_KEY is not set')
      await postJson(
        'https://api.sendgrid.com/v3/mail/send',
        { authorization: `Bearer ${config.SENDGRID_API_KEY}` },
        {
          personalizations: [{ to: [{ email: message.to }] }],
          from: { email: config.EMAIL_FROM.replace(/.*<|>.*/g, '') || config.EMAIL_FROM },
          subject: message.subject,
          content: [
            { type: 'text/plain', value: message.text },
            { type: 'text/html', value: message.html },
          ],
        },
      )
      return { delivered: true, driver: 'sendgrid' }
    }

    case 'smtp':
      // nodemailer is intentionally not a dependency until SMTP is chosen; the
      // driver fails loudly rather than silently dropping mail.
      throw new Error(
        'SMTP driver requires the "nodemailer" package. Install it and implement transport in src/email/index.ts, or use EMAIL_DRIVER=resend.',
      )

    case 'ses':
      throw new Error(
        'SES driver requires "@aws-sdk/client-ses". Install it and implement transport in src/email/index.ts, or use EMAIL_DRIVER=resend.',
      )

    default:
      throw new Error(`Unknown EMAIL_DRIVER: ${config.EMAIL_DRIVER}`)
  }
}

/** Never throws — a failed notification must not fail the request that caused it. */
export async function send(message: Message): Promise<SendResult> {
  try {
    return await sendVia(message)
  } catch (err) {
    logger.error({ err, to: message.to, subject: message.subject }, 'email send failed')
    return { delivered: false, driver: config.EMAIL_DRIVER, error: (err as Error).message }
  }
}

// --- templates ---------------------------------------------------------------

const layout = (title: string, body: string) => `<!doctype html>
<html><body style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#0f1c15;line-height:1.5">
<div style="max-width:520px;margin:32px auto;padding:0 20px">
<p style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#66706a;margin:0 0 8px">TAS One Role</p>
<h1 style="font-size:22px;letter-spacing:-.02em;margin:0 0 16px">${title}</h1>
${body}
<p style="font-size:12px;color:#66706a;margin-top:32px">If you weren't expecting this, you can ignore it.</p>
</div></body></html>`

const button = (href: string, label: string) =>
  `<p style="margin:24px 0"><a href="${href}" style="background:#0b3b2a;color:#fff;padding:12px 18px;border-radius:10px;text-decoration:none;font-weight:600">${label}</a></p>`

export const templates = {
  passwordReset(name: string, url: string): Message {
    return {
      to: '',
      subject: 'Reset your password',
      html: layout(
        'Reset your password',
        `<p>Hello ${name},</p><p>Use the link below to choose a new password. It expires in 30 minutes.</p>${button(url, 'Choose a new password')}`,
      ),
      text: `Hello ${name},\n\nUse this link to choose a new password (expires in 30 minutes):\n${url}\n`,
    }
  },

  verifyEmail(name: string, url: string): Message {
    return {
      to: '',
      subject: 'Confirm your email address',
      html: layout(
        'Confirm your email',
        `<p>Hello ${name},</p><p>Please confirm this address so we can send you updates about your roles.</p>${button(url, 'Confirm email')}`,
      ),
      text: `Hello ${name},\n\nConfirm your email address:\n${url}\n`,
    }
  },

  invitation(orgName: string, inviterName: string, url: string): Message {
    return {
      to: '',
      subject: `${inviterName} invited you to ${orgName}`,
      html: layout(
        `Join ${orgName}`,
        `<p>${inviterName} has invited you to help keep roles at ${orgName} aligned to the work.</p>${button(url, 'Accept the invitation')}`,
      ),
      text: `${inviterName} invited you to join ${orgName}.\n\n${url}\n`,
    }
  },

  approvalRequested(roleName: string, title: string, requester: string, url: string): Message {
    return {
      to: '',
      subject: `Approval needed — ${roleName}`,
      html: layout(
        'Something needs your approval',
        `<p>${requester} has asked you to approve <strong>${title}</strong> for the ${roleName} role.</p>${button(url, 'Review it')}`,
      ),
      text: `${requester} asked you to approve "${title}" for ${roleName}.\n\n${url}\n`,
    }
  },

  digest(name: string, lines: string[], url: string): Message {
    return {
      to: '',
      subject: 'Your roles this week',
      html: layout(
        'Your roles this week',
        `<p>Hello ${name},</p><ul>${lines.map((l) => `<li style="margin:6px 0">${l}</li>`).join('')}</ul>${button(url, 'Open TAS One Role')}`,
      ),
      text: `Hello ${name},\n\n${lines.map((l) => `- ${l}`).join('\n')}\n\n${url}\n`,
    }
  },
}
