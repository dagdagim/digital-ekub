import { PAYMENT_STATES, PaymentState } from '../domain/payment-state';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PageInfo, PageQuery } from '../../../common/http/pagination';
import { TrustResponse } from '../../users/api/dto';

const MONEY = /^\d{1,13}\.\d{2}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const HEX64 = /^[0-9a-f]{64}$/;
const TOKEN = /^[A-Za-z0-9_-]{16,64}$/;
const CODE = /^[A-Za-z0-9]{4}-?[A-Za-z0-9]{4}$/;
const REASON_CODE = /^[A-Z][A-Z0-9_]{1,63}$/;

const FREQUENCIES = ['DAILY', 'WEEKLY', 'BIWEEKLY', 'MONTHLY'] as const;
const ALLOCATION = ['PREDETERMINED_ROTATION', 'ORGANIZER_MANAGED', 'MEMBER_AGREED', 'RANDOM_DRAW'] as const;
const COLLECTORS = ['RECIPIENT_DIRECT', 'ORGANIZER', 'PLATFORM', 'COMPANY'] as const;
const SHORTFALL = ['BLOCK_UNTIL_SETTLED', 'PAY_PRO_RATA_WITH_CONSENT', 'ORGANIZER_GUARANTEE'] as const;
const KYC = ['L0_PHONE', 'L1_BASIC', 'L2_VERIFIED'] as const;
const LOCALES = ['am', 'en'] as const;
const GROUP_STATUSES = [
  'DRAFT',
  'PENDING_REVIEW',
  'RECRUITING',
  'READY',
  'ACTIVE',
  'SUSPENDED',
  'COMPLETED',
  'CLOSED',
  'CANCELLED',
  'TERMINATED',
] as const;
const APPLICATION_STATUSES = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'WAITLISTED',
  'APPROVED',
  'REJECTED',
  'WITHDRAWN',
  'EXPIRED',
] as const;

const toBool = ({ value }: { value: unknown }) =>
  value === 'true' || value === true ? true : value === 'false' || value === false ? false : value;

// ------------------------------------------------------------------ rules input

export class DeadlineDto {
  @ApiPropertyOptional({ minimum: 0, maximum: 27 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(27)
  offsetDays?: number;

  @ApiPropertyOptional({ example: '18:00' })
  @IsOptional()
  @Matches(TIME)
  localTime?: string;
}

export class LateFeeDto {
  @ApiProperty({ enum: ['NONE', 'FIXED', 'BASIS_POINTS'] })
  @IsIn(['NONE', 'FIXED', 'BASIS_POINTS'])
  type!: 'NONE' | 'FIXED' | 'BASIS_POINTS';

  @ApiPropertyOptional({ example: '50.00' })
  @IsOptional()
  @Matches(MONEY)
  amount?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 10000 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10000)
  basisPoints?: number;
}

export class MembershipRequirementsDto {
  @ApiPropertyOptional({ minimum: 18, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(18)
  @Max(100)
  minAge?: number;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class PolicyNotesDto {
  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class ExitPolicyDto extends PolicyNotesDto {
  @ApiProperty({ enum: ['NOT_ALLOWED'], description: 'v1: no exit after activation (D-17)' })
  @IsIn(['NOT_ALLOWED'])
  exitAfterActivation!: 'NOT_ALLOWED';
}

export class AgreementDto {
  @ApiPropertyOptional({ enum: LOCALES })
  @IsOptional()
  @IsIn(LOCALES)
  locale?: 'am' | 'en';

  @ApiPropertyOptional({ maxLength: 20000 })
  @IsOptional()
  @IsString()
  @MinLength(20)
  @MaxLength(20000)
  text?: string;
}

/** ORGANIZER collector: which of the organizer's own active payout accounts members pay into. */
export class PayToDto {
  @ApiProperty({
    format: 'uuid',
    description: 'One of your payout accounts (active, after its waiting period)',
  })
  @IsUUID()
  payoutAccountId!: string;
}

/** The receiving account as everyone sees it in the rules: the number is masked. */
export class PayToResponse {
  @ApiProperty({ example: 'TELEBIRR' }) providerCode!: string;
  @ApiProperty({ example: '+2519****4567' }) accountMasked!: string;
  @ApiProperty() accountName!: string;
}

/** All fields optional here; required fields are enforced when rules are assembled. */
export class RulesInputDto {
  @ApiPropertyOptional({ example: '1000.00' })
  @IsOptional()
  @Matches(MONEY)
  contributionAmount?: string;

  @ApiPropertyOptional({ enum: FREQUENCIES })
  @IsOptional()
  @IsIn(FREQUENCIES)
  frequency?: (typeof FREQUENCIES)[number];

  @ApiPropertyOptional({ minimum: 2, maximum: 500 })
  @IsOptional()
  @IsInt()
  @Min(2)
  @Max(500)
  maxMembers?: number;

  @ApiPropertyOptional({ example: '2027-01-05' })
  @IsOptional()
  @Matches(DATE)
  startDate?: string;

  @ApiPropertyOptional({ type: DeadlineDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => DeadlineDto)
  deadline?: DeadlineDto;

  @ApiPropertyOptional({ minimum: 0, maximum: 168 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(168)
  gracePeriodHours?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 90 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(90)
  defaultAfterDays?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 14 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(14)
  payoutOffsetDays?: number;

  @ApiPropertyOptional({ enum: ALLOCATION })
  @IsOptional()
  @IsIn(ALLOCATION)
  payoutAllocationMethod?: (typeof ALLOCATION)[number];

  @ApiPropertyOptional({ enum: COLLECTORS })
  @IsOptional()
  @IsIn(COLLECTORS)
  contributionCollector?: (typeof COLLECTORS)[number];

  @ApiPropertyOptional({ enum: SHORTFALL })
  @IsOptional()
  @IsIn(SHORTFALL)
  shortfallPolicy?: (typeof SHORTFALL)[number];

  @ApiPropertyOptional({ type: LateFeeDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => LateFeeDto)
  lateFee?: LateFeeDto;

  @ApiPropertyOptional({ enum: KYC })
  @IsOptional()
  @IsIn(KYC)
  minKycLevel?: (typeof KYC)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requiresJoinApproval?: boolean;

  @ApiPropertyOptional({ type: MembershipRequirementsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => MembershipRequirementsDto)
  membershipRequirements?: MembershipRequirementsDto;

  @ApiPropertyOptional({ type: PolicyNotesDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PolicyNotesDto)
  cancellationPolicy?: PolicyNotesDto;

  @ApiPropertyOptional({ type: ExitPolicyDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ExitPolicyDto)
  exitPolicy?: ExitPolicyDto;

  @ApiPropertyOptional({ type: AgreementDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => AgreementDto)
  agreement?: AgreementDto;

  @ApiPropertyOptional({
    type: PayToDto,
    nullable: true,
    description: 'ORGANIZER collector: the payout account members send the money to. null removes it.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => PayToDto)
  payTo?: PayToDto | null;
}

// ------------------------------------------------------------------ groups

/** Goal Ekub: what each member is saving for, and how much each wants to reach. */
export class GoalDto {
  @ApiProperty({ minLength: 3, maxLength: 120, example: 'School fees for September' })
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: '12000.00', description: 'Target per member, ETB' })
  @Matches(MONEY)
  amount!: string;
}

export class CreateGroupDto {
  @ApiProperty({ minLength: 3, maxLength: 120 })
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiProperty({ enum: ['PRIVATE', 'PUBLIC'] })
  @IsIn(['PRIVATE', 'PUBLIC'])
  visibility!: 'PRIVATE' | 'PUBLIC';

  @ApiProperty({ enum: ['TRACKING', 'PROVIDER_COLLECTED', 'PARTNER_HELD'] })
  @IsIn(['TRACKING', 'PROVIDER_COLLECTED', 'PARTNER_HELD'])
  operatingMode!: 'TRACKING' | 'PROVIDER_COLLECTED' | 'PARTNER_HELD';

  @ApiProperty({ type: RulesInputDto })
  @ValidateNested()
  @Type(() => RulesInputDto)
  rules!: RulesInputDto;

  @ApiPropertyOptional({ type: GoalDto, description: 'Makes this a goal Ekub' })
  @IsOptional()
  @ValidateNested()
  @Type(() => GoalDto)
  goal?: GoalDto;
}

export class UpdateGroupDto {
  @ApiPropertyOptional({ minLength: 3, maxLength: 120 })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ type: String, maxLength: 2000, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @ApiPropertyOptional({ type: RulesInputDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => RulesInputDto)
  rules?: RulesInputDto;

  @ApiPropertyOptional({
    type: GoalDto,
    nullable: true,
    description: 'Organizer only; null removes the goal',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => GoalDto)
  goal?: GoalDto | null;
}

export class ListGroupsQuery extends PageQuery {
  @ApiPropertyOptional({ enum: ['ORGANIZER', 'GROUP_ADMIN', 'MEMBER'] })
  @IsOptional()
  @IsIn(['ORGANIZER', 'GROUP_ADMIN', 'MEMBER'])
  role?: 'ORGANIZER' | 'GROUP_ADMIN' | 'MEMBER';

  @ApiPropertyOptional({ enum: GROUP_STATUSES })
  @IsOptional()
  @IsIn(GROUP_STATUSES)
  status?: (typeof GROUP_STATUSES)[number];
}

export class PositionAssignmentDto {
  @ApiProperty() @IsUUID() membershipId!: string;

  @ApiProperty({ minimum: 1, maximum: 500 })
  @IsInt()
  @Min(1)
  @Max(500)
  position!: number;
}

export class PositionsDto {
  @ApiPropertyOptional({ type: [PositionAssignmentDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => PositionAssignmentDto)
  assignments?: PositionAssignmentDto[];

  @ApiPropertyOptional({ enum: ['PREDETERMINED_ROTATION'] })
  @IsOptional()
  @IsIn(['PREDETERMINED_ROTATION'])
  method?: 'PREDETERMINED_ROTATION';

  @ApiPropertyOptional({ enum: ['JOIN_ORDER'] })
  @IsOptional()
  @IsIn(['JOIN_ORDER'])
  order?: 'JOIN_ORDER';
}

export class CancelGroupDto {
  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

// ------------------------------------------------------------------ memberships

export class ConfirmMembershipDto {
  @ApiProperty({ description: 'Hash of the agreement the member read' })
  @Matches(HEX64)
  agreementHash!: string;
}

export class ChangeRoleDto {
  @ApiProperty({ enum: ['GROUP_ADMIN', 'MEMBER'] })
  @IsIn(['GROUP_ADMIN', 'MEMBER'])
  role!: 'GROUP_ADMIN' | 'MEMBER';
}

export class RemoveMemberDto {
  @ApiProperty({ example: 'NON_RESPONSIVE' })
  @Matches(REASON_CODE)
  reasonCode!: string;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class AnnouncementDto {
  @ApiProperty({ minLength: 1, maxLength: 200 })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title!: string;

  @ApiProperty({ minLength: 1, maxLength: 5000 })
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  body!: string;
}

// ------------------------------------------------------------------ invitations

export class CreateInvitationDto {
  @ApiProperty({ enum: ['LINK', 'CODE', 'DIRECT'] })
  @IsIn(['LINK', 'CODE', 'DIRECT'])
  channel!: 'LINK' | 'CODE' | 'DIRECT';

  @ApiPropertyOptional({ description: 'DIRECT only', example: '0911223344' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 50 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  maxUses?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 336, default: 72 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(336)
  expiresInHours?: number;
}

export class InvitationSecretDto {
  @ApiPropertyOptional() @IsOptional() @Matches(TOKEN) token?: string;
  @ApiPropertyOptional({ example: 'K7Q2-M9XB' }) @IsOptional() @Matches(CODE) code?: string;
}

export class AcceptInvitationDto extends InvitationSecretDto {
  @ApiProperty() @Matches(HEX64) agreementHash!: string;
}

// ------------------------------------------------------------------ discovery and applications

export class DiscoveryQueryDto extends PageQuery {
  @ApiPropertyOptional({ maxLength: 60 }) @IsOptional() @IsString() @MaxLength(60) q?: string;
  @ApiPropertyOptional({ example: '500.00' }) @IsOptional() @Matches(MONEY) minAmount?: string;
  @ApiPropertyOptional({ example: '5000.00' }) @IsOptional() @Matches(MONEY) maxAmount?: string;

  @ApiPropertyOptional({ enum: FREQUENCIES })
  @IsOptional()
  @IsIn(FREQUENCIES)
  frequency?: (typeof FREQUENCIES)[number];

  @ApiPropertyOptional() @IsOptional() @Matches(DATE) startsAfter?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE) startsBefore?: string;

  @ApiPropertyOptional() @IsOptional() @Transform(toBool) @IsBoolean() hasCapacity?: boolean;

  @ApiPropertyOptional({ description: 'Always true: only verified groups are listed' })
  @IsOptional()
  @Transform(toBool)
  @IsBoolean()
  verifiedOnly?: boolean;

  @ApiPropertyOptional({ enum: ['startDate', 'amount', '-createdAt', 'capacity'] })
  @IsOptional()
  @IsIn(['startDate', 'amount', '-createdAt', 'capacity'])
  sort?: 'startDate' | 'amount' | '-createdAt' | 'capacity';
}

export class ApplyDto {
  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  message?: string;

  @ApiProperty() @Matches(HEX64) agreementHash!: string;

  @ApiPropertyOptional({ description: "Referral code from a member's shared link (?ref=)", maxLength: 60 })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  ref?: string;
}

export class ApplicationsQuery extends PageQuery {
  @ApiPropertyOptional({ enum: APPLICATION_STATUSES })
  @IsOptional()
  @IsIn(APPLICATION_STATUSES)
  status?: (typeof APPLICATION_STATUSES)[number];
}

export class RejectApplicationDto extends RemoveMemberDto {}

// ------------------------------------------------------------------ rule changes

export class ProposeRuleChangeDto {
  @ApiProperty({ type: RulesInputDto })
  @ValidateNested()
  @Type(() => RulesInputDto)
  changes!: RulesInputDto;

  @ApiProperty({ minLength: 3, maxLength: 2000 })
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  reason!: string;

  @ApiPropertyOptional({ enum: ['UNANIMOUS', 'SUPERMAJORITY'] })
  @IsOptional()
  @IsIn(['UNANIMOUS', 'SUPERMAJORITY'])
  consentRequirement?: 'UNANIMOUS' | 'SUPERMAJORITY';
}

export class ConsentDto {
  @ApiProperty({ enum: ['ACCEPT', 'REJECT'] })
  @IsIn(['ACCEPT', 'REJECT'])
  decision!: 'ACCEPT' | 'REJECT';

  @ApiProperty({ description: 'Hash of the proposed version the member saw' })
  @Matches(HEX64)
  agreementHash!: string;
}

// ------------------------------------------------------------------ admin

export class AdminGroupQueryDto extends PageQuery {
  @ApiPropertyOptional({ enum: GROUP_STATUSES })
  @IsOptional()
  @IsIn(GROUP_STATUSES)
  status?: (typeof GROUP_STATUSES)[number];
  @ApiPropertyOptional({ enum: ['PRIVATE', 'PUBLIC'] })
  @IsOptional()
  @IsIn(['PRIVATE', 'PUBLIC'])
  visibility?: 'PRIVATE' | 'PUBLIC';

  @ApiPropertyOptional({ enum: ['UNVERIFIED', 'PENDING', 'VERIFIED', 'REVOKED'] })
  @IsOptional()
  @IsIn(['UNVERIFIED', 'PENDING', 'VERIFIED', 'REVOKED'])
  verificationStatus?: 'UNVERIFIED' | 'PENDING' | 'VERIFIED' | 'REVOKED';

  @ApiPropertyOptional({ description: 'true: only company-run Ekubs; false: only organizer-run' })
  @IsOptional()
  @Transform(toBool)
  @IsBoolean()
  managed?: boolean;

  @ApiPropertyOptional({ maxLength: 120 }) @IsOptional() @IsString() @MaxLength(120) q?: string;
}

export class AdminNoteDto {
  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class AdminReasonDto {
  @ApiProperty({ minLength: 3, maxLength: 500 })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

// ------------------------------------------------------------------ responses

export class MoneyResponse {
  @ApiProperty({ example: '1000.00' }) amount!: string;
  @ApiProperty({ enum: ['ETB'] }) currency!: 'ETB';
}

export class OrganizerSummary {
  @ApiProperty() displayName!: string;
  @ApiProperty() verified!: boolean;
}

export class FeeDisclosure {
  @ApiProperty() en!: string;
  @ApiProperty() am!: string;
  @ApiPropertyOptional() om?: string;
}

export class PlatformFeeItem {
  @ApiProperty({ example: '2% (min 10.00 ETB)' }) label!: string;
  @ApiProperty({ type: FeeDisclosure }) disclosure!: FeeDisclosure;
  @ApiProperty({
    type: MoneyResponse,
    nullable: true,
    description: 'What this charge would be on one full round',
  })
  exampleAmount!: MoneyResponse | null;
}

export class PlatformFeesExample {
  @ApiProperty({ type: MoneyResponse, description: 'One full round: contribution × members' })
  pot!: MoneyResponse;
  @ApiProperty({ type: MoneyResponse, description: 'What the person whose turn it is receives' })
  youReceive!: MoneyResponse;
}

export class PlatformFeesResponse {
  @ApiProperty({ type: PlatformFeeItem, nullable: true, description: 'Taken from each payout' })
  payoutServiceFee!: PlatformFeeItem | null;
  @ApiProperty({ type: PlatformFeeItem, nullable: true, description: 'Set aside to cover defaults' })
  guaranteeFund!: PlatformFeeItem | null;
  @ApiProperty({
    type: PlatformFeeItem,
    nullable: true,
    description: 'The platform keeps this part of late fees',
  })
  lateFeeShare!: PlatformFeeItem | null;
  @ApiProperty({ type: PlatformFeesExample }) example!: PlatformFeesExample;
}

export class RulesResponse {
  @ApiProperty() version!: number;
  @ApiProperty({ enum: ['DRAFT', 'ACTIVE', 'SUPERSEDED', 'REJECTED'] }) status!: string;
  @ApiProperty({ type: MoneyResponse }) contribution!: MoneyResponse;
  @ApiProperty({ enum: FREQUENCIES }) frequency!: string;
  @ApiProperty() maxMembers!: number;
  @ApiProperty() numberOfRounds!: number;
  @ApiProperty() startDate!: string;
  @ApiProperty() timezone!: string;
  @ApiProperty({ type: DeadlineDto }) deadline!: { offsetDays: number; localTime: string };
  @ApiProperty() gracePeriodHours!: number;
  @ApiProperty() defaultAfterDays!: number;
  @ApiProperty() payoutOffsetDays!: number;
  @ApiProperty({ enum: ALLOCATION }) payoutAllocationMethod!: string;
  @ApiProperty({ enum: COLLECTORS }) contributionCollector!: string;
  @ApiProperty({ enum: SHORTFALL }) shortfallPolicy!: string;
  @ApiProperty({ type: Object }) lateFee!: {
    type: string;
    amount: MoneyResponse | null;
    basisPoints: number | null;
  };
  @ApiProperty({ enum: KYC }) minKycLevel!: string;
  @ApiProperty() requiresJoinApproval!: boolean;
  @ApiProperty({ type: MembershipRequirementsDto }) membershipRequirements!: object;
  @ApiProperty({ type: PolicyNotesDto }) cancellationPolicy!: object;
  @ApiProperty({ type: ExitPolicyDto }) exitPolicy!: object;
  @ApiProperty({ type: Object, description: '{ locale, text, hash }' }) agreement!: {
    locale: string;
    text: string;
    hash: string;
  };
  @ApiProperty({ type: PayToResponse, nullable: true }) payTo!: PayToResponse | null;
  @ApiProperty({
    type: PlatformFeesResponse,
    nullable: true,
    description: 'Company-managed Ekubs only: every charge, shown before joining',
  })
  platformFees!: PlatformFeesResponse | null;
}

export class MyMembershipSummary {
  @ApiProperty() id!: string;
  @ApiProperty() role!: string;
  @ApiProperty() status!: string;
  @ApiProperty({ nullable: true, type: Number }) position!: number | null;
}

export class GroupProgress {
  @ApiProperty({ nullable: true, type: Number }) currentRound!: number | null;
  @ApiProperty() roundsCompleted!: number;
}

export class GoalResponse {
  @ApiProperty() name!: string;
  @ApiProperty({ type: MoneyResponse, description: 'Target per member' }) amount!: MoneyResponse;
  @ApiProperty({ description: 'One payout reaches the target' }) payoutCoversGoal!: boolean;
}

export class GoalProgressResponse {
  @ApiProperty({ description: "The goal's name" }) name!: string;
  @ApiProperty({ enum: ['MINE', 'GROUP'], description: "The member's own goal, or the group's" })
  source!: 'MINE' | 'GROUP';
  @ApiProperty({ type: MoneyResponse }) target!: MoneyResponse;
  @ApiProperty({ type: MoneyResponse, description: 'Settled contributions so far' }) saved!: MoneyResponse;
  @ApiProperty({ type: MoneyResponse, description: 'Still to save to reach the target (never negative)' })
  left!: MoneyResponse;
  @ApiProperty({ minimum: 0, maximum: 100 }) percent!: number;
  @ApiProperty() reached!: boolean;
}

export class GroupResponse {
  @ApiProperty({ enum: ['MEMBER', 'PREVIEW'] }) access!: 'MEMBER' | 'PREVIEW';
  @ApiProperty() id!: string;
  @ApiProperty({ example: 'EKB-7KQ2M9' }) referenceCode!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ nullable: true, type: String }) description!: string | null;
  @ApiProperty({ enum: ['PRIVATE', 'PUBLIC'] }) visibility!: string;
  @ApiProperty({ enum: GROUP_STATUSES }) status!: string;
  @ApiProperty() operatingMode!: string;
  @ApiProperty() verificationStatus!: string;
  @ApiProperty({ type: OrganizerSummary }) organizer!: OrganizerSummary;
  @ApiProperty({ type: RulesResponse }) rules!: RulesResponse;
  @ApiProperty({ type: MoneyResponse }) payoutPerRound!: MoneyResponse;
  @ApiProperty() memberCount!: number;
  @ApiProperty({ type: MyMembershipSummary, nullable: true }) myMembership!: MyMembershipSummary | null;
  @ApiProperty({ type: GroupProgress, nullable: true }) progress!: GroupProgress | null;
  @ApiProperty({ type: GoalResponse, nullable: true }) goal!: GoalResponse | null;
  @ApiProperty({
    type: GoalProgressResponse,
    nullable: true,
    description: "The caller's progress, when they or the group set a goal",
  })
  myGoalProgress!: GoalProgressResponse | null;
  @ApiProperty({ nullable: true, type: Date }) activatedAt!: Date | null;
  @ApiProperty({ type: [String] }) allowedActions!: string[];
  @ApiProperty({ example: 'W/"4"' }) etag!: string;
}

export class GroupListItem {
  @ApiProperty() id!: string;
  @ApiProperty() referenceCode!: string;
  @ApiProperty() name!: string;
  @ApiProperty() visibility!: string;
  @ApiProperty() status!: string;
  @ApiProperty() operatingMode!: string;
  @ApiProperty({ type: MoneyResponse }) contribution!: MoneyResponse;
  @ApiProperty() frequency!: string;
  @ApiProperty() maxMembers!: number;
  @ApiProperty() memberCount!: number;
  @ApiProperty() startDate!: string;
  @ApiProperty({ type: MyMembershipSummary }) myMembership!: MyMembershipSummary;
}

export class GroupPage {
  @ApiProperty({ type: [GroupListItem] }) data!: GroupListItem[];
  @ApiProperty({ type: PageInfo }) page!: PageInfo;
}

export class RoundSummary {
  @ApiProperty() id!: string;
  @ApiProperty() roundNumber!: number;
  @ApiProperty() status!: string;
  @ApiProperty() startsAt!: Date;
  @ApiProperty() contributionDeadline!: Date;
  @ApiProperty() scheduledPayoutAt!: Date;
  @ApiProperty({ nullable: true, type: String }) recipientMembershipId!: string | null;
}

export class ActivationResponse extends GroupResponse {
  @ApiProperty({ type: [RoundSummary] }) rounds!: RoundSummary[];
}

export class PositionsResponse {
  @ApiProperty({ type: [PositionAssignmentDto] }) positions!: PositionAssignmentDto[];
}

export class MembershipResponse {
  @ApiProperty() id!: string;
  @ApiProperty() groupId!: string;
  @ApiProperty() role!: string;
  @ApiProperty() status!: string;
  @ApiProperty() joinSource!: string;
  @ApiProperty({ nullable: true, type: Number }) position!: number | null;
  @ApiProperty({ nullable: true, type: Date }) agreedAt!: Date | null;
  @ApiProperty({ nullable: true, type: String }) agreementHash!: string | null;
  @ApiProperty() createdAt!: Date;
}

export class MemberResponse {
  @ApiProperty() membershipId!: string;
  @ApiProperty() displayName!: string;
  @ApiProperty() role!: string;
  @ApiProperty() status!: string;
  @ApiProperty({ nullable: true, type: Number }) position!: number | null;
  @ApiProperty() joinedAt!: Date;
  @ApiProperty({ enum: ['GOOD', 'LATE', 'DEFAULTED'] }) standing!: string;
  @ApiProperty({ type: TrustResponse, description: 'Across all their Ekubs' }) trust!: TrustResponse;
  @ApiProperty({ nullable: true, type: String, description: 'Organizer and group admins only' })
  phoneMasked!: string | null;
}

export class DrawEntryResponse {
  @ApiProperty() membershipId!: string;
  @ApiProperty() displayName!: string;
}

export class DrawnPositionResponse extends DrawEntryResponse {
  @ApiProperty() position!: number;
  @ApiProperty({ description: 'SHA-256("<seed>:<membershipId>")' }) ticket!: string;
}

export class DrawResponse {
  @ApiProperty() id!: string;
  @ApiProperty() drawnAt!: Date;
  @ApiProperty({ description: '32 random bytes (hex), published so anyone can recompute the result' })
  seed!: string;
  @ApiProperty({ type: [Number], description: 'The free turns that were drawn for' }) positions!: number[];
  @ApiProperty({ type: [DrawEntryResponse] }) participants!: DrawEntryResponse[];
  @ApiProperty({ type: [DrawnPositionResponse] }) result!: DrawnPositionResponse[];
}

export class DrawsResponse {
  @ApiProperty({ enum: ALLOCATION }) method!: string;
  @ApiProperty() howToCheck!: string;
  @ApiProperty({ description: 'The caller may hold the draw now' }) canDraw!: boolean;
  @ApiProperty({ type: [String], description: 'NOT_FULL | NOT_ALL_CONFIRMED | ALREADY_DRAWN' })
  waitingFor!: string[];
  @ApiProperty({ type: [DrawResponse], description: 'Newest first' }) draws!: DrawResponse[];
}

export class AnnouncementResponse {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty() body!: string;
  @ApiProperty({ type: Object, description: '{ displayName }' }) author!: { displayName: string };
  @ApiProperty() publishedAt!: Date;
}

export class AnnouncementPage {
  @ApiProperty({ type: [AnnouncementResponse] }) data!: AnnouncementResponse[];
  @ApiProperty({ type: PageInfo }) page!: PageInfo;
}

export class InvitationResponse {
  @ApiProperty() id!: string;
  @ApiProperty() groupId!: string;
  @ApiProperty({ enum: ['LINK', 'CODE', 'DIRECT'] }) channel!: string;
  @ApiProperty() status!: string;
  @ApiProperty({ nullable: true, type: String }) inviteePhoneMasked!: string | null;
  @ApiProperty() maxUses!: number;
  @ApiProperty() useCount!: number;
  @ApiProperty() expiresAt!: Date;
  @ApiProperty() createdAt!: Date;
}

export class CreatedInvitationResponse extends InvitationResponse {
  @ApiPropertyOptional({ description: 'LINK only; shown once' }) link?: string;
  @ApiPropertyOptional({ description: 'LINK only: the link as a QR code (SVG) to show or print' })
  qrSvg?: string;
  @ApiPropertyOptional({ description: 'LINK only: opens Telegram to share the link' })
  telegramShareUrl?: string;
  @ApiPropertyOptional({ description: 'CODE only; shown once' }) code?: string;
}

export class InvitationPreviewResponse {
  @ApiProperty() groupId!: string;
  @ApiProperty() referenceCode!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ nullable: true, type: String }) description!: string | null;
  @ApiProperty() status!: string;
  @ApiProperty({ type: OrganizerSummary }) organizer!: OrganizerSummary;
  @ApiProperty({ type: RulesResponse }) rules!: RulesResponse;
  @ApiProperty({ type: MoneyResponse }) payoutPerRound!: MoneyResponse;
  @ApiProperty() capacityLeft!: number;
  @ApiProperty() expiresAt!: Date;
}

export class DiscoveryOrganizer extends OrganizerSummary {
  @ApiProperty() groupsCompleted!: number;
}

export class DiscoveryItem {
  @ApiProperty() id!: string;
  @ApiProperty() referenceCode!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ nullable: true, type: String }) description!: string | null;
  @ApiProperty({ type: MoneyResponse }) contribution!: MoneyResponse;
  @ApiProperty() frequency!: string;
  @ApiProperty() maxMembers!: number;
  @ApiProperty() availableSlots!: number;
  @ApiProperty() startDate!: string;
  @ApiProperty({ type: MoneyResponse }) payoutPerRound!: MoneyResponse;
  @ApiProperty({ type: DiscoveryOrganizer }) organizer!: DiscoveryOrganizer;
  @ApiProperty() verificationStatus!: string;
  @ApiProperty() minKycLevel!: string;
  @ApiProperty({ description: 'A paid featured listing is running' }) featured!: boolean;
  @ApiProperty({ type: GoalResponse, nullable: true, description: 'Goal Ekubs: what members save for' })
  goal!: GoalResponse | null;
}

export class DiscoveryPage {
  @ApiProperty({
    type: [DiscoveryItem],
    description: 'Up to 3 featured Ekubs matching the filters, first page only; shown above the list',
  })
  featured!: DiscoveryItem[];
  @ApiProperty({ type: [DiscoveryItem] }) data!: DiscoveryItem[];
  @ApiProperty({ type: PageInfo }) page!: PageInfo;
}

export class DiscoveryDetail extends DiscoveryItem {
  @ApiProperty({ type: RulesResponse }) rules!: RulesResponse;
}

export class EligibilityCheckResponse {
  @ApiProperty() code!: string;
  @ApiProperty() passed!: boolean;
  @ApiProperty() message!: string;
}

export class EligibilityResponse {
  @ApiProperty() eligible!: boolean;
  @ApiProperty({ type: [EligibilityCheckResponse] }) checks!: EligibilityCheckResponse[];
}

export class ApplicationResponse {
  @ApiProperty() id!: string;
  @ApiProperty() groupId!: string;
  @ApiProperty() groupName!: string;
  @ApiProperty({ enum: APPLICATION_STATUSES }) status!: string;
  @ApiProperty({ nullable: true, type: Number }) waitlistPosition!: number | null;
  @ApiProperty({ nullable: true, type: String }) message!: string | null;
  @ApiProperty({ nullable: true, type: String }) decisionReasonCode!: string | null;
  @ApiProperty({ nullable: true, type: Date }) expiresAt!: Date | null;
  @ApiProperty() createdAt!: Date;
}

export class ApplicationPage {
  @ApiProperty({ type: [ApplicationResponse] }) data!: ApplicationResponse[];
  @ApiProperty({ type: PageInfo }) page!: PageInfo;
}

export class ApplicantSummary {
  @ApiProperty() displayName!: string;
  @ApiProperty() kycLevel!: string;
  @ApiProperty() verified!: boolean;
  @ApiProperty() groupsCompleted!: number;
  @ApiProperty({ type: TrustResponse }) trust!: TrustResponse;
}

export class GroupApplicationItem {
  @ApiProperty() id!: string;
  @ApiProperty() status!: string;
  @ApiProperty({ nullable: true, type: Number }) waitlistPosition!: number | null;
  @ApiProperty({ nullable: true, type: String }) message!: string | null;
  @ApiProperty() submittedAt!: Date;
  @ApiProperty({ type: ApplicantSummary }) applicant!: ApplicantSummary;
}

export class GroupApplicationPage {
  @ApiProperty({ type: [GroupApplicationItem] }) data!: GroupApplicationItem[];
  @ApiProperty({ type: PageInfo }) page!: PageInfo;
}

/** Staff view of an applicant: the same, plus which Ekub they asked to join. */
export class StaffApplicationItem extends GroupApplicationItem {
  @ApiProperty() groupId!: string;
  @ApiProperty() groupName!: string;
}

export class StaffApplicationPage {
  @ApiProperty({ type: [StaffApplicationItem] }) data!: StaffApplicationItem[];
  @ApiProperty({ type: PageInfo }) page!: PageInfo;
}

export class RecipientSummary {
  @ApiProperty() membershipId!: string;
  @ApiProperty() displayName!: string;
}

export class RoundStateCounts {
  @ApiProperty() paid!: number;
  @ApiProperty({ description: 'Recorded and waiting for confirmation' }) checking!: number;
  @ApiProperty() late!: number;
  @ApiProperty({ description: 'Not paid yet, not late' }) due!: number;
}

export class RoundResponse {
  @ApiProperty() id!: string;
  @ApiProperty() roundNumber!: number;
  @ApiProperty() status!: string;
  @ApiProperty() startsAt!: Date;
  @ApiProperty() contributionDeadline!: Date;
  @ApiProperty() graceEndsAt!: Date;
  @ApiProperty() scheduledPayoutAt!: Date;
  @ApiProperty({ type: RecipientSummary, nullable: true }) recipient!: RecipientSummary | null;
  @ApiProperty({ type: MoneyResponse }) expectedPool!: MoneyResponse;
  @ApiProperty({ type: MoneyResponse }) collected!: MoneyResponse;
  @ApiProperty() settledCount!: number;
  @ApiProperty() outstandingCount!: number;
  @ApiProperty({ type: RoundStateCounts }) states!: RoundStateCounts;
}

export class RoundObligationSummary {
  @ApiProperty() membershipId!: string;
  @ApiProperty() displayName!: string;
  @ApiProperty() status!: string;
  @ApiProperty({
    enum: PAYMENT_STATES,
    nullable: true,
    description: 'What to show next to the name: PAID, CHECKING (waiting for confirmation), LATE, DUE',
  })
  state!: PaymentState | null;
  @ApiProperty() isLate!: boolean;
  @ApiProperty({ nullable: true, type: Date }) settledAt!: Date | null;
}

export class RoundDetailResponse extends RoundResponse {
  @ApiProperty({ type: [RoundObligationSummary] }) obligations!: RoundObligationSummary[];
}

export class ConsentTally {
  @ApiProperty() eligible!: number;
  @ApiProperty() accepted!: number;
  @ApiProperty() rejected!: number;
}

export class RuleChangeResponse {
  @ApiProperty() id!: string;
  @ApiProperty() groupId!: string;
  @ApiProperty({ enum: ['OPEN', 'APPROVED', 'REJECTED', 'EXPIRED', 'WITHDRAWN'] }) status!: string;
  @ApiProperty() reason!: string;
  @ApiProperty({ enum: ['UNANIMOUS', 'SUPERMAJORITY'] }) consentRequirement!: string;
  @ApiProperty({ type: [String] }) changedFields!: string[];
  @ApiProperty({ type: RulesResponse }) proposedRules!: RulesResponse;
  @ApiProperty({ type: ConsentTally }) tally!: ConsentTally;
  @ApiProperty({ nullable: true, enum: ['ACCEPT', 'REJECT'] }) myDecision!: string | null;
  @ApiProperty() expiresAt!: Date;
  @ApiProperty({ nullable: true, type: Date }) decidedAt!: Date | null;
  @ApiProperty() createdAt!: Date;
}

export class AdminGroupListItem {
  @ApiProperty() id!: string;
  @ApiProperty() referenceCode!: string;
  @ApiProperty() name!: string;
  @ApiProperty() visibility!: string;
  @ApiProperty() status!: string;
  @ApiProperty() operatingMode!: string;
  @ApiProperty() verificationStatus!: string;
  @ApiProperty() managedByPlatform!: boolean;
  @ApiProperty() memberCount!: number;
  @ApiProperty({ nullable: true, type: Number }) maxMembers!: number | null;
  @ApiProperty({ type: MoneyResponse, nullable: true }) contribution!: MoneyResponse | null;
  @ApiProperty() createdAt!: Date;
}

export class AdminGroupPage {
  @ApiProperty({ type: [AdminGroupListItem] }) data!: AdminGroupListItem[];
  @ApiProperty({ type: PageInfo }) page!: PageInfo;
}

export class AdminGroupMember {
  @ApiProperty() membershipId!: string;
  @ApiProperty() userId!: string;
  @ApiProperty() displayName!: string;
  @ApiProperty({ nullable: true, type: String }) phoneMasked!: string | null;
  @ApiProperty() kycLevel!: string;
  @ApiProperty() userStatus!: string;
  @ApiProperty() role!: string;
  @ApiProperty() status!: string;
  @ApiProperty({ nullable: true, type: Number }) position!: number | null;
  @ApiProperty() joinedAt!: Date;
}

export class AdminGroupDetail {
  @ApiProperty() id!: string;
  @ApiProperty() referenceCode!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ nullable: true, type: String }) description!: string | null;
  @ApiProperty() visibility!: string;
  @ApiProperty() status!: string;
  @ApiProperty({ nullable: true, type: String }) statusReason!: string | null;
  @ApiProperty() operatingMode!: string;
  @ApiProperty() verificationStatus!: string;
  @ApiProperty({ description: 'Run by Digital Ekub: staff organise, members pay the company' })
  managedByPlatform!: boolean;
  @ApiProperty() organizerId!: string;
  @ApiProperty() memberCount!: number;
  @ApiProperty({ type: RulesResponse }) rules!: RulesResponse;
  @ApiProperty({ type: [AdminGroupMember] }) members!: AdminGroupMember[];
  @ApiProperty({ nullable: true, type: Date }) activatedAt!: Date | null;
  @ApiProperty() createdAt!: Date;
}
