import { BadRequestException, Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { StorageService } from './storage.service';

const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const uploadSchema = z.object({
  fileName: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .refine((name) => !name.includes('..') && !name.includes('/') && !name.includes('\\'), {
      message: 'Invalid file name',
    }),
  mimeType: z.string().trim().min(3).max(100),
  sizeBytes: z.coerce
    .number()
    .int()
    .min(1)
    .max(10 * 1024 * 1024)
    .optional(),
  folder: z.enum(['vendor-docs', 'agent-docs', 'menu-photos', 'tickets']).default('vendor-docs'),
});

@ApiTags('Storage')
@Controller('storage')
export class StorageController {
  constructor(private readonly storageService: StorageService) {}

  @Post('upload-document')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Register/upload a private document to S3-compatible storage' })
  uploadDocument(
    @Body(new ZodValidationPipe(uploadSchema))
    body: z.infer<typeof uploadSchema>,
  ) {
    if (!ALLOWED_UPLOAD_MIME_TYPES.has(body.mimeType.toLowerCase())) {
      throw new BadRequestException(
        'Unsupported file type. Allowed: PDF, JPEG, PNG, WEBP (max 10 MB).',
      );
    }
    return this.storageService.uploadDocument(body);
  }

  @Get('signed-access')
  @ApiOperation({ summary: 'Verify signed expiring document access link' })
  verifySignedAccess(
    @Query('key') key: string,
    @Query('expires') expires: string,
    @Query('sig') sig: string,
  ) {
    return this.storageService.verifySignedAccess(key ?? '', expires ?? '0', sig ?? '');
  }
}
