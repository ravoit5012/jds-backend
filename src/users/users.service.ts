import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcryptjs';
import { User, UserDocument, UserRole } from './schemas/user.schema';
import { CreateUserDto } from './dto/create-user.dto';

@Injectable()
export class UsersService {
  constructor(@InjectModel(User.name) private userModel: Model<UserDocument>) {}

  async create(dto: CreateUserDto): Promise<UserDocument> {
    const exists = await this.userModel.findOne({ email: dto.email.toLowerCase() });
    if (exists) throw new ConflictException('Email already registered');

    const hashed = await bcrypt.hash(dto.password, 12);
    // New users start as unapproved; admins approve them
    const user = new this.userModel({
      ...dto,
      email: dto.email.toLowerCase(),
      password: hashed,
      isApproved: false,
    });
    return user.save();
  }

  async findByEmail(email: string): Promise<UserDocument | null> {
    return this.userModel.findOne({ email: email.toLowerCase() });
  }

  async findById(id: string): Promise<UserDocument | null> {
    return this.userModel.findById(id);
  }

  async setTwoFactorSecret(userId: string, secret: string): Promise<void> {
    await this.userModel.updateOne({ _id: userId }, { twoFactorSecret: secret });
  }

  async enableTwoFactor(userId: string): Promise<void> {
    await this.userModel.updateOne({ _id: userId }, { isTwoFactorEnabled: true });
  }

  async disableTwoFactor(userId: string): Promise<void> {
    await this.userModel.updateOne(
      { _id: userId },
      { isTwoFactorEnabled: false, twoFactorSecret: null },
    );
  }

  async toggleSavedJd(userId: string, jdId: string): Promise<string[]> {
    const user = await this.userModel.findById(userId);
    if (!user) throw new NotFoundException('User not found');

    const saved = user.savedJds || [];
    const idx = saved.indexOf(jdId);
    if (idx > -1) saved.splice(idx, 1);
    else saved.push(jdId);

    user.savedJds = saved;
    await user.save();
    return saved;
  }

  async getSavedJds(userId: string): Promise<string[]> {
    const user = await this.userModel.findById(userId).select('savedJds');
    return user?.savedJds ?? [];
  }

  async approveUser(userId: string): Promise<UserDocument> {
    const user = await this.userModel.findByIdAndUpdate(
      userId,
      { isApproved: true },
      { new: true },
    ).select('-password -twoFactorSecret');
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async rejectUser(userId: string): Promise<UserDocument> {
    const user = await this.userModel.findByIdAndUpdate(
      userId,
      { isApproved: false, isActive: false },
      { new: true },
    ).select('-password -twoFactorSecret');
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async toggleUserActive(userId: string): Promise<UserDocument> {
    const user = await this.userModel.findById(userId);
    if (!user) throw new NotFoundException('User not found');
    user.isActive = !user.isActive;
    return user.save();
  }

  async getAllUsers(): Promise<UserDocument[]> {
    return this.userModel.find().select('-password -twoFactorSecret').sort({ createdAt: -1 });
  }

  async ensureAdminExists(): Promise<void> {
    const existing = await this.userModel.findOne({ email: 'dev.sarvik@gmail.com' });
    if (!existing) {
      const hashed = await bcrypt.hash('Ravoit@1234', 12);
      await this.userModel.create({
        email: 'dev.sarvik@gmail.com',
        name: 'Sarvik (Admin)',
        password: hashed,
        role: UserRole.ADMIN,
        isActive: true,
        isApproved: true,
        isTwoFactorEnabled: false,
      });
      console.log('Admin created: dev.sarvik@gmail.com / Ravoit@1234');
    } else if (!existing.isApproved || existing.role !== UserRole.ADMIN) {
      // Ensure existing record stays admin & approved
      await this.userModel.updateOne(
        { email: 'dev.sarvik@gmail.com' },
        { role: UserRole.ADMIN, isApproved: true, isActive: true },
      );
    }
  }

  sanitize(user: UserDocument) {
    const obj = user.toObject() as any;
    delete obj.password;
    delete obj.twoFactorSecret;
    return obj;
  }
}
