import { Body, Controller, Get, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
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
  forgotPasswordSchema,
  loginSchema,
  refreshTokenSchema,
  resetPasswordSchema,
  sendSignupOtpSchema,
  setPasswordSchema,
  verifySignupOtpSchema,
} from '@kobji/shared';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AuthService } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { RequireApproved, Roles } from './decorators/roles.decorator';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('signup/send-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Validate sign-up form and email a 6-digit OTP' })
  sendSignupOtp(
    @Body(new ZodValidationPipe(sendSignupOtpSchema)) body: SendSignupOtpInput,
  ): Promise<{ message: string; email: string }> {
    return this.authService.sendSignupOtp(body);
  }

  @Post('signup/verify-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify 6-digit sign-up OTP and obtain password setup token' })
  verifySignupOtp(
    @Body(new ZodValidationPipe(verifySignupOtpSchema)) body: VerifySignupOtpInput,
  ): Promise<{ setupToken: string }> {
    return this.authService.verifySignupOtp(body);
  }

  @Post('set-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Set initial password and receive access/refresh tokens' })
  setPassword(
    @Body(new ZodValidationPipe(setPasswordSchema)) body: SetPasswordInput,
  ): Promise<AuthTokenResponse> {
    return this.authService.setPassword(body);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Log in with email and password' })
  login(@Body(new ZodValidationPipe(loginSchema)) body: LoginInput): Promise<AuthTokenResponse> {
    return this.authService.login(body);
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send password reset OTP to email' })
  forgotPassword(
    @Body(new ZodValidationPipe(forgotPasswordSchema)) body: ForgotPasswordInput,
  ): Promise<{ message: string }> {
    return this.authService.forgotPassword(body);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify password reset OTP and set a new password' })
  resetPassword(
    @Body(new ZodValidationPipe(resetPasswordSchema)) body: ResetPasswordInput,
  ): Promise<{ message: string }> {
    return this.authService.resetPassword(body);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate refresh token for a new access/refresh pair' })
  refresh(
    @Body(new ZodValidationPipe(refreshTokenSchema)) body: RefreshTokenInput,
  ): Promise<AuthTokenResponse> {
    return this.authService.refresh(body);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke refresh token on logout' })
  logout(
    @Body(new ZodValidationPipe(refreshTokenSchema)) body: RefreshTokenInput,
  ): Promise<{ message: string }> {
    return this.authService.logout(body);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current authenticated user profile and approval status' })
  getMe(@CurrentUser() user: AuthUserSummary): Promise<AuthUserSummary> {
    return this.authService.getMe(user.id);
  }

  @Get('role-check/customer')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @RequireApproved()
  @ApiBearerAuth()
  customerCheck(@CurrentUser() user: AuthUserSummary) {
    return { ok: true, role: user.role };
  }

  @Get('role-check/vendor')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.VENDOR)
  @RequireApproved()
  @ApiBearerAuth()
  vendorCheck(@CurrentUser() user: AuthUserSummary) {
    return { ok: true, role: user.role };
  }

  @Get('role-check/delivery-agent')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.DELIVERY_AGENT)
  @RequireApproved()
  @ApiBearerAuth()
  deliveryAgentCheck(@CurrentUser() user: AuthUserSummary) {
    return { ok: true, role: user.role };
  }

  @Get('role-check/admin')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @RequireApproved()
  @ApiBearerAuth()
  adminCheck(@CurrentUser() user: AuthUserSummary) {
    return { ok: true, role: user.role };
  }
}
