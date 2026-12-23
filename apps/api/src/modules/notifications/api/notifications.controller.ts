import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import type { NotificationChannel } from '@prisma/client';
import { PageInfo, pageLimit, PageQuery } from '../../../common/http/pagination';
import { Authenticated, CurrentPrincipal, ProxyAllowed } from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { NotificationsService } from '../application/notifications.service';
import { CATEGORIES } from '../domain/catalog';

class InboxQuery extends PageQuery {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  unreadOnly?: boolean;
}

class NotificationView {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: CATEGORIES }) category!: string;
  @ApiProperty() templateKey!: string;
  @ApiProperty() title!: string;
  @ApiProperty() body!: string;
  @ApiProperty() createdAt!: Date;
  @ApiProperty({ nullable: true, type: Date }) readAt!: Date | null;
}

class InboxResponse {
  @ApiProperty({ type: [NotificationView] }) data!: NotificationView[];
  @ApiProperty() page!: PageInfo;
  @ApiProperty() unreadCount!: number;
}

class PreferenceItem {
  @ApiProperty({ enum: CATEGORIES })
  @IsIn([...CATEGORIES])
  category!: string;

  @ApiProperty({ enum: ['PUSH', 'SMS'] })
  @IsIn(['PUSH', 'SMS'])
  channel!: NotificationChannel;

  @ApiProperty()
  @IsBoolean()
  enabled!: boolean;
}

class PreferenceView extends PreferenceItem {
  @ApiProperty({ description: 'Mandatory channel that cannot be switched off' }) locked!: boolean;
}

class PreferencesResponse {
  @ApiProperty({ type: [PreferenceView] }) data!: PreferenceView[];
}

class UpdatePreferencesDto {
  @ApiProperty({ type: [PreferenceItem] })
  @ValidateNested({ each: true })
  @Type(() => PreferenceItem)
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  items!: PreferenceItem[];
}

class PushTokenDto {
  @ApiProperty({ description: 'FCM registration token of this device' })
  @IsString()
  @MaxLength(4096)
  @Matches(/^[A-Za-z0-9:_\-.]+$/)
  fcmToken!: string;
}

@ApiTags('notifications')
@ApiBearerAuth()
@Controller()
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get('notifications')
  @ProxyAllowed()
  @Authenticated()
  @ApiOkResponse({ type: InboxResponse })
  inbox(@CurrentPrincipal() principal: Principal, @Query() q: InboxQuery): Promise<InboxResponse> {
    return this.notifications.inbox(principal, {
      cursor: q.cursor,
      limit: pageLimit(q),
      unreadOnly: q.unreadOnly,
    }) as Promise<InboxResponse>;
  }

  @Post('notifications/read-all')
  @Authenticated()
  @HttpCode(204)
  @ApiNoContentResponse()
  async readAll(@CurrentPrincipal() principal: Principal): Promise<void> {
    await this.notifications.markAllRead(principal);
  }

  @Post('notifications/:id/read')
  @Authenticated()
  @HttpCode(204)
  @ApiNoContentResponse()
  async read(
    @CurrentPrincipal() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.notifications.markRead(principal, id);
  }

  @Get('users/me/notification-preferences')
  @Authenticated()
  @ApiOkResponse({ type: PreferencesResponse })
  preferences(@CurrentPrincipal() principal: Principal): Promise<PreferencesResponse> {
    return this.notifications.preferences(principal);
  }

  @Put('users/me/notification-preferences')
  @Authenticated()
  @ApiOkResponse({ type: PreferencesResponse })
  updatePreferences(
    @CurrentPrincipal() principal: Principal,
    @Body() dto: UpdatePreferencesDto,
  ): Promise<PreferencesResponse> {
    return this.notifications.updatePreferences(principal, dto.items);
  }

  @Put('devices/current/push-token')
  @Authenticated()
  @HttpCode(204)
  @ApiNoContentResponse()
  async pushToken(@CurrentPrincipal() principal: Principal, @Body() dto: PushTokenDto): Promise<void> {
    await this.notifications.setPushToken(principal, dto.fcmToken);
  }
}
