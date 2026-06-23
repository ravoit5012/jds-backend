import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  handleRequest(err: any, user: any) {
    if (err || !user) throw new UnauthorizedException('Authentication required');
    if (user.isTwoFactorAuthenticated === false) {
      throw new UnauthorizedException('2FA verification required');
    }
    return user;
  }
}
