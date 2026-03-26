import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { UsersService } from '../users/users.service';
import { UserRole } from '../users/schemas/user.schema';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService
  ) {}

  async register(dto: RegisterDto) {
    const user = await this.usersService.createUser({
      email: dto.email,
      password: dto.password,
      fullName: dto.fullName,
      company: dto.company,
      role: UserRole.CLIENT
    });

    const token = await this.signToken(user._id.toString(), user.email, user.role);
    this.logger.log(`New client registered: ${user.email}`);

    return {
      accessToken: token,
      user: await this.usersService.getProfile(user._id.toString())
    };
  }

  async login(dto: LoginDto) {
    const user = await this.usersService.findByEmail(dto.email);
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const token = await this.signToken(user.id, user.email, user.role);
    this.logger.log(`User logged in: ${user.email}`);

    const userProfile = await this.usersService.getProfile(user.id);

    return {
      accessToken: token,
      user: userProfile
    };
  }

  private async signToken(userId: string, email: string, role: UserRole): Promise<string> {
    return this.jwtService.signAsync({
      sub: userId,
      email,
      role
    });
  }
}
