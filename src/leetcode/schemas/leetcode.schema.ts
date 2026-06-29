import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type LeetcodeProblemDocument = LeetcodeProblem & Document;

@Schema({ timestamps: true })
export class LeetcodeProblem {
  @Prop({ required: true, unique: true }) slug: string;
  @Prop({ required: true }) name: string;
  @Prop({ required: true }) link: string;
  @Prop({ enum: ['Easy', 'Medium', 'Hard', ''], default: '' }) difficulty: string;
  @Prop({ type: [String], default: [] }) companies: string[];
  @Prop({ type: Object, default: {} }) occurrences: Record<string, number>;
  @Prop({ default: 0 }) totalOccurrences: number;
  @Prop({ default: '' }) solution: string;
}

export const LeetcodeProblemSchema = SchemaFactory.createForClass(LeetcodeProblem);

LeetcodeProblemSchema.index({ name: 'text', companies: 'text' });
LeetcodeProblemSchema.index({ difficulty: 1 });
LeetcodeProblemSchema.index({ companies: 1 });
LeetcodeProblemSchema.index({ totalOccurrences: -1 });
