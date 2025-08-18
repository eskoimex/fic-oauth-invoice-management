import { Controller, Get, Query, Res } from '@nestjs/common';
import { Response } from 'express';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  // Start OAuth flow
  @Get('login')
  login(@Query('company_id') companyId: string, @Res() res: Response) {
    const url = this.auth.buildAuthorizeUrl(companyId);
    return res.redirect(url);
  }

  // Redirect URI
  @Get('callback')
  async callback(@Query('code') code: string, @Query('state') state: string) {
    // Exchange code and persist tokens
    return this.auth.exchangeCodeForToken(code, state);
  }
}
