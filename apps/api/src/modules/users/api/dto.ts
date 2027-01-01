import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

/** Letters in any script (Ge'ez included), combining marks, spaces, apostrophes, dots, hyphens. */
const NAME = /^[\p{L}\p{M}][\p{L}\p{M}' .-]{0,99}$/u;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class AddressDto {
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  region?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  subCity?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 50 })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  woreda?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 50 })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  kebele?: string | null;
}

export class UpdateMeDto {
  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @Matches(NAME)
  givenName?: string;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @Matches(NAME)
  fatherName?: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 100 })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @Matches(NAME)
  grandfatherName?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 100 })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  displayName?: string | null;

  @ApiPropertyOptional({ type: String, format: 'date', nullable: true, example: '1990-04-21' })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @Matches(DATE)
  dateOfBirth?: string | null;

  @ApiPropertyOptional({ type: AddressDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => AddressDto)
  address?: AddressDto;

  @ApiPropertyOptional({ enum: ['am', 'en', 'om'] })
  @IsOptional()
  @IsIn(['am', 'en', 'om'])
  preferredLocale?: 'am' | 'en' | 'om';
}

export class AddressResponse {
  @ApiProperty({ nullable: true, type: String }) region!: string | null;
  @ApiProperty({ nullable: true, type: String }) city!: string | null;
  @ApiProperty({ nullable: true, type: String }) subCity!: string | null;
  @ApiProperty({ nullable: true, type: String }) woreda!: string | null;
  @ApiProperty({ nullable: true, type: String }) kebele!: string | null;
}

export class ProfileResponse {
  @ApiProperty() givenName!: string;
  @ApiProperty() fatherName!: string;
  @ApiProperty({ nullable: true, type: String }) grandfatherName!: string | null;
  @ApiProperty({ nullable: true, type: String }) displayName!: string | null;
  @ApiProperty({ nullable: true, type: String, example: '1990-04-21' }) dateOfBirth!: string | null;
  @ApiProperty({ type: AddressResponse }) address!: AddressResponse;
}

export class CapabilitiesResponse {
  @ApiProperty() canOrganize!: boolean;
  @ApiProperty() canCreatePublicEkub!: boolean;
  @ApiProperty() maxActiveGroups!: number;
  @ApiProperty({
    description:
      'On a paid plan: may run Ekubs where members pay the organizer or each winner. Without one, only Ekubs paid through the Digital Ekub account (after accepting the organizer agreement).',
  })
  paidPlan!: boolean;
  @ApiProperty({
    description:
      'Ekubs paid through the Digital Ekub account can be created now (company-account Ekubs on, a company account active). They need the organizer agreement, not a plan.',
  })
  companyEkubs!: boolean;
  @ApiProperty({
    description:
      'Ekubs where Digital Ekub collects the money (operating mode PROVIDER_COLLECTED) can be created now. While false, offer only TRACKING.',
  })
  collectedEkubs!: boolean;
  @ApiProperty({
    nullable: true,
    type: String,
    example: '50000.00',
    description:
      'Birr: the biggest pot a round (contribution × members) the plan allows for Ekubs the organizer or each winner collects. null: no limit.',
  })
  maxPotPerRound!: string | null;
}

/** How reliably someone pays (common/domain/trust.ts). */
export class TrustResponse {
  @ApiProperty({
    nullable: true,
    type: Number,
    minimum: 0,
    maximum: 100,
    description: 'null: nothing has come due yet',
  })
  score!: number | null;
  @ApiProperty({
    nullable: true,
    type: Number,
    minimum: 0,
    maximum: 5,
    description: 'The score as a 5-star rating, in half stars; null: nothing has come due yet',
  })
  stars!: number | null;
  @ApiProperty({ enum: ['NEW', 'EXCELLENT', 'GOOD', 'FAIR', 'LOW'] }) level!: string;
  @ApiProperty({ description: 'Contributions paid on time' }) onTime!: number;
  @ApiProperty({ description: 'Paid after the grace period, or overdue now' }) late!: number;
  @ApiProperty({ description: 'Defaulted contributions' }) missed!: number;
  @ApiProperty({ description: 'Shows the "Trusted payer" badge (levels set by an admin)' })
  trustedPayer!: boolean;
}

export class MeResponse {
  @ApiProperty() id!: string;
  @ApiProperty({ nullable: true, type: String, example: '+2519****4567' }) phoneMasked!: string | null;
  @ApiProperty() status!: string;
  @ApiProperty({ enum: ['L0_PHONE', 'L1_BASIC', 'L2_VERIFIED'] }) kycLevel!: string;
  @ApiProperty({ enum: ['am', 'en', 'om'] }) preferredLocale!: string;
  @ApiProperty({ type: ProfileResponse, nullable: true }) profile!: ProfileResponse | null;
  @ApiProperty({ type: [String] }) roles!: string[];
  @ApiProperty({ type: CapabilitiesResponse }) capabilities!: CapabilitiesResponse;
  @ApiProperty({ type: TrustResponse }) trust!: TrustResponse;
  @ApiProperty({ nullable: true, type: Date }) deletionScheduledFor!: Date | null;
  @ApiProperty() createdAt!: Date;
  @ApiProperty({ example: 'W/"3"' }) etag!: string;
}

export class PhoneChangeDto {
  @ApiProperty({ example: '0911223344' })
  @IsString()
  @MaxLength(20)
  newPhone!: string;
}

export class PhoneChangeConfirmDto {
  @ApiProperty()
  @IsUUID()
  challengeId!: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @Matches(/^\d{6}$/)
  code!: string;
}

export class PhoneChangeChallengeResponse {
  @ApiProperty() challengeId!: string;
  @ApiProperty() expiresAt!: Date;
  @ApiProperty() resendAvailableAt!: Date;
}

export class DeletionRequestResponse {
  @ApiProperty({ enum: ['PENDING'] }) status!: 'PENDING';
  @ApiProperty() requestedAt!: Date;
  @ApiProperty() scheduledFor!: Date;
}

export class AddPayoutAccountDto {
  @ApiProperty({ example: 'TELEBIRR', description: 'TELEBIRR | MPESA_ET | CBE_BIRR | BANK:<code>' })
  @IsString()
  @Matches(/^(TELEBIRR|MPESA_ET|CBE_BIRR|BANK:[A-Z0-9_]{2,20})$/)
  providerCode!: string;

  @ApiProperty({ example: '0911223344' })
  @IsString()
  @MinLength(8)
  @MaxLength(30)
  accountIdentifier!: string;

  @ApiProperty({ maxLength: 200 })
  @IsString()
  @Matches(/^[\p{L}\p{M}][\p{L}\p{M}' .-]{1,199}$/u)
  accountHolderName!: string;

  @ApiProperty()
  @IsBoolean()
  makeDefault!: boolean;
}

export class PayoutAccountResponse {
  @ApiProperty() id!: string;
  @ApiProperty() providerCode!: string;
  @ApiProperty({ example: '+2519****4321' }) accountIdentifierMasked!: string;
  @ApiProperty() accountHolderName!: string;
  @ApiProperty({ enum: ['UNVERIFIED', 'MATCHED', 'MISMATCH'] }) nameMatchStatus!: string;
  @ApiProperty({ enum: ['PENDING_COOLDOWN', 'ACTIVE', 'DISABLED'] }) status!: string;
  @ApiProperty({ nullable: true, type: Date }) cooldownUntil!: Date | null;
  @ApiProperty() isDefault!: boolean;
  @ApiProperty() createdAt!: Date;
}
