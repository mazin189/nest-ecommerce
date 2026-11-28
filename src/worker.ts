import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { loadSecrets } from './config/load-secrets';

async function bootstrap() {
  await loadSecrets()
  const { WorkerModule } = require('./queues/worker.module');
  const app = await NestFactory.createApplicationContext(WorkerModule);
  app.enableShutdownHooks();
  Logger.log('Worker started successfully');
}
bootstrap().catch((err) => {
  Logger.error('Error starting worker', err);
  process.exit(1);
});
