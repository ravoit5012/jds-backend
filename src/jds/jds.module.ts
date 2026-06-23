import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Jd, JdSchema } from './schemas/jd.schema';
import { JdsService } from './jds.service';
import { JdsController } from './jds.controller';

@Module({
  imports: [MongooseModule.forFeature([{ name: Jd.name, schema: JdSchema }])],
  providers: [JdsService],
  controllers: [JdsController],
  exports: [JdsService],
})
export class JdsModule {}
