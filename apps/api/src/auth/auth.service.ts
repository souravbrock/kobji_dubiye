import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AccountStatus, OtpPurpose, User, UserRole } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import {
  AuthTokenResponse,
  AuthUserSummary,
  ForgotPasswordInput,
  LoginInput,
  RefreshTokenInput,
  ResetPasswordInput,
  SendSignupOtpInput,
  SetPasswordInput,
  VerifySignupOtpInput,
} from '@kobji/shared';
import { EmailService } from '../notifications/email.service';
import { PrismaService } from '../prisma/prisma.service';
import { ServiceZoneService } from '../service-zones/service-zone.service';
import {
  generateOtpCode,
  hashPassword,
  hashValue,
  signJwt,
  verifyJwt,
  verifyPassword,
} from './crypto.util';

const OTP_EXPIRY_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const ACCESS_TOKEN_TTL_SEC = 15 * 60;
const SETUP_TOKEN_TTL_SEC = 15 * 60;
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
    private readonly serviceZoneService: ServiceZoneService,
  ) {}

  private getAccessSecret(): string {
    return process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret-change-in-prod';
  }

  private toUserSummary(user: User): AuthUserSummary {
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      role: user.role,
      status: user.status,
      statusReason: user.statusReason,
      isEmailVerified: user.isEmailVerified,
      timezone: user.timezone,
    };
  }

  private async issueTokens(user: User): Promise<AuthTokenResponse> {
    const accessToken = signJwt(
      { sub: user.id, role: user.role, purpose: 'ACCESS' },
      this.getAccessSecret(),
      ACCESS_TOKEN_TTL_SEC,
    );
    const rawRefreshToken = randomBytes(48).toString('hex');
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: hashValue(rawRefreshToken),
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
      },
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      user: this.toUserSummary(user),
    };
  }

  private async createAndSendOtp(
    email: string,
    userId: string | null,
    purpose: OtpPurpose,
    now: Date = new Date(),
  ): Promise<void> {
    const latestOtp = await this.prisma.otpToken.findFirst({
      where: { email, purpose, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });

    if (latestOtp) {
      const elapsedMs = now.getTime() - latestOtp.lastSentAt.getTime();
      if (elapsedMs < OTP_RESEND_COOLDOWN_MS) {
        const waitSeconds = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000);
        throw new HttpException(
          `Please wait ${waitSeconds} seconds before requesting another OTP`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    const code = generateOtpCode();
    await this.prisma.otpToken.create({
      data: {
        userId,
        email,
        purpose,
        codeHash: hashValue(code),
        attempts: 0,
        maxAttempts: MAX_OTP_ATTEMPTS,
        lastSentAt: now,
        expiresAt: new Date(now.getTime() + OTP_EXPIRY_MS),
      },
    });

    const subject =
      purpose === OtpPurpose.EMAIL_VERIFICATION
        ? 'Kobji Dubiye — Verify your email (OTP)'
        : 'Kobji Dubiye — Password reset OTP';

    await this.emailService.sendEmail({
      to: email,
      subject,
      text: `Your Kobji Dubiye verification code is ${code}. It expires in 10 minutes.`,
    });
  }

  private async verifyOtpRecord(email: string, otp: string, purpose: OtpPurpose): Promise<User> {
    const now = new Date();
    const record = await this.prisma.otpToken.findFirst({
      where: { email, purpose, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });

    if (!record) {
      throw new BadRequestException('No active OTP found. Please request a new OTP.');
    }
    if (record.expiresAt.getTime() <= now.getTime()) {
      throw new BadRequestException('OTP has expired. Please request a new OTP.');
    }
    if (record.attempts >= record.maxAttempts) {
      throw new HttpException(
        'Maximum OTP attempts exceeded. Please request a new OTP.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (hashValue(otp) !== record.codeHash) {
      const nextAttempts = record.attempts + 1;
      await this.prisma.otpToken.update({
        where: { id: record.id },
        data: { attempts: nextAttempts },
      });
      const remaining = Math.max(0, record.maxAttempts - nextAttempts);
      throw new BadRequestException(
        remaining > 0
          ? `Invalid OTP. ${remaining} attempt(s) remaining.`
          : 'Maximum OTP attempts exceeded. Please request a new OTP.',
      );
    }

    await this.prisma.otpToken.update({
      where: { id: record.id },
      data: { consumedAt: now },
    });

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new BadRequestException('User account not found');
    }
    return user;
  }

  async sendSignupOtp(input: SendSignupOtpInput): Promise<{ message: string; email: string }> {
    const zone = await this.serviceZoneService.findActiveZoneOrThrow(
      input.address.latitude,
      input.address.longitude,
    );

    const existingByEmail = await this.prisma.user.findUnique({
      where: { email: input.email },
    });

    if (existingByEmail && existingByEmail.isEmailVerified) {
      throw new ConflictException('An account with this email already exists');
    }

    const existingByPhone = await this.prisma.user.findUnique({
      where: { phone: input.phone },
    });
    if (existingByPhone && existingByPhone.id !== existingByEmail?.id) {
      throw new ConflictException('An account with this phone number already exists');
    }

    let user: User;
    if (existingByEmail) {
      user = await this.prisma.user.update({
        where: { id: existingByEmail.id },
        data: {
          fullName: input.fullName,
          phone: input.phone,
          role: input.role as UserRole,
          status: input.role === 'CUSTOMER' ? AccountStatus.APPROVED : AccountStatus.PENDING,
        },
      });
    } else {
      user = await this.prisma.user.create({
        data: {
          fullName: input.fullName,
          email: input.email,
          phone: input.phone,
          role: input.role as UserRole,
          status: input.role === 'CUSTOMER' ? AccountStatus.APPROVED : AccountStatus.PENDING,
          isEmailVerified: false,
          addresses: {
            create: {
              serviceZoneId: zone.id,
              label: input.address.label,
              line1: input.address.line1,
              line2: input.address.line2,
              landmark: input.address.landmark,
              city: input.address.city,
              postalCode: input.address.postalCode,
              latitude: input.address.latitude,
              longitude: input.address.longitude,
              isDefault: true,
            },
          },
        },
      });
    }

    await this.createAndSendOtp(user.email, user.id, OtpPurpose.EMAIL_VERIFICATION);

    return {
      message: 'OTP sent to your email address',
      email: user.email,
    };
  }

  async verifySignupOtp(input: VerifySignupOtpInput): Promise<{ setupToken: string }> {
    const user = await this.verifyOtpRecord(input.email, input.otp, OtpPurpose.EMAIL_VERIFICATION);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { isEmailVerified: true },
    });

    const setupToken = signJwt(
      { sub: user.id, role: user.role, purpose: 'SET_PASSWORD' },
      this.getAccessSecret(),
      SETUP_TOKEN_TTL_SEC,
    );

    return { setupToken };
  }

  async setPassword(input: SetPasswordInput): Promise<AuthTokenResponse> {
    const payload = verifyJwt(input.setupToken, this.getAccessSecret());
    if (!payload || payload.purpose !== 'SET_PASSWORD') {
      throw new UnauthorizedException('Invalid or expired password setup token');
    }

    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || !user.isEmailVerified) {
      throw new UnauthorizedException('Account not verified');
    }

    const updatedUser = await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword(input.password) },
    });

    return this.issueTokens(updatedUser);
  }

  async login(input: LoginInput): Promise<AuthTokenResponse> {
    const user = await this.prisma.user.findUnique({
      where: { email: input.email },
    });

    if (!user || !user.passwordHash || !user.isEmailVerified) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (!verifyPassword(input.password, user.passwordHash)) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return this.issueTokens(user);
  }

  async forgotPassword(input: ForgotPasswordInput): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (user && user.isEmailVerified) {
      await this.createAndSendOtp(user.email, user.id, OtpPurpose.PASSWORD_RESET);
    }

    return {
      message: 'If an account exists for this email, a password reset OTP has been sent.',
    };
  }

  async resetPassword(input: ResetPasswordInput): Promise<{ message: string }> {
    const user = await this.verifyOtpRecord(input.email, input.otp, OtpPurpose.PASSWORD_RESET);

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: hashPassword(input.newPassword) },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    return { message: 'Password has been reset successfully. Please log in.' };
  }

  async refresh(input: RefreshTokenInput): Promise<AuthTokenResponse> {
    const tokenHash = hashValue(input.refreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!stored || stored.revokedAt || stored.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    return this.issueTokens(stored.user);
  }

  async logout(input: RefreshTokenInput): Promise<{ message: string }> {
    const tokenHash = hashValue(input.refreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { message: 'Logged out successfully' };
  }

  async getMe(userId: string): Promise<AuthUserSummary> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    return this.toUserSummary(user);
  }
}
