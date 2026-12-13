import './telemetry';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { configureApp } from './bootstrap/configure-app';
import { buildOpenApiDocument } from './bootstrap/openapi';
import { loadConfig } from './config/config.service';

async function bootstrap(): Promise<void> {
  const config = loadConfig();
  const app = await NestFactory.create(AppModule.forRoot({ config }), { bufferLogs: true, rawBody: true });
  configureApp(app);
  if (config.NODE_ENV === 'development') {
    SwaggerModule.setup('docs', app, buildOpenApiDocument(app));
  }
  await app.listen(config.PORT);
}

void bootstrap();
