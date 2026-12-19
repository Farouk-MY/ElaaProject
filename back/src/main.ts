import { ConsoleLogger, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';

async function bootstrap(): Promise<void> {
  const useJsonLogs = process.env.LOG_FORMAT !== 'pretty';

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: new ConsoleLogger({
      json: useJsonLogs,
      logLevels: ['log', 'warn', 'error', 'fatal'],
      redact: ['password', 'passwordHash', 'authorization', 'cookie'],
    }),
  });

  app.set('trust proxy', 1);
  configureApp(app);

  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port, '0.0.0.0');

  const logger = new Logger('Bootstrap');
  logger.log('LastCall backend API listening', {
    port,
    healthUrl: `http://localhost:${port}/health`,
    docsUrl: `http://localhost:${port}/api/docs`,
  });
}

await bootstrap();
