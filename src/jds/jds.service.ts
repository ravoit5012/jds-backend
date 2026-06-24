import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Jd, JdDocument } from './schemas/jd.schema';

export interface JdQuery {
  search?: string;
  orgType?: string;
  location?: string;
  department?: string;
  jobType?: string;
  minCtc?: number;
  maxCtc?: number;
  myCgpa?: number;
  backlogEligible?: boolean;
  hasTest?: boolean;
  mode?: string;
  year?: number;
  sortBy?: 'ctc' | 'cgpa' | 'company' | 'newest' | 'popular';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

// Regex patterns matched against jobProfile.title — order matters (more specific first)
const JOB_TYPE_PATTERNS: Record<string, string> = {
  SDE: 'software\\s*(engineer|developer|development)|\\bsde\\b|\\bswe\\b|backend\\s*(developer|engineer)|frontend\\s*(developer|engineer)|full.?stack\\s*(developer|engineer)?|android\\s*(developer|engineer)|ios\\s*(developer|engineer)|mobile\\s*(developer|engineer)|\\bweb\\s*developer|erp.*develop',
  Quant: '\\bquant(itative)?\\b|\\btrader\\b|\\btrading\\b|\\bib\\s*quant',
  Consulting: '\\bconsultant\\b|\\bconsulting\\b|mc\\s+delivery',
  'Data Science': 'data\\s*scien|\\bml\\s*(engineer|scientist|speciali)|machine\\s*learn|\\bartificial\\s*intelligen|\\bai\\s*(engineer|specialist|research)|deep\\s*learn|computer\\s*vision|natural\\s*language',
  Analytics: '\\banalyst\\b|\\banalytics\\b|decision\\s*science',
  Finance: '\\bfinance\\b|\\bfinancial\\s*analyst|investment\\s*(bank|analyst)|\\bportfolio\\b|asset\\s*manag',
  Product: 'product\\s*(manager|management|analyst)|program\\s*manager',
  Research: 'research\\s*(scientist|engineer|analyst|associate)|\\bscientist[-\\s–]|\\bscientist\\s*$|\\br&d\\b|senior.*researcher|junior.*researcher',
  'Core Engineering': 'design\\s*engineer|\\bembedded\\b|\\basic\\s*(design|engineer)|\\bvlsi\\b|printed\\s*circuit|\\bpropulsion\\b|\\bcomposites\\b|navigation.*engineer|navigation.*control|\\baerospace\\b|manufacturing\\s*engineer|process\\s*engineer|5g.*engineer|\\bmechatron|application\\s*engineer|innovation\\s*engineer|launch\\s*vehicle|\\bchemical\\s*engineer|\\bmechanical\\s*engineer|structural\\s*engineer|systems\\s*engineer',
  'Design / UX': 'ui\\/ux|\\bux\\s*(design|research|engineer)|user\\s*(experience|research|interface)|visual\\s*design|3d\\s*model|product\\s*design(er)?|creative|graphic',
  Trainee: 'management\\s*trainee|\\bget\\b|\\bgte\\b|graduate\\s*(engineer\\s*)?trainee|technical\\s*management\\s*trainee|future\\s*leader|graduate\\s*management\\s*trainee|mobility.*trainee',
};

@Injectable()
export class JdsService {
  constructor(@InjectModel(Jd.name) private jdModel: Model<JdDocument>) {}

  async findAll(query: JdQuery) {
    const {
      search, orgType, location, department, jobType,
      minCtc, maxCtc, myCgpa, backlogEligible, hasTest, mode, year,
      sortBy = 'newest', sortOrder = 'desc',
      page = 1, limit = 20,
    } = query;

    const filter: any = {};
    if (year) filter.year = year;

    if (search) filter.$text = { $search: search };
    if (orgType) filter['organisation.orgType'] = { $regex: orgType, $options: 'i' };
    if (location) filter['jobProfile.locations'] = { $elemMatch: { $regex: location, $options: 'i' } };
    if (department) filter['eligibility.departments'] = { $elemMatch: { $regex: department, $options: 'i' } };
    if (jobType && JOB_TYPE_PATTERNS[jobType]) {
      filter['jobProfile.title'] = { $regex: JOB_TYPE_PATTERNS[jobType], $options: 'i' };
    }
    if (minCtc) filter['salaryDetails.ctcValue'] = { ...filter['salaryDetails.ctcValue'], $gte: minCtc };
    if (maxCtc) filter['salaryDetails.ctcValue'] = { ...filter['salaryDetails.ctcValue'], $lte: maxCtc };
    if (myCgpa) {
      filter.$or = [
        { 'jobProfile.minCgpa': { $lte: myCgpa } },
        { 'jobProfile.minCgpa': { $exists: false } },
        { 'jobProfile.minCgpa': null },
      ];
    }
    if (backlogEligible !== undefined) filter['jobProfile.backlogEligible'] = backlogEligible;
    if (hasTest !== undefined) filter['selectionProcess.hasTest'] = hasTest;
    if (mode) filter['selectionProcess.mode'] = { $regex: mode, $options: 'i' };

    const sortMap: Record<string, any> = {
      ctc: { 'salaryDetails.ctcValue': sortOrder === 'asc' ? 1 : -1 },
      cgpa: { 'jobProfile.minCgpa': sortOrder === 'asc' ? 1 : -1 },
      company: { 'organisation.name': sortOrder === 'asc' ? 1 : -1 },
      newest: { createdAt: -1 },
      popular: { viewCount: -1 },
    };

    const sort = sortMap[sortBy] ?? { createdAt: -1 };
    const skip = (page - 1) * limit;

    const [jds, total, statsAgg] = await Promise.all([
      this.jdModel.find(filter).sort(sort).skip(skip).limit(limit).lean(),
      this.jdModel.countDocuments(filter),
      this.jdModel.aggregate([
        { $match: filter },
        {
          $group: {
            _id: null,
            avgCtc: {
              $avg: {
                $cond: [{ $gt: ['$salaryDetails.ctcValue', 0] }, '$salaryDetails.ctcValue', null],
              },
            },
            companies: { $addToSet: '$organisation.name' },
            totalMinHires: {
              $sum: { $cond: [{ $gt: ['$jobProfile.minHires', 0] }, '$jobProfile.minHires', 0] },
            },
            totalExpectedHires: {
              $sum: { $cond: [{ $gt: ['$jobProfile.expectedHires', 0] }, '$jobProfile.expectedHires', 0] },
            },
          },
        },
      ]),
    ]);

    const s = statsAgg[0];

    return {
      jds,
      pagination: { total, page, limit, pages: Math.ceil(total / limit) },
      stats: {
        totalJds: total,
        totalCompanies: s?.companies?.filter(Boolean).length ?? 0,
        averageCtc: s?.avgCtc ?? 0,
        totalMinHires: s?.totalMinHires ?? 0,
        totalExpectedHires: s?.totalExpectedHires ?? 0,
      },
    };
  }

  async findById(id: string): Promise<JdDocument> {
    const jd = await this.jdModel.findByIdAndUpdate(
      id,
      { $inc: { viewCount: 1 } },
      { new: true },
    );
    if (!jd) throw new NotFoundException('JD not found');
    return jd;
  }

  async getFilters(year?: number) {
    const baseFilter = year ? { year } : {};
    const [orgTypes, locations, departments, ctcStats] = await Promise.all([
      this.jdModel.distinct('organisation.orgType', baseFilter),
      this.jdModel.distinct('jobProfile.locations', baseFilter),
      this.jdModel.distinct('eligibility.departments', baseFilter),
      this.jdModel.aggregate([
        { $match: baseFilter },
        { $group: { _id: null, min: { $min: '$salaryDetails.ctcValue' }, max: { $max: '$salaryDetails.ctcValue' } } },
      ]),
    ]);

    return {
      orgTypes: orgTypes.filter(Boolean).sort(),
      locations: [...new Set((locations as string[]).flatMap(l => l ? [l.trim()] : []))].sort(),
      departments: departments.filter(Boolean).sort(),
      ctcRange: ctcStats[0] ?? { min: 0, max: 10000000 },
      jobTypes: Object.keys(JOB_TYPE_PATTERNS),
    };
  }

  async getStats() {
    const [total, companies, avgCtc, topPaying] = await Promise.all([
      this.jdModel.countDocuments(),
      this.jdModel.distinct('organisation.name').then(r => r.length),
      this.jdModel.aggregate([
        { $match: { 'salaryDetails.ctcValue': { $gt: 0 } } },
        { $group: { _id: null, avg: { $avg: '$salaryDetails.ctcValue' } } },
      ]),
      this.jdModel
        .find({ 'salaryDetails.ctcValue': { $gt: 0 } })
        .sort({ 'salaryDetails.ctcValue': -1 })
        .limit(5)
        .select('organisation.name jobProfile.title salaryDetails.ctcValue salaryDetails.ctcRaw')
        .lean(),
    ]);

    return {
      totalJds: total,
      totalCompanies: companies,
      averageCtc: avgCtc[0]?.avg ?? 0,
      topPayingJds: topPaying,
    };
  }

  async getYears() {
    const agg = await this.jdModel.aggregate([
      {
        $group: {
          _id: '$year',
          count: { $sum: 1 },
          companies: { $addToSet: '$organisation.name' },
          avgCtc: {
            $avg: {
              $cond: [{ $gt: ['$salaryDetails.ctcValue', 0] }, '$salaryDetails.ctcValue', null],
            },
          },
        },
      },
      { $sort: { _id: 1 } },
    ]);
    return agg.map(r => ({
      year: r._id,
      count: r.count,
      companies: r.companies.filter(Boolean).length,
      avgCtc: r.avgCtc ?? 0,
    }));
  }

  async upsertMany(jds: Partial<Jd>[]): Promise<void> {
    const ops = jds.map(jd => ({
      updateOne: {
        filter: { fileName: jd.fileName },
        update: { $set: jd },
        upsert: true,
      },
    }));
    await this.jdModel.bulkWrite(ops);
  }
}
