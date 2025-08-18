import { NestFactory } from '@nestjs/core';
import { AppModule } from './modules/app.module';
import { ConfigService } from '@nestjs/config';
import cookieParser from 'cookie-parser';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.use(cookieParser());
  const cfg = app.get(ConfigService);
  const port = parseInt(cfg.get<string>('PORT') || '3000', 10);
  //await app.listen(port);
  await app.listen(port, '0.0.0.0'); // ✅ required for Render

  const base = cfg.get<string>('BASE_URL') || `http://localhost:${port}`;
  // eslint-disable-next-line no-console
  // console.log(`Server running on ${base}`);
  console.log(`🚀 App running on port ${base}`);
}
bootstrap();
