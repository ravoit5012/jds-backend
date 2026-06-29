import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { LeetcodeProblem, LeetcodeProblemDocument } from './schemas/leetcode.schema';
import { User, UserDocument } from '../users/schemas/user.schema';

@Injectable()
export class LeetcodeService {
  constructor(
    @InjectModel(LeetcodeProblem.name) private problemModel: Model<LeetcodeProblemDocument>,
    @InjectModel(User.name) private userModel: Model<UserDocument>,
  ) {}

  async getCompanies(): Promise<string[]> {
    const companies = await this.problemModel.distinct('companies');
    return (companies as string[]).sort();
  }

  async listProblems(query: {
    company?: string;
    difficulty?: string;
    search?: string;
    status?: string;
    page?: number;
    limit?: number;
    userId?: string;
  }) {
    const { company, difficulty, search, status, page = 1, limit = 50, userId } = query;

    const filter: Record<string, any> = {};
    if (difficulty) filter.difficulty = difficulty;
    if (company) filter.companies = company;
    if (search) filter.$text = { $search: search };

    let userAttempted: string[] = [];
    let userSolved: string[] = [];
    if (userId) {
      const user = await this.userModel.findById(userId).select('leetcodeAttempted leetcodeSolved');
      userAttempted = user?.leetcodeAttempted ?? [];
      userSolved = user?.leetcodeSolved ?? [];
    }

    // Status filter is applied post-fetch if userId present
    let problems: LeetcodeProblemDocument[];
    let total: number;

    if (status && userId && status !== 'all') {
      // Need to filter by user progress — apply in memory after fetching matching slugs
      const slugSet = status === 'solved'
        ? new Set(userSolved)
        : status === 'attempted'
          ? new Set(userAttempted.filter(s => !userSolved.includes(s)))
          : new Set([...userAttempted, ...userSolved].filter(s =>
              status === 'todo' ? !userAttempted.includes(s) && !userSolved.includes(s) : true
            ));

      if (status === 'todo') {
        // Problems NOT in attempted or solved
        filter.slug = { $nin: [...userAttempted, ...userSolved] };
      } else {
        filter.slug = { $in: [...slugSet] };
      }
    }

    [problems, total] = await Promise.all([
      this.problemModel.find(filter)
        .sort({ totalOccurrences: -1, name: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.problemModel.countDocuments(filter),
    ]);

    const problemsWithStatus = problems.map(p => ({
      ...p,
      attempted: userAttempted.includes(p.slug),
      solved: userSolved.includes(p.slug),
    }));

    return {
      problems: problemsWithStatus,
      pagination: {
        total,
        page,
        pages: Math.ceil(total / limit),
        limit,
      },
    };
  }

  async getStats(userId: string) {
    const user = await this.userModel.findById(userId).select('leetcodeAttempted leetcodeSolved');
    const attempted = user?.leetcodeAttempted ?? [];
    const solved = user?.leetcodeSolved ?? [];

    const [totalCount, byDifficulty] = await Promise.all([
      this.problemModel.countDocuments(),
      this.problemModel.aggregate([
        { $group: { _id: '$difficulty', count: { $sum: 1 } } },
      ]),
    ]);

    const diffMap: Record<string, number> = {};
    for (const d of byDifficulty) diffMap[d._id] = d.count;

    // Per-difficulty solved/attempted counts
    const solvedProblems = solved.length
      ? await this.problemModel.find({ slug: { $in: solved } }).select('difficulty').lean()
      : [];
    const attemptedProblems = attempted.length
      ? await this.problemModel.find({ slug: { $in: attempted } }).select('difficulty').lean()
      : [];

    const solvedByDiff: Record<string, number> = {};
    const attemptedByDiff: Record<string, number> = {};
    for (const p of solvedProblems) solvedByDiff[p.difficulty] = (solvedByDiff[p.difficulty] ?? 0) + 1;
    for (const p of attemptedProblems) attemptedByDiff[p.difficulty] = (attemptedByDiff[p.difficulty] ?? 0) + 1;

    return {
      total: totalCount,
      totalByDifficulty: diffMap,
      attempted: attempted.length,
      solved: solved.length,
      solvedByDifficulty: solvedByDiff,
      attemptedByDifficulty: attemptedByDiff,
    };
  }

  async markAttempted(userId: string, slug: string): Promise<void> {
    await this.userModel.updateOne(
      { _id: userId, leetcodeAttempted: { $ne: slug } },
      { $push: { leetcodeAttempted: slug } },
    );
  }

  async toggleSolved(userId: string, slug: string): Promise<{ solved: boolean }> {
    const user = await this.userModel.findById(userId).select('leetcodeSolved leetcodeAttempted');
    if (!user) throw new Error('User not found');

    const solved = user.leetcodeSolved ?? [];
    const isSolved = solved.includes(slug);

    if (isSolved) {
      await this.userModel.updateOne({ _id: userId }, { $pull: { leetcodeSolved: slug } });
    } else {
      // Mark solved AND attempted
      await this.userModel.updateOne(
        { _id: userId },
        {
          $addToSet: { leetcodeSolved: slug, leetcodeAttempted: slug },
        },
      );
    }

    return { solved: !isSolved };
  }
}
