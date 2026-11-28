import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppConfigService, VALIDATED_ENV } from './app-config.service';
import { loadRuntimeEnv } from './env.loader';
import type { ValidatedEnv } from './env.schema';

@Global()
@Module({
  providers: [
    {
      provide: VALIDATED_ENV,
      useFactory: (): ValidatedEnv => loadRuntimeEnv(),
    },
    {
      provide: ConfigService,
      inject: [VALIDATED_ENV],
      useFactory: (env: ValidatedEnv) => new ConfigService(env),
    },
    AppConfigService,
  ],
  exports: [AppConfigService, ConfigService],
})
export class AppConfigModule {}
