import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcryptjs';
import { Model, Types } from 'mongoose';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { User, UserDocument, UserRole } from './schemas/user.schema';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(@InjectModel(User.name) private readonly userModel: Model<UserDocument>) {}

  async createUser(params: {
    email: string;
    password: string;
    fullName: string;
    company?: string;
    role?: UserRole;
  }): Promise<UserDocument> {
    const existingUser = await this.userModel.findOne({ email: params.email }).exec();
    if (existingUser) {
      throw new ConflictException('Email is already in use');
    }

    const hashedPassword = await bcrypt.hash(params.password, 10);
    const user = await this.userModel.create({
      email: params.email,
      password: hashedPassword,
      fullName: params.fullName,
      company: params.company,
      role: params.role ?? UserRole.CLIENT
    });

    this.logger.log(`Created user ${user.email} with role ${user.role}`);
    return user;
  }

  async findByEmail(email: string): Promise<UserDocument | null> {
    return this.userModel.findOne({ email }).exec();
  }

  async findById(id: string | Types.ObjectId): Promise<UserDocument> {
    const user = await this.userModel.findById(id).exec();
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  async getProfile(userId: string): Promise<User> {
    const user = await this.findById(userId);
    return this.sanitizeUser(user);
  }

  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<User> {
    const updates: Partial<User> = {
      fullName: dto.fullName,
      company: dto.company
    };

    if (dto.password) {
      updates.password = await bcrypt.hash(dto.password, 10);
    }

    const updated = await this.userModel
      .findByIdAndUpdate(userId, updates, {
        new: true,
        runValidators: true
      })
      .exec();

    if (!updated) {
      throw new NotFoundException('User not found');
    }

    this.logger.log(`Updated profile for user ${updated.email}`);
    return this.sanitizeUser(updated);
  }

  async findAll(): Promise<User[]> {
    const users = await this.userModel.find().sort({ createdAt: -1 }).exec();
    return users.map((user) => this.sanitizeUser(user));
  }

  private sanitizeUser(user: UserDocument): User {
    const userObject = user.toObject();
    delete userObject.password;
    return userObject;
  }
}
