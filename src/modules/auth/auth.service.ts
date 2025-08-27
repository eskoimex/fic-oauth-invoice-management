import { Injectable, BadRequestException, HttpException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import * as qs from 'qs';
import { PrismaService } from '../prisma/prisma.service';
import axios from 'axios';

@Injectable()
export class AuthService {
  private ficBase: string;
  private authUrl: string;
  private tokenUrl: string;
  private clientId: string;
  private clientSecret: string;
  private redirectPath: string;
  private redirectUri: string;
  private scopes: string;

  constructor(
    private readonly cfg: ConfigService,
    private readonly http: HttpService,
    private readonly prisma: PrismaService,
  ) {
    this.ficBase = this.cfg.get<string>('FIC_API_BASE') || 'https://api-v2.fattureincloud.it';
    this.authUrl = this.cfg.get<string>('OAUTH_AUTH_URL') || `${this.ficBase}/oauth/authorize`;
    this.tokenUrl = this.cfg.get<string>('OAUTH_TOKEN_URL') || `${this.ficBase}/oauth/token`;
    this.clientId = this.cfg.get<string>('OAUTH_CLIENT_ID');
    this.clientSecret = this.cfg.get<string>('OAUTH_CLIENT_SECRET');
    this.redirectPath = this.cfg.get<string>('OAUTH_REDIRECT_PATH');
    this.redirectUri = this.cfg.get<string>('OAUTH_REDIRECT_URI');
    this.scopes = this.cfg.get<string>('OAUTH_SCOPES') || 'entity.clients:r entity.issued_documents:r';
  }


  getAuthUrl(state: string) {
    const baseUrl = this.authUrl; //'https://api-v2.fattureincloud.it/oauth/authorize';
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: this.clientId,
      redirect_uri: this.redirectUri,
      scope: this.scopes,
      state,
    });
    return `${baseUrl}?${params.toString()}`;
  }

  
  async exchangeCodeForToken(code: string) {
    const url = this.tokenUrl; //'https://api-v2.fattureincloud.it/oauth/token';

    const response = await this.http.axiosRef.post(url, {
      grant_type: "authorization_code",
      code,
      client_id: this.clientId,
      client_secret: this.clientSecret,
      redirect_uri: this.redirectUri,
    });

    return response.data as {
      access_token: string;
      refresh_token: string;
      expires_in: number;
      token_type: string;
      scope: string;
    };
  }

  async saveToken(userId: string, tokenData: { access_token: string; refresh_token: string; expires_in: number; }) {
    const expiresAt = new Date(Date.now() + tokenData.expires_in * 1000);
    return this.prisma.token.upsert({
      where: { userId },
      update: {
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token,
        expiresAt,
      },
      create: {
        userId,
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token,
        expiresAt,
      },
    });
  }

  async refreshToken(userId: string, refreshToken: string) {
    const url = this.authUrl; //'https://api-v2.fattureincloud.it/oauth/token';

    const response = await this.http.axiosRef.post(url, {
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: this.clientId,
      client_secret: this.clientSecret,
    });

    const tokenData = response.data as {
      access_token: string;
      refresh_token: string;
      expires_in: number;
      token_type: string;
      scope: string;
    };

    await this.saveToken(userId, tokenData);
    return tokenData.access_token;
  }

  async getValidAccessToken(userId: string): Promise<string> {
    const token = await this.prisma.token.findUnique({ where: { userId } });
    if (!token) throw new Error('No token found for user');

    const isExpired = new Date() >= token.expiresAt;
    if (isExpired) {
      return this.refreshToken(userId, token.refreshToken);
    }
    return token.accessToken;
  }


  async getUserInfo(token: string) {
    const resp = await this.http.axiosRef.get('https://api-v2.fattureincloud.it/user/info', {
      headers: { Authorization: `Bearer ${token}` }
    });
    return resp.data;
}


   async getCompanies(accessToken: string) {
     const url = 'https://api-v2.fattureincloud.it/user/companies';

    // const response = await firstValueFrom(
    //   this.http.get(url, {
    //     headers: { Authorization: `Bearer ${accessToken}` },
    //   }),
    // );

    // return response.data.data;
     const resp = await this.http.axiosRef.get(url, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    return resp.data;
  }

}

///////////////////////////////////////


//     buildAuthorizeUrl(): string {    
//     const redirect_uri = this.getRedirectUri();
//     const query = qs.stringify({
//       response_type: 'code',
//       client_id: this.clientId,
//       redirect_uri,
//       scope: this.scopes,
//       state: 'state', // Example state, can be customized
//     }, { encode: true, arrayFormat: 'repeat' });
//     return `${this.authUrl}?${query}`;
//   }

//   async exchangeCodeForTokenbk(code: string, state?: string) {
//     const redirect_uri = this.getRedirectUri();
//     const payload = {
//       grant_type: 'authorization_code',
//       code,
//       redirect_uri,
//       client_id: this.clientId,
//       client_secret: this.clientSecret,
//     };
//         try {

//     const { data } = await firstValueFrom(
//       this.http.post(this.tokenUrl, qs.stringify(payload), {
//         headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
//       }),
//     );
//     // Expecting data to include: access_token, refresh_token, token_type, expires_in, scope
//     const expiresAt = new Date(Date.now() + (data.expires_in * 1000) - (60 * 1000)); // minus 1 minute buffer

//     // parse companyId from state if provided
//     const companyId = state?.startsWith('company:') ? state.split(':')[1] : 'default';

//     await this.prisma.token.upsert({
//       where: { companyId },
//       update: {
//         accessToken: data.access_token,
//         refreshToken: data.refresh_token,
//         tokenType: data.token_type,
//         scope: data.scope,
//         expiresAt,
//       },
//       create: {
//         companyId,
//         accessToken: data.access_token,
//         refreshToken: data.refresh_token,
//         tokenType: data.token_type,
//         scope: data.scope,
//         expiresAt,
//       },
//     });

//     return { companyId, ...data, redirect_uri };
//     } catch (err) {
//   console.error('Token exchange error:', err.response?.data || err.message);
//   throw err;
// }
//   }


// async exchangeCodeForTokenWk(code: string, state?: string) {
//   const redirect_uri = this.getRedirectUri();
//   const payload = {
//     grant_type: "authorization_code",
//     code,
//     client_id: "Kuiqh0Fh6oeLKDwo12hnGuuHoXXMLwe9",
//     client_secret:"ZYbW7ml1lreSQa02ZflkBcQszrYQwBiucUIISCP8lavNvMMXcxf03Etrx4rvR79w",
//     redirect_uri: "http://localhost:3000/auth/callback",
//   };

//   try {
//     const { data } = await firstValueFrom(
//       this.http.post(this.tokenUrl, qs.stringify(payload), {
//         headers: {
//           'Content-Type': 'application/x-www-form-urlencoded',
//         },
//       }),
//     );

//     const expiresAt = new Date(Date.now() + (data.expires_in * 1000) - (60 * 1000));

//     const companyId = state?.startsWith('company:') ? state.split(':')[1] : 'default';

//     await this.prisma.token.upsert({
//       where: { companyId },
//       update: {
//         accessToken: data.access_token,
//         refreshToken: data.refresh_token,
//         tokenType: data.token_type,
//         scope: data.scope,
//         expiresAt,
//       },
//       create: {
//         companyId,
//         accessToken: data.access_token,
//         refreshToken: data.refresh_token,
//         tokenType: data.token_type,
//         scope: data.scope,
//         expiresAt,
//       },
//     });

//     return { companyId, ...data, redirect_uri };
//   } catch (err: any) {
//     console.error('Token exchange error:', {
//       status: err.response?.status,
//       data: err.response?.data,
//       headers: err.response?.headers,
//     });

//     throw new BadRequestException(
//       err.response?.data?.error_description || 'Failed to exchange code for token',
//     );
//   }
// }

//  async exchangeCodeForTokenwkkkk(code: string, state: string) {

//     const clientId = "Kuiqh0Fh6oeLKDwo12hnGuuHoXXMLwe9";
//      const clientSecret = "ZYbW7ml1lreSQa02ZflkBcQszrYQwBiucUIISCP8lavNvMMXcxf03Etrx4rvR79w";
//     const redirectUri ="http://localhost:3000/auth/callback";

//     if (!clientId || !clientSecret) {
//       throw new BadRequestException('Missing client credentials');
//     }

//     // Correct Basic Auth format
//     const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

//     try {
//       const response = await firstValueFrom(
//         this.http.post(
//           'https://api-v2.fattureincloud.it/oauth/token',
//           new URLSearchParams({
//             grant_type: 'authorization_code',
//             code,
//             redirect_uri: redirectUri,
//           }),
//           {
//             headers: {
//               'Authorization': `Basic ${basicAuth}`,
//               'Content-Type': 'application/x-www-form-urlencoded',
//             },
//           },
//         ),
//       );

//       return response.data;
//     } catch (err) {
//       console.error('Token exchange failed:', err.response?.data || err.message);
//       throw new BadRequestException(err.response?.data || 'Token exchange failed');
//     }
//   }


//   async exchangeCodeForToken(code: string, state: string) {
//   const clientId = "Kuiqh0Fh6oeLKDwo12hnGuuHoXXMLwe9";;
//   const clientSecret = "ZYbW7ml1lreSQa02ZflkBcQszrYQwBiucUIISCP8lavNvMMXcxf03Etrx4rvR79w";
//   const redirectUri = "http://localhost:3000/auth/callback";

//   const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

//   try {
//     const response = await this.http.post(
//       'https://api-v2.fattureincloud.it/oauth/token',
//       new URLSearchParams({
//         grant_type: 'authorization_code',
//         code,
//         redirect_uri: redirectUri,
//       }).toString(),
//       {
//         headers: {
//           'Content-Type': 'application/x-www-form-urlencoded',
//           'Authorization': `Basic ${basicAuth}`, // ✅ Required
//         },
//       },
//     ).toPromise();

//     return response.data;
//   } catch (error) {
//     console.error('Error exchanging code for token:', error.response?.data || error.message);
//     throw new UnauthorizedException('Token exchange failed');
//   }
// }


//   async getValidAccessToken(companyId: string): Promise<string> {
//     const token = await this.prisma.token.findUnique({ where: { companyId } });
//     if (!token) throw new BadRequestException('No token found. Authorize first.');
//     if (new Date(token.expiresAt) > new Date()) {
//       return token.accessToken;
//     }
//     // refresh
//     const payload = {
//       grant_type: 'refresh_token',
//       refresh_token: token.refreshToken,
//       client_id: this.clientId,
//       client_secret: this.clientSecret,
//     };
//     const { data } = await firstValueFrom(
//       this.http.post(this.tokenUrl, qs.stringify(payload), {
//         headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
//       }),
//     );
//     const expiresAt = new Date(Date.now() + (data.expires_in * 1000) - (60 * 1000));
//     await this.prisma.token.update({
//       where: { companyId },
//       data: {
//         accessToken: data.access_token,
//         refreshToken: data.refresh_token ?? token.refreshToken,
//         tokenType: data.token_type,
//         scope: data.scope ?? token.scope,
//         expiresAt,
//       },
//     });
//     return data.access_token;
//   }
// }
// import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
// import { HttpService } from '@nestjs/axios';
// import { ConfigService } from '@nestjs/config';
// import { firstValueFrom } from 'rxjs';

// @Injectable()
// export class AuthService {
//   private readonly baseUrl = 'https://api-v2.fattureincloud.it';
//   private readonly token: string;
//   private readonly companyId: string;

//   constructor(
//     private readonly http: HttpService,
//     private readonly config: ConfigService,
//   ) {
//     this.token = this.config.get<string>('FIC_API_TOKEN');
//     this.companyId = this.config.get<string>('FIC_COMPANY_ID');
//   }

//   private getHeaders() {
//     if (!this.token || !this.companyId) {
//       throw new HttpException(
//         'Missing FIC_API_TOKEN or FIC_COMPANY_ID',
//         HttpStatus.INTERNAL_SERVER_ERROR,
//       );
//     }
//     return {
//       Authorization: `Bearer ${this.token}`,
//       'Company-Id': this.companyId,
//       'Content-Type': 'application/json',
//     };
//   }

//   // ✅ Example: Fetch clients
//   async getClients() {
//     const url = `${this.baseUrl}/c/${this.companyId}/entities/clients`;
//     const response = await firstValueFrom(
//       this.http.get(url, { headers: this.getHeaders() }),
//     );
//     return response.data;
//   }

//   // ✅ Example: Fetch invoices
//   async getInvoices() {
//     const url = `${this.baseUrl}/c/${this.companyId}/issued_documents/invoices`;
//     const response = await firstValueFrom(
//       this.http.get(url, { headers: this.getHeaders() }),
//     );
//     return response.data;
//   }
// }
