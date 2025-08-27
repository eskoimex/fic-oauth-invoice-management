import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { HttpModule } from '@nestjs/axios';
import { FattureCronService } from './fatture-cron.service';
import { FattureTokenGuard } from './fatture-token.guard';
import { PrismaService } from '../prisma/prisma.service';

@Module({
  imports: [HttpModule],
  controllers: [AuthController],
  providers: [AuthService, FattureCronService, FattureTokenGuard, PrismaService],
  exports: [AuthService, FattureTokenGuard]
})
export class AuthModule {}
