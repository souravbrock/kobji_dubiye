import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { healthResponseSchema } from '@kobji/shared';
import { AppModule } from '../app.module';

describe('HealthController', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health returns valid ok response', async () => {
    const response = await request(app.getHttpServer()).get('/health').expect(200);
    const parsed = healthResponseSchema.parse(response.body);
    expect(parsed.status).toBe('ok');
    expect(parsed.service).toBe('api');
    expect(parsed.timezone).toBe('Asia/Kolkata');
  });
});
