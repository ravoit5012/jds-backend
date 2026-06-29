import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type UserDocument = User & Document;

export enum UserRole {
  ADMIN = 'admin',
  USER = 'user',
}

@Schema({ timestamps: true })
export class User {
  @Prop({ required: true, unique: true, lowercase: true })
  email!: string;

  @Prop({ required: true })
  password!: string;

  @Prop({ required: true })
  name!: string;

  @Prop({ enum: UserRole, default: UserRole.USER })
  role!: UserRole;

  @Prop({ default: false })
  isTwoFactorEnabled!: boolean;

  @Prop({ type: String, default: null })
  twoFactorSecret!: string | null;

  @Prop({ default: true })
  isActive!: boolean;

  // false = pending admin approval, true = approved
  @Prop({ default: false })
  isApproved!: boolean;

  @Prop({ default: [] })
  savedJds!: string[];

  @Prop({ type: [String], default: [] })
  leetcodeAttempted!: string[];

  @Prop({ type: [String], default: [] })
  leetcodeSolved!: string[];
}

export const UserSchema = SchemaFactory.createForClass(User);
