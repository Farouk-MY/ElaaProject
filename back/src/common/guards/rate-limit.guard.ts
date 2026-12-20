import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { RATE_LIMIT_KEY, type RateLimitPolicy } from '../decorators/rate-limit.decorator.js';
import type { AuthenticatedUser } from '../types/authenticated-user.type.js';

interface RequestWithAuth extends Request {
  user?: AuthenticatedUser;
}

interface BucketEntry {
  timestamps: number[];
}

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly buckets = new Map<string, BucketEntry>();
  private lastCleanup = Date.now();

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') {
      return true;
    }

    const policy = this.reflector.getAllAndOverride<RateLimitPolicy | undefined>(RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!policy) {
      return true;
    }

    const http = context.switchToHttp();
    const req = http.getRequest<RequestWithAuth>();
    const res = http.getResponse<Response>();

    const now = Date.now();
    this.pruneExpiredBuckets(now, policy.windowMs);

    const key = this.buildBucketKey(req, policy);
    const entry = this.buckets.get(key) ?? { timestamps: [] };
    const windowStart = now - policy.windowMs;
    const recent = entry.timestamps.filter((ts) => ts > windowStart);

    if (recent.length >= policy.limit) {
      const oldest = recent[0] ?? now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + policy.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      throw new HttpException(
        'Too many attempts. Please wait a moment and try again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    recent.push(now);
    this.buckets.set(key, { timestamps: recent });
    return true;
  }

  clear(): void {
    this.buckets.clear();
  }

  private buildBucketKey(req: RequestWithAuth, policy: RateLimitPolicy): string {
    // Express req.ip honors the app's configured `trust proxy` setting (disabled by default)
    // so untrusted clients cannot spoof X-Forwarded-For headers.
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const userPart = req.user?.id ? `u:${req.user.id}` : `ip:${clientIp}`;

    if (policy.keyByBodyField && typeof req.body === 'object' && req.body !== null) {
      const rawField = (req.body as Record<string, unknown>)[policy.keyByBodyField];
      if (typeof rawField === 'string' && rawField.trim().length > 0) {
        return `${policy.scope}:${userPart}:${rawField.trim().toLowerCase()}`;
      }
    }

    return `${policy.scope}:${userPart}`;
  }

  private pruneExpiredBuckets(now: number, windowMs: number): void {
    if (now - this.lastCleanup < Math.max(windowMs, 60_000)) {
      return;
    }
    this.lastCleanup = now;
    const cutoff = now - windowMs;
    for (const [key, entry] of this.buckets.entries()) {
      const active = entry.timestamps.filter((ts) => ts > cutoff);
      if (active.length === 0) {
        this.buckets.delete(key);
      } else {
        entry.timestamps = active;
      }
    }
  }
}
