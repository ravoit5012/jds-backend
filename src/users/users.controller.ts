import { Controller, Get, Patch, Param, UseGuards, Request, Post } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from './schemas/user.schema';
import { UsersService } from './users.service';

@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  async getProfile(@Request() req: any) {
    const user = await this.usersService.findById(req.user.userId);
    return this.usersService.sanitize(user!);
  }

  @Get('saved-jds')
  async getSavedJds(@Request() req: any) {
    return this.usersService.getSavedJds(req.user.userId);
  }

  @Post('saved-jds/:jdId')
  async toggleSavedJd(@Request() req: any, @Param('jdId') jdId: string) {
    return this.usersService.toggleSavedJd(req.user.userId, jdId);
  }

  // ── Admin-only routes ─────────────────────────────────────────────────────

  @Get()
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async getAllUsers() {
    return this.usersService.getAllUsers();
  }

  @Patch(':id/approve')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async approveUser(@Param('id') id: string) {
    return this.usersService.approveUser(id);
  }

  @Patch(':id/reject')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async rejectUser(@Param('id') id: string) {
    return this.usersService.rejectUser(id);
  }

  @Patch(':id/toggle-active')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async toggleUserActive(@Param('id') id: string) {
    const user = await this.usersService.toggleUserActive(id);
    return this.usersService.sanitize(user);
  }
}
