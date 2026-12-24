import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class DeviceDto {
  @ApiProperty({
    description: 'Client-generated id, stable per app install',
    example: 'b3c1f6a4-7d2e-4f0b-9a51-2f8e6c0d1a77',
  })
  @IsString()
  @Matches(/^[A-Za-z0-9-]{8,64}$/)
  installationId!: string;

  @ApiProperty({ enum: ['ANDROID', 'IOS', 'WEB'] })
  @IsIn(['ANDROID', 'IOS', 'WEB'])
  platform!: 'ANDROID' | 'IOS' | 'WEB';

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) model?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) osVersion?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) appVersion?: string;
}

export class RegisterDto {
  @ApiProperty({ example: '0911234567', description: 'Ethiopian mobile number (09…, 07…, +2519…, +2517…)' })
  @IsString()
  @MaxLength(20)
  phone!: string;

  @ApiPropertyOptional({ enum: ['am', 'en', 'om'] })
  @IsOptional()
  @IsIn(['am', 'en', 'om'])
  locale?: 'am' | 'en' | 'om';

  @ApiProperty({ type: DeviceDto })
  @ValidateNested()
  @Type(() => DeviceDto)
  device!: DeviceDto;
}

export class VerifyOtpDto {
  @ApiProperty() @IsUUID() challengeId!: string;
  @ApiProperty({ example: '123456' }) @IsString() @Matches(/^\d{6}$/) code!: string;
}

export class CompleteRegistrationDto {
  @ApiProperty() @IsString() @Length(20, 128) continuationToken!: string;
  @ApiProperty({ example: '482915' }) @IsString() @Matches(/^\d{6}$/) pin!: string;
  @ApiProperty({ example: '2026-12-01' }) @IsString() @MaxLength(20) acceptedTermsVersion!: string;
  @ApiProperty({ example: '2026-12-01' }) @IsString() @MaxLength(20) acceptedPrivacyVersion!: string;
}

export class LoginDto {
  @ApiProperty({ example: '0911234567' }) @IsString() @MaxLength(20) phone!: string;
  @ApiProperty() @IsString() @MaxLength(6) pin!: string;
  @ApiProperty({ type: DeviceDto }) @ValidateNested() @Type(() => DeviceDto) device!: DeviceDto;
}

export class ContinuationDto {
  @ApiProperty() @IsString() @Length(20, 128) continuationToken!: string;
}

export class RefreshDto {
  @ApiProperty() @IsString() @Length(20, 128) refreshToken!: string;
}

export class StepUpDto {
  @ApiProperty() @IsString() @Matches(/^\d{6}$/) pin!: string;
}

export class PinResetStartDto {
  @ApiProperty({ example: '0911234567' }) @IsString() @MaxLength(20) phone!: string;
}

export class PinResetCompleteDto {
  @ApiProperty() @IsString() @Length(20, 128) continuationToken!: string;
  @ApiProperty() @IsString() @Matches(/^\d{6}$/) newPin!: string;
}

export class StaffLoginDto {
  @ApiProperty() @IsEmail() @MaxLength(254) email!: string;
  @ApiProperty() @IsString() @Length(1, 256) password!: string;
  @ApiProperty({ example: '123456' }) @IsString() @Matches(/^\d{6}$/) totp!: string;
}

export class StaffSetupDto {
  @ApiProperty({ description: 'The STAFF_SETUP_TOKEN set on the server' })
  @IsString()
  @Length(1, 256)
  setupCode!: string;
  @ApiProperty() @IsEmail() @MaxLength(254) email!: string;
  @ApiProperty({ minLength: 12, maxLength: 256 }) @IsString() @Length(12, 256) password!: string;
}

const ROLE_KEY = /^[A-Z0-9_]{2,64}$/;

export class StaffSignupDto {
  @ApiProperty() @IsEmail() @MaxLength(254) email!: string;
  @ApiProperty({ minLength: 12, maxLength: 256 }) @IsString() @Length(12, 256) password!: string;
}

export class StaffInvitationLookupDto {
  @ApiProperty({ description: 'The token from the invitation link' })
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{20,100}$/)
  token!: string;
}

export class StaffInvitationAcceptDto extends StaffInvitationLookupDto {
  @ApiProperty({ minLength: 12, maxLength: 256 }) @IsString() @Length(12, 256) password!: string;
}

export class StaffInviteDto {
  @ApiProperty() @IsEmail() @MaxLength(254) email!: string;
  @ApiProperty({ example: 'COMPLIANCE_OFFICER' }) @Matches(ROLE_KEY) roleKey!: string;
}

export class StaffSignupApproveDto {
  @ApiProperty({ example: 'COMPLIANCE_OFFICER' }) @Matches(ROLE_KEY) roleKey!: string;
}

export class StaffStepUpDto {
  @ApiProperty() @IsString() @Matches(/^\d{6}$/) totp!: string;
}

// ------------------------------------------------------------------ responses

export class StaffSetupResponse {
  @ApiProperty() email!: string;
  @ApiProperty({ description: 'otpauth:// URI for an authenticator app; shown once' }) totpUri!: string;
  @ApiProperty({ description: 'The same key, for typing in by hand; shown once' }) totpSecret!: string;
}

export class StaffRoleOption {
  @ApiProperty() key!: string;
  @ApiProperty() name!: string;
}

export class StaffInvitationPreview {
  @ApiProperty() email!: string;
  @ApiProperty() roleKey!: string;
  @ApiProperty() roleName!: string;
  @ApiProperty() expiresAt!: Date;
}

export class StaffInvitationCreated extends StaffInvitationPreview {
  @ApiProperty() id!: string;
  @ApiProperty({ description: 'Goes in the invitation link; shown once, only its hash is kept' })
  token!: string;
}

export class StaffInvitationItem {
  @ApiProperty() id!: string;
  @ApiProperty() email!: string;
  @ApiProperty() roleKey!: string;
  @ApiProperty() roleName!: string;
  @ApiProperty({ enum: ['PENDING', 'USED', 'REVOKED', 'EXPIRED'] }) status!: string;
  @ApiProperty() createdAt!: Date;
  @ApiProperty() expiresAt!: Date;
  @ApiPropertyOptional({ nullable: true, type: Date }) usedAt!: Date | null;
  @ApiProperty() createdBy!: string;
}

export class StaffInvitationList {
  @ApiProperty({ type: [StaffRoleOption], description: 'Roles an invitation or approval can give' })
  roles!: StaffRoleOption[];
  @ApiProperty({ type: [StaffInvitationItem] }) items!: StaffInvitationItem[];
}

export class StaffInvitationRevoked {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: ['REVOKED'] }) status!: string;
}

export class StaffSignupItem {
  @ApiProperty() id!: string;
  @ApiProperty() email!: string;
  @ApiProperty() createdAt!: Date;
}

export class StaffSignupList {
  @ApiProperty({ type: [StaffSignupItem] }) items!: StaffSignupItem[];
}

export class StaffSignupApproved {
  @ApiProperty() id!: string;
  @ApiProperty() email!: string;
  @ApiProperty() roleKey!: string;
  @ApiProperty() roleName!: string;
}

export class StaffSignupRejected {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: ['REJECTED'] }) status!: string;
}

export class ChallengeResponse {
  @ApiProperty() challengeId!: string;
  @ApiProperty() expiresAt!: Date;
  @ApiProperty() resendAvailableAt!: Date;
}

export class LoginChallengeResponse extends ChallengeResponse {
  @ApiProperty({ enum: ['NEW_DEVICE'] }) reason!: 'NEW_DEVICE';
}

export class ContinuationResponse {
  @ApiProperty() continuationToken!: string;
  @ApiProperty({ enum: ['REGISTRATION', 'LOGIN_NEW_DEVICE', 'PIN_RESET', 'PHONE_CHANGE', 'STEP_UP'] })
  purpose!: string;
  @ApiProperty() expiresAt!: Date;
}

export class TokensResponse {
  @ApiProperty() accessToken!: string;
  @ApiProperty() accessTokenExpiresAt!: Date;
  @ApiProperty() refreshToken!: string;
  @ApiProperty() refreshTokenExpiresAt!: Date;
}

export class UserSummaryResponse {
  @ApiProperty() id!: string;
  @ApiProperty({ type: String, nullable: true, example: '+2519****4567' }) phoneMasked!: string | null;
  @ApiProperty() status!: string;
  @ApiProperty() kycLevel!: string;
  @ApiProperty({ enum: ['am', 'en', 'om'] }) preferredLocale!: string;
}

export class AuthResponse {
  @ApiProperty({ type: TokensResponse }) tokens!: TokensResponse;
  @ApiProperty({ type: UserSummaryResponse }) user!: UserSummaryResponse;
}

export class StaffMeResponse {
  @ApiProperty() userId!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ type: [String] }) roles!: string[];
  @ApiProperty({ type: [String] }) permissions!: string[];
  @ApiProperty({ nullable: true, type: Date, description: 'Until when sensitive actions need no new TOTP' })
  stepUpExpiresAt!: Date | null;
  @ApiProperty() sessionExpiresAt!: Date;
}

export class StepUpResponse {
  @ApiProperty() stepUpExpiresAt!: Date;
}

export class SessionResponse {
  @ApiProperty() id!: string;
  @ApiProperty() audience!: string;
  @ApiProperty({ type: String, nullable: true }) platform!: string | null;
  @ApiProperty({ type: String, nullable: true }) deviceModel!: string | null;
  @ApiProperty() createdAt!: Date;
  @ApiProperty() lastUsedAt!: Date;
  @ApiProperty() current!: boolean;
}

export class DeviceResponse {
  @ApiProperty() id!: string;
  @ApiProperty() platform!: string;
  @ApiProperty({ type: String, nullable: true }) model!: string | null;
  @ApiProperty({ type: String, nullable: true }) appVersion!: string | null;
  @ApiProperty() trusted!: boolean;
  @ApiProperty({ type: Date, nullable: true }) trustedAt!: Date | null;
  @ApiProperty({ type: Date, nullable: true }) lastSeenAt!: Date | null;
  @ApiProperty() current!: boolean;
}

export class ListResponse<T> {
  data!: T[];
}
