export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}

function wrapHtml(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<body style="font-family: 'Noto Sans Bengali', Arial, sans-serif; background:#FFF8F1; color:#2B1B12; padding:24px;">
  <div style="max-width:560px; margin:0 auto; background:#FFFFFF; border:1px solid #EADFD5; border-radius:12px; padding:24px;">
    <h2 style="margin:0 0 8px; color:#A63A1E;">Kobji Dubiye (কব্জি ডুবিয়ে)</h2>
    <h3 style="margin:0 0 16px; color:#2B1B12;">${title}</h3>
    ${bodyHtml}
    <hr style="border:none; border-top:1px solid #EADFD5; margin:20px 0;" />
    <p style="font-size:12px; color:#7A6559; margin:0;">Shukhobrishti, New Town, Kolkata • All times in IST (Asia/Kolkata)</p>
  </div>
</body>
</html>`;
}

export const EmailTemplates = {
  otpVerification(code: string, purpose: 'SIGNUP' | 'PASSWORD_RESET'): RenderedEmail {
    const label = purpose === 'SIGNUP' ? 'Verify your email' : 'Reset your password';
    const text = `Your Kobji Dubiye verification code is ${code}. It expires in 10 minutes.`;
    return {
      subject: `Kobji Dubiye — ${label} (OTP)`,
      text,
      html: wrapHtml(
        label,
        `<p>Use the 6-digit code below:</p><p style="font-size:28px; font-weight:700; letter-spacing:6px; color:#A63A1E;">${code}</p><p>This code expires in 10 minutes.</p>`,
      ),
    };
  },

  accountDecision(
    roleLabel: string,
    name: string,
    status: string,
    reason?: string | null,
  ): RenderedEmail {
    const text = `Hello ${name}, your ${roleLabel} account status is now ${status}.${reason ? ` Reason: ${reason}` : ''}`;
    return {
      subject: `Kobji Dubiye — ${roleLabel} account ${status}`,
      text,
      html: wrapHtml(
        `${roleLabel} Account ${status}`,
        `<p>Hello ${name},</p><p>Your ${roleLabel.toLowerCase()} account status is now <strong>${status}</strong>.</p>${reason ? `<p><strong>Reason:</strong> ${reason}</p>` : ''}`,
      ),
    };
  },

  orderPaymentUpi(
    orderNumber: string,
    amountInr: string,
    upiId: string,
    upiLink: string,
  ): RenderedEmail {
    const text = `Please pay ₹${amountInr} to ${upiId} (Note: ${orderNumber}). UPI Link: ${upiLink}`;
    return {
      subject: `Kobji Dubiye — Complete UPI Payment for ${orderNumber}`,
      text,
      html: wrapHtml(
        `Complete Payment for ${orderNumber}`,
        `<p>Amount Due: <strong>₹${amountInr}</strong></p><p>Payee UPI ID: <code>${upiId}</code></p><p>Note: <code>${orderNumber}</code></p><p><a href="${upiLink}" style="display:inline-block; padding:10px 16px; background:#A63A1E; color:#FFFFFF; text-decoration:none; border-radius:8px;">Pay via UPI App</a></p>`,
      ),
    };
  },

  orderStatusUpdate(orderNumber: string, status: string): RenderedEmail {
    const readable = status.replace(/_/g, ' ');
    const text = `Your order ${orderNumber} is now ${readable}.`;
    return {
      subject: `Kobji Dubiye — Order ${orderNumber} is ${readable}`,
      text,
      html: wrapHtml(
        `Order ${orderNumber} Update`,
        `<p>Your order status is now <strong>${readable}</strong>.</p>`,
      ),
    };
  },

  deliveryAssignmentOffer(orderNumber: string, vendorName: string, feeInr: string): RenderedEmail {
    const text = `New delivery offer for ${orderNumber} from ${vendorName} (Fee: ₹${feeInr}). Accept within 2 minutes.`;
    return {
      subject: `Kobji Dubiye — New Delivery Offer (${orderNumber})`,
      text,
      html: wrapHtml(
        `New Delivery Assignment`,
        `<p>Order: <strong>${orderNumber}</strong></p><p>Pickup: ${vendorName}</p><p>Delivery Fee: ₹${feeInr}</p><p>Please accept or reject within <strong>2 minutes</strong> in the Delivery Agent app.</p>`,
      ),
    };
  },

  ticketUpdate(
    ticketNumber: string,
    subject: string,
    status: string,
    note?: string,
  ): RenderedEmail {
    const readable = status.replace(/_/g, ' ');
    const text = `Your support ticket "${subject}" (${ticketNumber}) is now ${readable}.${note ? ` Note: ${note}` : ''}`;
    return {
      subject: `Kobji Dubiye — Ticket ${ticketNumber} is ${readable}`,
      text,
      html: wrapHtml(
        `Support Ticket ${ticketNumber}`,
        `<p>Subject: <strong>${subject}</strong></p><p>Status: <strong>${readable}</strong></p>${note ? `<p>Note: ${note}</p>` : ''}`,
      ),
    };
  },
};
