import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { AuthService } from './auth.service';

@Injectable()
export class FattureTokenGuard implements CanActivate {
  constructor(private readonly fattureAuthService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    // Replace with your real authenticated user id
    const userId: string = request.user?.id || 'demoUserId';

    const accessToken = await this.fattureAuthService.getValidAccessToken(userId);
    request.fattureToken = accessToken;
    return true;
  }
}
