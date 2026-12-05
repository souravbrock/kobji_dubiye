import { Injectable, Logger } from '@nestjs/common';

export interface PushMessage {
  toToken: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export interface PushProvider {
  sendPush(message: PushMessage): Promise<void>;
}

@Injectable()
export class PushService implements PushProvider {
  private readonly logger = new Logger(PushService.name);
  private readonly tokensByUser = new Map<string, Set<string>>();

  registerToken(userId: string, token: string): void {
    const set = this.tokensByUser.get(userId) ?? new Set<string>();
    set.add(token);
    this.tokensByUser.set(userId, set);
  }

  getTokensForUser(userId: string): string[] {
    return Array.from(this.tokensByUser.get(userId) ?? []);
  }

  async sendToUser(
    userId: string,
    title: string,
    body: string,
    data?: Record<string, unknown>,
  ): Promise<void> {
    const tokens = this.getTokensForUser(userId);
    for (const toToken of tokens) {
      await this.sendPush({ toToken, title, body, data });
    }
  }

  async sendPush(message: PushMessage): Promise<void> {
    if (process.env.NODE_ENV === 'test' || !message.toToken.startsWith('ExponentPushToken')) {
      this.logger.log(
        `[DEV PUSH] To=${message.toToken} Title="${message.title}" Body="${message.body}"`,
      );
      return;
    }

    try {
      await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: message.toToken,
          sound: 'default',
          title: message.title,
          body: message.body,
          data: message.data ?? {},
        }),
      });
    } catch (error) {
      this.logger.warn(
        `Push delivery failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
