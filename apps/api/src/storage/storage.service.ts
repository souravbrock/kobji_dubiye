import { ForbiddenException, Injectable } from '@nestjs/common';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

export interface UploadDocumentInput {
  fileName: string;
  mimeType: string;
  folder: string;
}

export interface StorageProvider {
  uploadDocument(input: UploadDocumentInput): Promise<{ fileUrl: string; key: string }>;
  createSignedReadUrl(fileUrlOrKey: string, expiresInSeconds?: number): string;
}

@Injectable()
export class StorageService implements StorageProvider {
  private getSigningSecret(): string {
    return process.env.JWT_ACCESS_SECRET ?? 'dev-storage-signing-secret';
  }

  async uploadDocument(input: UploadDocumentInput): Promise<{ fileUrl: string; key: string }> {
    const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const key = `${input.folder}/${randomUUID()}-${safeName}`;
    return {
      key,
      fileUrl: key,
    };
  }

  createSignedReadUrl(fileUrlOrKey: string, expiresInSeconds = 300): string {
    const expires = Math.floor(Date.now() / 1000) + expiresInSeconds;
    const payload = `${fileUrlOrKey}:${expires}`;
    const sig = createHmac('sha256', this.getSigningSecret()).update(payload).digest('hex');
    const qs = new URLSearchParams({
      key: fileUrlOrKey,
      expires: String(expires),
      sig,
    });
    return `/storage/signed-access?${qs.toString()}`;
  }

  verifySignedAccess(key: string, expiresStr: string, sig: string): { key: string; valid: true } {
    const expires = Number(expiresStr);
    if (!Number.isFinite(expires) || expires <= Math.floor(Date.now() / 1000)) {
      throw new ForbiddenException('Signed document link has expired');
    }
    const expected = createHmac('sha256', this.getSigningSecret())
      .update(`${key}:${expires}`)
      .digest('hex');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
      throw new ForbiddenException('Invalid signed document signature');
    }
    return { key, valid: true };
  }
}
