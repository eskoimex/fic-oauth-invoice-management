import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

@Injectable()
export class FattureCronService {
  private readonly logger = new Logger(FattureCronService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly fattureAuthService: AuthService,
  ) {}

  // Refresh tokens that will expire within the next 10 minutes
  @Cron(CronExpression.EVERY_HOUR)
  async refreshExpiringTokens() {
    this.logger.log('Checking for expiring Fatture tokens...');
    const now = new Date();
    const soon = new Date(now.getTime() + 10 * 60 * 1000);

    const expiring = await this.prisma.token.findMany({
      where: { expiresAt: { lte: soon } },
    });

    for (const t of expiring) {
      try {
        this.logger.log(`Refreshing token for user ${t.userId}`);
        await this.fattureAuthService.refreshToken(t.userId, t.refreshToken);
      } catch (err: any) {
        this.logger.error(`Failed to refresh token for ${t.userId}: ${err?.message}`);
      }
    }
  }
}
