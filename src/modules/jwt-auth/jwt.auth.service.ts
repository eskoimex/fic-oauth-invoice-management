import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

@Injectable()
export class JwtAuthService {
  constructor(private readonly jwtService: JwtService) {}

  // helper: sign a JWT for a user (for testing)
  signToken(user: { id: string; email?: string }) {
    return this.jwtService.sign({ sub: user.id, email: user.email });
  }
}
