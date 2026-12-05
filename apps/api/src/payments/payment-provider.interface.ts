export interface CreateUpiPaymentInput {
  payeeUpiId: string;
  amountPaise: number;
  referenceNote: string;
}

export interface GeneratedUpiPayment {
  provider: string;
  payeeUpiId: string;
  upiPaymentLink: string;
  upiQrPayload: string;
}

export interface PaymentProvider {
  readonly providerName: string;
  createPaymentIntent(input: CreateUpiPaymentInput): Promise<GeneratedUpiPayment>;
}

export class ManualUpiQrPaymentProvider implements PaymentProvider {
  readonly providerName = 'UPI_QR_MANUAL';

  async createPaymentIntent(input: CreateUpiPaymentInput): Promise<GeneratedUpiPayment> {
    const amountInr = (input.amountPaise / 100).toFixed(2);
    const params = new URLSearchParams({
      pa: input.payeeUpiId,
      pn: 'Kobji Dubiye',
      am: amountInr,
      cu: 'INR',
      tn: input.referenceNote,
    });
    const upiPaymentLink = `upi://pay?${params.toString()}`;
    return {
      provider: this.providerName,
      payeeUpiId: input.payeeUpiId,
      upiPaymentLink,
      upiQrPayload: upiPaymentLink,
    };
  }
}
