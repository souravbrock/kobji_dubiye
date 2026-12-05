import { ArgumentsHost, BadRequestException, HttpStatus } from '@nestjs/common';
import { z } from 'zod';
import { PaginationQueryDto, paginate } from './dto/pagination-query.dto';
import { AllExceptionsFilter } from './filters/all-exceptions.filter';
import { ZodValidationPipe } from './pipes/zod-validation.pipe';

describe('API Foundation Common Utilities', () => {
  it('paginate builds pagination metadata accurately', () => {
    const query = new PaginationQueryDto();
    query.page = 2;
    query.limit = 10;

    const result = paginate(['a', 'b'], 25, query);
    expect(result.items).toEqual(['a', 'b']);
    expect(result.meta).toEqual({
      page: 2,
      limit: 10,
      total: 25,
      totalPages: 3,
      hasNextPage: true,
      hasPrevPage: true,
    });
  });

  it('ZodValidationPipe validates and rejects invalid payloads', () => {
    const pipe = new ZodValidationPipe(z.object({ name: z.string().min(2) }));
    expect(pipe.transform({ name: 'Kobji' })).toEqual({ name: 'Kobji' });
    expect(() => pipe.transform({ name: 'K' })).toThrow(BadRequestException);
  });

  it('AllExceptionsFilter formats HttpException consistently', () => {
    const filter = new AllExceptionsFilter();
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
        getRequest: () => ({ url: '/test', method: 'GET', headers: { 'x-request-id': 'req-1' } }),
      }),
    } as unknown as ArgumentsHost;

    filter.catch(new BadRequestException('Invalid input'), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        message: 'Invalid input',
        path: '/test',
        requestId: 'req-1',
      }),
    );
  });
});
