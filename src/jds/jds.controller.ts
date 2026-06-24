import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { JdsService } from './jds.service';
import type { JdQuery } from './jds.service';

@Controller('jds')
@UseGuards(JwtAuthGuard)
export class JdsController {
  constructor(private readonly jdsService: JdsService) {}

  @Get()
  findAll(@Query() query: JdQuery) {
    return this.jdsService.findAll({
      ...query,
      page: query.page ? Number(query.page) : 1,
      limit: query.limit ? Math.min(Number(query.limit), 100) : 20,
      jobType: query.jobType,
      minCtc: query.minCtc ? Number(query.minCtc) : undefined,
      maxCtc: query.maxCtc ? Number(query.maxCtc) : undefined,
      myCgpa: query.myCgpa ? Number(query.myCgpa) : undefined,
      year: query.year ? Number(query.year) : undefined,
      backlogEligible: query.backlogEligible !== undefined ? query.backlogEligible === (true as any) || query.backlogEligible === ('true' as any) : undefined,
    });
  }

  @Get('years')
  getYears() {
    return this.jdsService.getYears();
  }

  @Get('stats')
  getStats() {
    return this.jdsService.getStats();
  }

  @Get('filters')
  getFilters(@Query('year') year?: string) {
    return this.jdsService.getFilters(year ? Number(year) : undefined);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.jdsService.findById(id);
  }
}
