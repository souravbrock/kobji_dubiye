import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { maskPhoneNumber } from '@kobji/shared';

export interface MaskedCallResult {
  callSessionId: string;
  maskedDisplayNumber: string;
  provider: string;
}

export interface TelephonyProvider {
  initiateMaskedCall(fromPhone: string, toPhone: string): Promise<MaskedCallResult>;
}

@Injectable()
export class TelephonyService implements TelephonyProvider {
  private readonly logger = new Logger(TelephonyService.name);

  async initiateMaskedCall(fromPhone: string, toPhone: string): Promise<MaskedCallResult> {
    const maskedDisplayNumber = maskPhoneNumber(toPhone);
    this.logger.log(
      `[NOOP TELEPHONY] Masked call ${maskPhoneNumber(fromPhone)} -> ${maskedDisplayNumber}`,
    );
    return {
      callSessionId: randomUUID(),
      maskedDisplayNumber,
      provider: 'NOOP',
    };
  }
}
