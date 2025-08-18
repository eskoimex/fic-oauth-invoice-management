import { Injectable, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import * as qs from 'qs';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuthService {
  private ficBase: string;
  private authUrl: string;
  private tokenUrl: string;
  private clientId: string;
  private clientSecret: string;
  private redirectPath: string;
  private scopes: string;

  constructor(
    private readonly cfg: ConfigService,
    private readonly http: HttpService,
    private readonly prisma: PrismaService,
  ) {
    this.ficBase = this.cfg.get<string>('FIC_API_BASE') || 'https://api-v2.fattureincloud.it';
    this.authUrl = this.cfg.get<string>('OAUTH_AUTH_URL') || `${this.ficBase}/oauth/authorize`;
    this.tokenUrl = this.cfg.get<string>('OAUTH_TOKEN_URL') || `${this.ficBase}/oauth/token`;
    this.clientId = this.cfg.get<string>('OAUTH_CLIENT_ID') || '';
    this.clientSecret = this.cfg.get<string>('OAUTH_CLIENT_SECRET') || '';
    this.redirectPath = this.cfg.get<string>('OAUTH_REDIRECT_PATH') || '/auth/callback';
    this.scopes = this.cfg.get<string>('OAUTH_SCOPES') || 'entity.received_documents:r,entity.issued_documents:r';
  }

  getRedirectUri(): string {
    const base = this.cfg.get<string>('BASE_URL') || 'http://localhost:3000';
    return `${base}${this.redirectPath}`;
  }

  buildAuthorizeUrl(companyId: string, state?: string): string {
    if (!companyId) throw new BadRequestException('company_id is required');
    const redirect_uri = this.getRedirectUri();
    const query = qs.stringify({
      response_type: 'code',
      client_id: this.clientId,
      redirect_uri,
      scope: this.scopes,
      state: state || `company:${companyId}`,
    }, { encode: true, arrayFormat: 'repeat' });
    return `${this.authUrl}?${query}`;
  }

  async exchangeCodeForToken(code: string, state?: string) {
    const redirect_uri = this.getRedirectUri();
    const payload = {
      grant_type: 'authorization_code',
      code,
      redirect_uri,
      client_id: this.clientId,
      client_secret: this.clientSecret,
    };
    const { data } = await firstValueFrom(
      this.http.post(this.tokenUrl, qs.stringify(payload), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      }),
    );
    // Expecting data to include: access_token, refresh_token, token_type, expires_in, scope
    const expiresAt = new Date(Date.now() + (data.expires_in * 1000) - (60 * 1000)); // minus 1 minute buffer

    // parse companyId from state if provided
    const companyId = state?.startsWith('company:') ? state.split(':')[1] : 'default';

    await this.prisma.token.upsert({
      where: { companyId },
      update: {
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        tokenType: data.token_type,
        scope: data.scope,
        expiresAt,
      },
      create: {
        companyId,
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        tokenType: data.token_type,
        scope: data.scope,
        expiresAt,
      },
    });

    return { companyId, ...data, redirect_uri };
  }

  async getValidAccessToken(companyId: string): Promise<string> {
    const token = await this.prisma.token.findUnique({ where: { companyId } });
    if (!token) throw new BadRequestException('No token found. Authorize first.');
    if (new Date(token.expiresAt) > new Date()) {
      return token.accessToken;
    }
    // refresh
    const payload = {
      grant_type: 'refresh_token',
      refresh_token: token.refreshToken,
      client_id: this.clientId,
      client_secret: this.clientSecret,
    };
    const { data } = await firstValueFrom(
      this.http.post(this.tokenUrl, qs.stringify(payload), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      }),
    );
    const expiresAt = new Date(Date.now() + (data.expires_in * 1000) - (60 * 1000));
    await this.prisma.token.update({
      where: { companyId },
      data: {
        accessToken: data.access_token,
        refreshToken: data.refresh_token ?? token.refreshToken,
        tokenType: data.token_type,
        scope: data.scope ?? token.scope,
        expiresAt,
      },
    });
    return data.access_token;
  }
}
