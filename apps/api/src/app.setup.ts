import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import type { AppConfigService } from './core/config/app-config.service';
import { buildCorsOptions } from './core/security/cors.config';
import { SHARED_PLATFORM_CONTRACTS } from './core/shared/shared-interop';

export function configureApp(
  app: INestApplication,
  config: AppConfigService,
): void {
  app.setGlobalPrefix('api/v1');

  app.use(
    helmet({
      contentSecurityPolicy: config.isDevelopment ? false : undefined,
    }),
  );

  app.enableCors(buildCorsOptions(config.corsOrigins));

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: false,
      },
    }),
  );

  if (config.isDevelopment) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Sellos Kravix API')
      .setDescription(
        `API REST monolito modular (roles: ${SHARED_PLATFORM_CONTRACTS.tenantRoles.join(', ')})`,
      )
      .setVersion('0.1.0')
      .addBearerAuth(
        {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
        'bearer',
      )
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document, {
      swaggerOptions: {
        persistAuthorization: true,
      },
    });
  }
}
