import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { LeetcodeController } from './leetcode.controller';
import { LeetcodeService } from './leetcode.service';
import { LeetcodeProblem, LeetcodeProblemSchema } from './schemas/leetcode.schema';
import { User, UserSchema } from '../users/schemas/user.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: LeetcodeProblem.name, schema: LeetcodeProblemSchema },
      { name: User.name, schema: UserSchema },
    ]),
  ],
  controllers: [LeetcodeController],
  providers: [LeetcodeService],
})
export class LeetcodeModule {}
