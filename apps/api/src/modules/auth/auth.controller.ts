import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { AuthenticatedUser } from '../../common/types/auth-context.types';
import { AuthService, type AuthRequestMeta } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { LogoutDto, LogoutResponseDto } from './dto/logout.dto';
import { MeResponseDto } from './dto/me-response.dto';
import {
  OtpRequestDto,
  OtpRequestResponseDto,
} from './dto/otp-request.dto';
import { AuthTokenResponseDto, OtpVerifyDto } from './dto/otp-verify.dto';
import { RefreshDto, RefreshResponseDto } from './dto/refresh.dto';
import { GoogleLoginDto, RegisterDto } from './dto/register.dto';

function extractRequestMeta(req: Request): AuthRequestMeta {
  const userAgentHeader = req.headers['user-agent'];
  return {
    ipAddress: req.ip ?? null,
    userAgent: typeof userAgentHeader === 'string' ? userAgentHeader : null,
  };
}

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('otp/request')
  @Throttle({ default: { limit: 12, ttl: 60_000 } })
  @ApiOperation({ summary: 'Solicitar código OTP por teléfono E.164' })
  @ApiOkResponse({ type: OtpRequestResponseDto })
  requestOtp(
    @Body() dto: OtpRequestDto,
    @Req() req: Request,
  ): Promise<OtpRequestResponseDto> {
    return this.authService.requestOtp(dto, extractRequestMeta(req));
  }

  @Post('otp/verify')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Verificar código OTP y emitir tokens de sesión' })
  @ApiOkResponse({ type: AuthTokenResponseDto })
  verifyOtp(
    @Body() dto: OtpVerifyDto,
    @Req() req: Request,
  ): Promise<AuthTokenResponseDto> {
    return this.authService.verifyOtp(dto, extractRequestMeta(req));
  }

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Crear cuenta de consumidor con email y contraseña' })
  @ApiOkResponse({ type: AuthTokenResponseDto })
  register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
  ): Promise<AuthTokenResponseDto> {
    return this.authService.register(dto, extractRequestMeta(req));
  }

  @Post('google')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @ApiOperation({ summary: 'Iniciar sesión con un ID token de Google' })
  @ApiOkResponse({ type: AuthTokenResponseDto })
  googleLogin(
    @Body() dto: GoogleLoginDto,
    @Req() req: Request,
  ): Promise<AuthTokenResponseDto> {
    return this.authService.loginWithGoogle(dto, extractRequestMeta(req));
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Iniciar sesión con email/teléfono y contraseña (Argon2id)',
  })
  @ApiOkResponse({ type: AuthTokenResponseDto })
  login(
    @Body() dto: LoginDto,
    @Req() req: Request,
  ): Promise<AuthTokenResponseDto> {
    return this.authService.login(dto, extractRequestMeta(req));
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @ApiOperation({ summary: 'Rotar refresh token opaco y renovar access token' })
  @ApiOkResponse({ type: RefreshResponseDto })
  refresh(
    @Body() dto: RefreshDto,
    @Req() req: Request,
  ): Promise<RefreshResponseDto> {
    return this.authService.refresh(dto, extractRequestMeta(req));
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Revocar sesión actual, por refresh token o todas' })
  @ApiOkResponse({ type: LogoutResponseDto })
  logout(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: LogoutDto,
    @Req() req: Request,
  ): Promise<LogoutResponseDto> {
    return this.authService.logout(user, dto, extractRequestMeta(req));
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Obtener perfil y membresías del usuario actual' })
  @ApiOkResponse({ type: MeResponseDto })
  me(@CurrentUser() user: AuthenticatedUser): Promise<MeResponseDto> {
    return this.authService.getMe(user.id);
  }
}
