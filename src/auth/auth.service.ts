import { Injectable, UnauthorizedException } from '@nestjs/common';
import { UsersService } from '../users/users.service';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { Prisma } from '@prisma/client';

@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private jwtService: JwtService,
  ) {}

  async validateUser(email: string, pass: string): Promise<any> {
    const user = await this.usersService.findOneByEmail(email);
    if (user && (await bcrypt.compare(pass, user.password))) {
      const { password, ...result } = user;
      return result;
    }
    return null;
  }

  async login(user: any) {
    const payload = { email: user.email, sub: user.id, role: user.role };
    return {
      access_token: this.jwtService.sign(payload),
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    };
  }

  async register(userDto: any) {
    if (!userDto || !userDto.password) {
        throw new UnauthorizedException('Password is required');
    }
    const salt = await bcrypt.genSalt();
    const hashedPassword = await bcrypt.hash(userDto.password, salt);
    
    // Default role to USER if not provided
    // Restrict ADMIN registration via public endpoint
    let role = userDto.role || 'USER';
    if (role === 'ADMIN') {
        role = 'USER'; // Forcefully downgrade or throw error. Downgrading for simplicity.
        // Or: throw new UnauthorizedException('Cannot register as Admin');
    }

    const userData: Prisma.UserCreateInput = {
      email: userDto.email,
      password: hashedPassword,
      name: userDto.name,
      role: role as any, 
    };

    const newUser = await this.usersService.create(userData);
    const { password, ...result } = newUser;
    return result;
  }
}
