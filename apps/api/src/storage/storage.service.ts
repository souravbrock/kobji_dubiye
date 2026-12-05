import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';

export interface UploadDocumentInput {
  fileName: string;
  mimeType: string;
  folder: string;
}

export interface StorageProvider {
  uploadDocument(input: UploadDocumentInput): Promise<{ fileUrl: string; key: string }>;
}

@Injectable()
export class StorageService implements StorageProvider {
  async uploadDocument(input: UploadDocumentInput): Promise<{ fileUrl: string; key: string }> {
    const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const key = `${input.folder}/${randomUUID()}-${safeName}`;
    const endpoint = process.env.S3_ENDPOINT ?? 'http://localhost:9000';
    const bucket = process.env.S3_BUCKET ?? 'kobji-dubiye-uploads';

    return {
      key,
      fileUrl: `${endpoint.replace(/\/$/, '')}/${bucket}/${key}`,
    };
  }
}
