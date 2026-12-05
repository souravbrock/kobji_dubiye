import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { StorageService } from './storage.service';

const uploadSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  mimeType: z.string().trim().min(3).max(100),
  folder: z.enum(['vendor-docs', 'agent-docs', 'menu-photos', 'tickets']).default('vendor-docs'),
});

@ApiTags('Storage')
@Controller('storage')
export class StorageController {
  constructor(private readonly storageService: StorageService) {}

  @Post('upload-document')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Register/upload a document to S3-compatible storage' })
  uploadDocument(
    @Body(new ZodValidationPipe(uploadSchema))
    body: z.infer<typeof uploadSchema>,
  ) {
    return this.storageService.uploadDocument(body);
  }
}
