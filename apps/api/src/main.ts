import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { AppConfigService } from './core/config/app-config.service';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const config = app.get(AppConfigService);

  configureApp(app, config);
  app.enableShutdownHooks();

  await app.listen(config.apiPort);
  const logger = new Logger('Bootstrap');
  logger.log(
    `API listening on port ${config.apiPort} (${config.nodeEnv}) with prefix /api/v1`,
  );
}

bootstrap().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exit(1);
});
