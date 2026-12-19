import { randomUUID } from 'node:crypto';
import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  Logger,
  type NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { type Observable, tap } from 'rxjs';
import type { AuthenticatedUser } from '../types/authenticated-user.type.js';

interface RequestWithContext extends Request {
  requestId?: string;
  user?: AuthenticatedUser;
}

@Injectable()
export class RequestLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const http = context.switchToHttp();
    const req = http.getRequest<RequestWithContext>();
    const res = http.getResponse<Response>();

    const incomingId = req.header('x-request-id');
    const requestId =
      incomingId && /^[\w.-]{1,128}$/.test(incomingId) ? incomingId : randomUUID();

    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);

    const startedAt = Date.now();

    return next.handle().pipe(
      tap({
        next: () => {
          const durationMs = Date.now() - startedAt;
          this.logger.log('Request completed', {
            requestId,
            method: req.method,
            path: req.originalUrl ?? req.url,
            statusCode: res.statusCode,
            durationMs,
            userId: req.user?.id ?? null,
            role: req.user?.role ?? null,
          });
        },
        error: (err: unknown) => {
          const durationMs = Date.now() - startedAt;
          const statusCode =
            typeof err === 'object' && err !== null && 'getStatus' in err && typeof err.getStatus === 'function'
              ? (err.getStatus() as number)
              : 500;

          this.logger.warn('Request failed', {
            requestId,
            method: req.method,
            path: req.originalUrl ?? req.url,
            statusCode,
            durationMs,
            userId: req.user?.id ?? null,
          });
        },
      }),
    );
  }
}
