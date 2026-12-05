import { Injectable, Logger } from '@nestjs/common';
import { createConnection } from 'node:net';

export interface SendEmailPayload {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface EmailProvider {
  sendEmail(payload: SendEmailPayload): Promise<void>;
}

@Injectable()
export class EmailService implements EmailProvider {
  private readonly logger = new Logger(EmailService.name);

  async sendEmail(payload: SendEmailPayload): Promise<void> {
    const provider = process.env.EMAIL_PROVIDER ?? 'smtp';

    if (provider === 'resend' && process.env.RESEND_API_KEY) {
      await this.sendViaResend(payload);
      return;
    }

    if (provider === 'smtp') {
      const sent = await this.trySendViaSmtp(payload);
      if (sent) return;
    }

    this.logger.log(
      `[DEV EMAIL] To=${payload.to} Subject="${payload.subject}" Body="${payload.text}"`,
    );
  }

  private async sendViaResend(payload: SendEmailPayload): Promise<void> {
    const from = process.env.SMTP_FROM ?? 'no-reply@kobjidubiye.in';
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [payload.to],
        subject: payload.subject,
        text: payload.text,
        html: payload.html,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Resend API error (${response.status}): ${errText}`);
    }
  }

  private async trySendViaSmtp(payload: SendEmailPayload): Promise<boolean> {
    const host = process.env.SMTP_HOST ?? 'localhost';
    const port = Number(process.env.SMTP_PORT ?? 1025);
    const from = process.env.SMTP_FROM ?? 'no-reply@kobjidubiye.local';

    return new Promise((resolve) => {
      const socket = createConnection({ host, port, timeout: 1500 });
      const commands = [
        `HELO localhost`,
        `MAIL FROM:<${from}>`,
        `RCPT TO:<${payload.to}>`,
        `DATA`,
        `From: <${from}>\r\nTo: <${payload.to}>\r\nSubject: ${payload.subject}\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${payload.text}\r\n.`,
        `QUIT`,
      ];
      let step = 0;

      socket.on('data', () => {
        if (step < commands.length) {
          socket.write(`${commands[step]}\r\n`);
          step += 1;
        } else {
          socket.end();
          resolve(true);
        }
      });

      socket.on('error', () => {
        socket.destroy();
        resolve(false);
      });

      socket.on('timeout', () => {
        socket.destroy();
        resolve(false);
      });
    });
  }
}
