import { Injectable, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import * as speakeasy from 'speakeasy';
import * as qrcode from 'qrcode';
import { UsersService } from '../users/users.service';

@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private jwtService: JwtService,
    private config: ConfigService,
  ) {}

  async validateUser(email: string, password: string) {
    const user = await this.usersService.findByEmail(email);
    if (!user) return null;

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return null;

    // Return user even if not approved/active — we give specific errors in login()
    return user;
  }

  async login(user: any) {
    if (!user.isActive) {
      throw new UnauthorizedException('Your account has been deactivated. Contact admin.');
    }
    if (!user.isApproved) {
      throw new ForbiddenException(
        'Your account is pending admin approval. You will be notified once approved.',
      );
    }

    const payload = {
      sub: user._id.toString(),
      email: user.email,
      role: user.role,
      isTwoFactorAuthenticated: !user.isTwoFactorEnabled,
    };

    return {
      accessToken: this.jwtService.sign(payload),
      requiresTwoFactor: user.isTwoFactorEnabled,
      user: this.usersService.sanitize(user),
    };
  }

  async verifyTwoFactor(userId: string, code: string) {
    const user = await this.usersService.findById(userId);
    if (!user || !user.twoFactorSecret) {
      throw new UnauthorizedException('2FA not configured');
    }

    const valid = speakeasy.totp.verify({
      secret: user.twoFactorSecret,
      encoding: 'base32',
      token: code,
      window: 1,
    });

    if (!valid) throw new UnauthorizedException('Invalid 2FA code');

    const payload = {
      sub: user._id.toString(),
      email: user.email,
      role: user.role,
      isTwoFactorAuthenticated: true,
    };

    return {
      accessToken: this.jwtService.sign(payload),
      user: this.usersService.sanitize(user),
    };
  }

  async generateTwoFactorSecret(userId: string) {
    const user = await this.usersService.findById(userId);
    if (!user) throw new UnauthorizedException();

    const secret = speakeasy.generateSecret({
      name: `${this.config.get('TOTP_ISSUER')} (${user.email})`,
      issuer: this.config.get('TOTP_ISSUER'),
    });

    await this.usersService.setTwoFactorSecret(userId, secret.base32);

    const otpauthUrl = speakeasy.otpauthURL({
      secret: secret.base32,
      label: user.email,
      issuer: this.config.get('TOTP_ISSUER') ?? 'JD-Explorer',
      encoding: 'base32',
    });

    const qrDataUrl = await qrcode.toDataURL(otpauthUrl);
    return { qrCode: qrDataUrl, secret: secret.base32 };
  }

  async enableTwoFactor(userId: string, code: string) {
    const user = await this.usersService.findById(userId);
    if (!user || !user.twoFactorSecret) {
      throw new ForbiddenException('Generate 2FA secret first');
    }

    const valid = speakeasy.totp.verify({
      secret: user.twoFactorSecret,
      encoding: 'base32',
      token: code,
      window: 1,
    });

    if (!valid) throw new UnauthorizedException('Invalid 2FA code');

    await this.usersService.enableTwoFactor(userId);
    return { message: '2FA enabled successfully' };
  }

  async disableTwoFactor(userId: string, code: string) {
    const user = await this.usersService.findById(userId);
    if (!user || !user.twoFactorSecret) {
      throw new ForbiddenException('2FA is not enabled');
    }

    const valid = speakeasy.totp.verify({
      secret: user.twoFactorSecret,
      encoding: 'base32',
      token: code,
      window: 1,
    });

    if (!valid) throw new UnauthorizedException('Invalid 2FA code');

    await this.usersService.disableTwoFactor(userId);
    return { message: '2FA disabled successfully' };
  }
}
