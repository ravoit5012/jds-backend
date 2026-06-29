import { Controller, Get, Post, Param, Query, UseGuards, Request } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { LeetcodeService } from './leetcode.service';

@Controller('leetcode')
@UseGuards(JwtAuthGuard)
export class LeetcodeController {
  constructor(private readonly leetcodeService: LeetcodeService) {}

  @Get('companies')
  getCompanies() {
    return this.leetcodeService.getCompanies();
  }

  @Get('my-stats')
  getStats(@Request() req: any) {
    return this.leetcodeService.getStats(req.user.userId);
  }

  @Get('problems')
  listProblems(@Query() query: any, @Request() req: any) {
    return this.leetcodeService.listProblems({
      company: query.company || undefined,
      difficulty: query.difficulty || undefined,
      search: query.search || undefined,
      status: query.status || undefined,
      page: query.page ? Number(query.page) : 1,
      limit: query.limit ? Number(query.limit) : 50,
      userId: req.user.userId,
    });
  }

  @Post('problems/:slug/attempt')
  markAttempted(@Param('slug') slug: string, @Request() req: any) {
    return this.leetcodeService.markAttempted(req.user.userId, slug);
  }

  @Post('problems/:slug/toggle-solve')
  toggleSolve(@Param('slug') slug: string, @Request() req: any) {
    return this.leetcodeService.toggleSolved(req.user.userId, slug);
  }
}
