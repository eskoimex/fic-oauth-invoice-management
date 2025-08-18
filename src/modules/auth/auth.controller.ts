// import { Controller, Get, Query, Res } from '@nestjs/common';
// import { Response } from 'express';
// import { AuthService } from './auth.service';

// @Controller('auth')
// export class AuthController {
//   constructor(private readonly auth: AuthService) {}

//   // Start OAuth flow
//   @Get('login')
//   login(@Query('company_id') companyId: string, @Res() res: Response) {
//     const url = this.auth.buildAuthorizeUrl(companyId);
//     return res.redirect(url);
//   }

//   // Redirect URI
//   @Get('callback')
//   async callback(@Query('code') code: string, @Query('state') state: string) {
//     // Exchange code and persist tokens
//     return this.auth.exchangeCodeForToken(code, state);
//   }
// }
import { Controller, Get, Query, Res } from '@nestjs/common';
import { Response } from 'express';
import { AuthService } from './auth.service';
import { ApiTags, ApiOperation, ApiQuery, ApiResponse } from '@nestjs/swagger';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  // Start OAuth flow
  @Get('login')
  @ApiOperation({ summary: 'Start OAuth flow', description: 'Redirects the user to the OAuth provider login page.' })
  @ApiQuery({ name: 'company_id', required: true, type: String, description: 'The company identifier' })
  @ApiResponse({ status: 302, description: 'Redirects to the external OAuth provider' })
  login(@Query('company_id') companyId: string, @Res() res: Response) {
    const url = this.auth.buildAuthorizeUrl(companyId);
    return res.redirect(url);
  }

  // Redirect URI
  @Get('callback')
  @ApiOperation({ summary: 'OAuth callback', description: 'Handles the callback from the OAuth provider with authorization code and state.' })
  @ApiQuery({ name: 'code', required: true, type: String, description: 'Authorization code received from the OAuth provider' })
  @ApiQuery({ name: 'state', required: true, type: String, description: 'State parameter to validate request integrity' })
  @ApiResponse({ status: 200, description: 'Tokens successfully exchanged and persisted' })
  @ApiResponse({ status: 400, description: 'Invalid code or state' })
  async callback(@Query('code') code: string, @Query('state') state: string) {
    return this.auth.exchangeCodeForToken(code, state);
  }
}
