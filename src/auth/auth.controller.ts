import {
  Controller, Post, Get, Body, Request, UseGuards, HttpCode, HttpStatus,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { Jwt2faGuard } from './guards/jwt-2fa.guard';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { CreateUserDto } from '../users/dto/create-user.dto';
import { TwoFactorDto } from './dto/auth.dto';

@Controller('auth')
export class AuthController {
  constructor(
    private authService: AuthService,
    private usersService: UsersService,
  ) {}

  @Post('register')
  async register(@Body() dto: CreateUserDto) {
    const user = await this.usersService.create(dto);
    return this.usersService.sanitize(user);
  }

  @Post('login')
  @UseGuards(AuthGuard('local'))
  @HttpCode(HttpStatus.OK)
  async login(@Request() req: any) {
    return this.authService.login(req.user);
  }

  @Post('2fa/verify')
  @UseGuards(Jwt2faGuard)
  @HttpCode(HttpStatus.OK)
  async verifyTwoFactor(@Request() req: any, @Body() dto: TwoFactorDto) {
    return this.authService.verifyTwoFactor(req.user.userId, dto.code);
  }

  @Get('2fa/setup')
  @UseGuards(JwtAuthGuard)
  async setupTwoFactor(@Request() req: any) {
    return this.authService.generateTwoFactorSecret(req.user.userId);
  }

  @Post('2fa/enable')
  @UseGuards(JwtAuthGuard)
  async enableTwoFactor(@Request() req: any, @Body() dto: TwoFactorDto) {
    return this.authService.enableTwoFactor(req.user.userId, dto.code);
  }

  @Post('2fa/disable')
  @UseGuards(JwtAuthGuard)
  async disableTwoFactor(@Request() req: any, @Body() dto: TwoFactorDto) {
    return this.authService.disableTwoFactor(req.user.userId, dto.code);
  }
}
