// // import { Controller, Get, Query, Res } from '@nestjs/common';
// // import { Response } from 'express';
// // import { AuthService } from './auth.service';

// // @Controller('auth')
// // export class AuthController {
// //   constructor(private readonly auth: AuthService) {}

// //   // Start OAuth flow
// //   @Get('login')
// //   login(@Query('company_id') companyId: string, @Res() res: Response) {
// //     const url = this.auth.buildAuthorizeUrl(companyId);
// //     return res.redirect(url);
// //   }

// //   // Redirect URI
// //   @Get('callback')
// //   async callback(@Query('code') code: string, @Query('state') state: string) {
// //     // Exchange code and persist tokens
// //     return this.auth.exchangeCodeForToken(code, state);
// //   }
// // }
import { BadRequestException, Controller, Get, Query, Res, UseGuards, Request } from '@nestjs/common';
import { Response } from 'express';
import { AuthService } from './auth.service';
import { ApiTags, ApiOperation, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { JwtAuthGuard } from '../jwt-auth/jwt-auth.guard';
import { FattureTokenGuard } from './fatture-token.guard';
import { HttpService } from '@nestjs/axios';
import { CurrentUser } from '../jwt-auth/current-user.decorator';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService, private readonly httpService: HttpService) {}

  // Start OAuth flow
  //  @UseGuards(JwtAuthGuard)
  @Get('login')
  @ApiOperation({ summary: 'Start OAuth flow', description: 'Redirects the user to the OAuth provider login page.' })
//  @ApiQuery({ name: 'company_id', required: true, type: String, description: 'The company identifier' })
  @ApiResponse({ status: 302, description: 'Redirects to the external OAuth provider' })
  // login(@Query('company_id') companyId: string, @Res() res: Response) {
  //   const url = this.auth.buildAuthorizeUrl(companyId);
  login(@Res() res: Response, @Request() req: any) {
     // In a real app, generate a CSRF token and/or encode the logged-in user's ID
     
    const state = 'demoUserId'; // replace with your auth/session user id
    const url = this.authService.getAuthUrl(state);
    return res.redirect(url);
}

  // login(@CurrentUser() user: any, @Res() res: Response) {
  //   const userId = user.sub as string;
  //   const url = this.authService.getAuthUrl(userId);
  //   return res.redirect(url);
  // }

  // // Redirect URI
  // @Get('callback')
  // @ApiOperation({ summary: 'OAuth callback', description: 'Handles the callback from the OAuth provider with authorization code and state.' })
  // @ApiQuery({ name: 'code', required: true, type: String, description: 'Authorization code received from the OAuth provider' })
  // @ApiQuery({ name: 'state', required: true, type: String, description: 'State parameter to validate request integrity' })
  // @ApiResponse({ status: 200, description: 'Tokens successfully exchanged and persisted' })
  // @ApiResponse({ status: 400, description: 'Invalid code or state' })
  // async callback(@Query('code') code: string, @Query('state') state: string) {
  //    if (!code) {
  //   throw new BadRequestException('Missing code in callback');
  // }
  // console.log('Callback received with code:', code, 'and state:', state);
  //   return this.authService.exchangeCodeForToken(code, state);
  // }


@Get('callback')
  @ApiOperation({ summary: 'OAuth callback', description: 'Handles the callback from the OAuth provider with authorization code and state.' })
  @ApiQuery({ name: 'code', required: true, type: String, description: 'Authorization code received from the OAuth provider' })
  @ApiQuery({ name: 'state', required: true, type: String, description: 'State parameter to validate request integrity' })
  @ApiResponse({ status: 200, description: 'Tokens successfully exchanged and persisted' })
  @ApiResponse({ status: 400, description: 'Invalid code or state' })
  async callback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Res() res: Response
  ) {
    try {
      const tokenData = await this.authService.exchangeCodeForToken(code);
      const userId = state; // retrieve your real user from state/JWT/session
      await this.authService.saveToken(userId, tokenData);
      return res.json({ message: 'Token saved successfully', expires_in: tokenData.expires_in });
    } catch (err: any) {
      console.error(err?.response?.data || err.message);
      return res.status(400).json({ error: 'Failed to get token', details: err?.response?.data || err.message });
    }
  }


  // @Get('me')
  // @UseGuards(JwtAuthGuard, FattureTokenGuard)
  // async getUserInfo(@Request() req: any) {
  //   const token = req.fattureToken as string;
  //   const resp = await this.httpService.axiosRef.get('https://api-v2.fattureincloud.it/user/info', {
  //     headers: { Authorization: `Bearer ${token}` }
  //   });
  //   return resp.data;
  // }


  
  @Get('me')
  @UseGuards(FattureTokenGuard)
    async me(@Request() req: any) {
      const token = req.fattureToken as string;
        return this.authService.getUserInfo(token);

    }


  @Get('companies')
  @UseGuards(FattureTokenGuard)
    async getCompanies(@Request() req: any) {
      const token = req.fattureToken as string;
        return this.authService.getCompanies(token);

    }
  
  }

  // @UseGuards(JwtAuthGuard)
  // @Get('me')
  // async me(@CurrentUser() user: any) {
  //   return this.authService.getMe(user.sub);
  // }






// // async callback(@Query('code') rawCode: string, @Query('state') state: string) {
// //   if (!rawCode) {
// //     throw new BadRequestException('Missing code in callback');
// //   }

// //   const code = decodeURIComponent(rawCode); // ✅ make sure it's decoded properly
// //   console.log('Callback received with code:', code, 'and state:', state);

// //   return this.auth.exchangeCodeForToken(code, state);
// // }

// // @Get('callback')
// // async callback(@Query('code') rawCode: string, @Query('state') state: string) {
// //   if (!rawCode) {
// //     throw new BadRequestException('Missing code in callback');
// //   }

// //   const decoded = decodeURIComponent(rawCode);
// //   const code = decoded.startsWith('c/') ? decoded.slice(2) : decoded;

// //   console.log('Callback received with rawCode:', rawCode);
// //   console.log('Decoded code:', decoded);
// //   console.log('Stripped code (final):', code);

// //   return this.auth.exchangeCodeForToken(code, state);
// // }

// // @Get('callback')
// // async callback(@Query('code') rawCode: string, @Query('state') state: string) {
// //   if (!rawCode) {
// //     throw new BadRequestException('Missing code in callback');
// }//   }

// //   const code = decodeURIComponent(rawCode);

// //   console.log('Callback received with rawCode:', rawCode);
// //   console.log('Final code sent to exchange:', code);

// //   return this.auth.exchangeCodeForToken(code, state);
// // }


//   @Get('callback')
//   async callback(
//     @Query('code') code: string,
//     @Query('state') state: string,
//     @Res() res: Response
//   ) {
//     if (!code) {
//       return res.status(400).send('Missing authorization code');
//     }

//     //try {
//       const tokenData = await this.auth.exchangeCodeForToken(code, state);
      
//     //   // Redirect to a success page or your application
//     //   return res.redirect(`http://localhost:3000/auth/success?access_token=${tokenData.access_token}`);
//     // } catch (error) {
//     //   console.error('Auth callback error:', error);
//     //   return res.redirect(`http://localhost:3000/auth/error?message=${encodeURIComponent(error.message)}`);
//     // }
//   }


// }
// import { Controller, Get } from '@nestjs/common';
// import { AuthService } from './auth.service';

// @Controller('auth')
// export class AuthController {
//   constructor(private readonly ficService: AuthService) {}

//   @Get('clients')
//   async getClients() {
//     return this.ficService.getClients();
//   }

//   @Get('invoices')
//   async getInvoices() {
//     return this.ficService.getInvoices();
//   }
// }
