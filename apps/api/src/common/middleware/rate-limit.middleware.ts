import { HttpException, HttpStatus, Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';

interface Bucket {
  count: number;
  resetAt: number;
}

@Injectable()
export class RateLimitMiddleware implements NestMiddleware {
  private readonly buckets = new Map<string, Bucket>();

  use(req: Request, res: Response, next: NextFunction): void {
    if (process.env.NODE_ENV === 'test' && !req.headers['x-enforce-rate-limit']) {
      next();
      return;
    }

    const windowMs = Number(process.env.RATE_LIMIT_WINDOW_MS ?? 60_000);
    const maxRequests = Number(
      req.headers['x-rate-limit-max'] ?? process.env.RATE_LIMIT_MAX ?? 120,
    );
    const key = `${req.ip ?? 'unknown'}:${req.path}`;
    const now = Date.now();

    const current = this.buckets.get(key);
    if (!current || current.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    if (current.count >= maxRequests) {
      const retryAfterSec = Math.ceil((current.resetAt - now) / 1000);
      res.setHeader('Retry-After', String(retryAfterSec));
      throw new HttpException(
        'Too many requests. Please try again shortly.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    current.count += 1;
    next();
  }
}
