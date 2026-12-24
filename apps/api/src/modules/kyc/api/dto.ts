import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DocumentType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { PageInfo, PageQuery } from '../../../common/http/pagination';
import { KYC_REASON_CODES, LIVENESS_MOVES } from '../domain/requirements';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class VerificationDocumentDto {
  @ApiProperty({ enum: DocumentType })
  @IsIn(Object.values(DocumentType))
  type!: DocumentType;

  @ApiProperty()
  @IsUUID()
  fileId!: string;

  @ApiPropertyOptional({ maxLength: 40 })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9 -]{4,40}$/)
  documentNumber?: string;

  @ApiPropertyOptional({ example: '2022-03-01' })
  @IsOptional()
  @Matches(DATE)
  issuedOn?: string;

  @ApiPropertyOptional({ example: '2032-03-01' })
  @IsOptional()
  @Matches(DATE)
  expiresOn?: string;

  @ApiPropertyOptional({ enum: LIVENESS_MOVES, description: 'LIVENESS_FRAME only: the move it shows' })
  @IsOptional()
  @IsIn(LIVENESS_MOVES)
  livenessMove?: string;
}

export class SubmitVerificationDto {
  @ApiProperty({ enum: ['L1_BASIC', 'L2_VERIFIED'] })
  @IsIn(['L1_BASIC', 'L2_VERIFIED'])
  targetLevel!: 'L1_BASIC' | 'L2_VERIFIED';

  @ApiProperty({ type: [VerificationDocumentDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => VerificationDocumentDto)
  documents!: VerificationDocumentDto[];

  @ApiPropertyOptional({ description: 'The live face check whose frames are among the documents' })
  @IsOptional()
  @IsUUID()
  livenessCheckId?: string;
}

export class LivenessCheckResponse {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: LIVENESS_MOVES, isArray: true }) moves!: string[];
  @ApiProperty() expiresAt!: Date;
}

export class ReasonResponse {
  @ApiProperty() code!: string;
  @ApiProperty() message!: string;
}

export class DocumentTypeResponse {
  @ApiProperty({ enum: DocumentType }) type!: string;
}

export class VerificationResponse {
  @ApiProperty() id!: string;
  @ApiProperty() status!: string;
  @ApiProperty() targetLevel!: string;
  @ApiProperty({ nullable: true, type: Date }) submittedAt!: Date | null;
  @ApiProperty({ nullable: true, type: Date }) decidedAt!: Date | null;
  @ApiProperty({ type: ReasonResponse, nullable: true }) rejectionReason!: ReasonResponse | null;
  @ApiProperty({ type: [String] }) requiredDocuments!: string[];
  @ApiProperty({ type: [DocumentTypeResponse] }) documents!: DocumentTypeResponse[];
}

export class VerificationStatusResponse {
  @ApiProperty({ enum: ['L0_PHONE', 'L1_BASIC', 'L2_VERIFIED'] }) currentLevel!: string;
  @ApiProperty({ type: VerificationResponse, nullable: true }) latest!: VerificationResponse | null;
  @ApiProperty({ type: [VerificationResponse] }) history!: VerificationResponse[];
}

// --- admin -----------------------------------------------------------------

export class KycQueueQuery extends PageQuery {
  @ApiPropertyOptional({ enum: ['SUBMITTED', 'IN_REVIEW'] })
  @IsOptional()
  @IsIn(['SUBMITTED', 'IN_REVIEW'])
  status?: 'SUBMITTED' | 'IN_REVIEW';
}

export class KycApplicantSummary {
  @ApiProperty() userId!: string;
  @ApiProperty({ nullable: true, type: String }) phoneMasked!: string | null;
  @ApiProperty() kycLevel!: string;
}

export class KycQueueItem {
  @ApiProperty() id!: string;
  @ApiProperty() status!: string;
  @ApiProperty() targetLevel!: string;
  @ApiProperty({ nullable: true, type: Date }) submittedAt!: Date | null;
  @ApiProperty({ type: KycApplicantSummary }) applicant!: KycApplicantSummary;
  @ApiProperty({ type: [String] }) documentTypes!: string[];
  @ApiProperty({ nullable: true, type: String }) claimedById!: string | null;
  @ApiProperty() openRiskEvents!: number;
}

export class KycQueuePage {
  @ApiProperty({ type: [KycQueueItem] }) data!: KycQueueItem[];
  @ApiProperty({ type: PageInfo }) page!: PageInfo;
}

export class KycApplicantDetail extends KycApplicantSummary {
  @ApiProperty({ nullable: true, type: String }) givenName!: string | null;
  @ApiProperty({ nullable: true, type: String }) fatherName!: string | null;
  @ApiProperty({ nullable: true, type: String }) grandfatherName!: string | null;
  @ApiProperty({ nullable: true, type: String }) dateOfBirth!: string | null;
}

export class KycDocumentDetail {
  @ApiProperty() id!: string;
  @ApiProperty() type!: string;
  @ApiProperty({ nullable: true, type: String }) issuedOn!: string | null;
  @ApiProperty({ nullable: true, type: String }) expiresOn!: string | null;
  @ApiProperty({ nullable: true, type: String }) documentNumberMasked!: string | null;
  @ApiProperty() duplicateElsewhere!: boolean;
  @ApiProperty({ nullable: true, type: String, description: 'LIVENESS_FRAME: the move it shows' })
  livenessMove!: string | null;
}

export class KycLiveCheckDetail {
  @ApiProperty({ enum: LIVENESS_MOVES, isArray: true }) moves!: string[];
  @ApiProperty() startedAt!: Date;
  @ApiProperty() submittedAt!: Date;
}

export class KycReviewEntry {
  @ApiProperty() action!: string;
  @ApiProperty() reviewerId!: string;
  @ApiProperty({ nullable: true, type: String }) reasonCode!: string | null;
  @ApiProperty({ nullable: true, type: String }) note!: string | null;
  @ApiProperty() createdAt!: Date;
}

export class KycCaseResponse {
  @ApiProperty() id!: string;
  @ApiProperty() status!: string;
  @ApiProperty() targetLevel!: string;
  @ApiProperty({ nullable: true, type: Date }) submittedAt!: Date | null;
  @ApiProperty({ nullable: true, type: Date }) decidedAt!: Date | null;
  @ApiProperty({ type: KycApplicantDetail }) applicant!: KycApplicantDetail;
  @ApiProperty({ type: [KycDocumentDetail] }) documents!: KycDocumentDetail[];
  @ApiProperty({
    type: KycLiveCheckDetail,
    nullable: true,
    description: 'The live face check, when the app did one; null for photos only',
  })
  liveCheck!: KycLiveCheckDetail | null;
  @ApiProperty({ type: [KycReviewEntry] }) reviews!: KycReviewEntry[];
}

export class KycDecisionDto {
  @ApiProperty({ enum: Object.keys(KYC_REASON_CODES) })
  @IsIn(Object.keys(KYC_REASON_CODES))
  reasonCode!: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class KycApproveDto {
  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class ViewUrlResponse {
  @ApiProperty() url!: string;
  @ApiProperty() expiresAt!: Date;
}
