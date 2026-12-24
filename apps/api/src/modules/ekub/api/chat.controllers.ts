import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { RateLimit } from '../../../common/rate-limit/rate-limit';
import { Authenticated, CurrentPrincipal } from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { ChatService } from '../application/chat.service';
import {
  ChatMessageResponse,
  ChatPageResponse,
  ChatQueryDto,
  ChatReadDto,
  ChatReadResponse,
  SendChatMessageDto,
} from './dto';

/** The Ekub's group chat (members only). Phones poll with `after` while the chat is open. */
@ApiTags('ekubs')
@ApiBearerAuth()
@Controller('ekubs/:id/chat')
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Get()
  @Authenticated()
  // Polling every few seconds while the chat is open, across a member's Ekubs.
  @RateLimit({ name: 'chat-read-user', limit: 90, windowSeconds: 60, by: 'user' })
  @ApiOkResponse({ type: ChatPageResponse })
  list(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: ChatQueryDto,
  ): Promise<ChatPageResponse> {
    return this.chat.list(p, id, q);
  }

  @Post()
  @Authenticated()
  @RateLimit({ name: 'chat-send-user', limit: 20, windowSeconds: 60, by: 'user' })
  @ApiCreatedResponse({ type: ChatMessageResponse })
  send(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendChatMessageDto,
  ): Promise<ChatMessageResponse> {
    return this.chat.send(p, id, dto);
  }

  @Post('read')
  @Authenticated()
  @HttpCode(200)
  @ApiOkResponse({ type: ChatReadResponse })
  read(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChatReadDto,
  ): Promise<ChatReadResponse> {
    return this.chat.markRead(p, id, dto.messageId);
  }

  /** Your own message, or (organizer and group admins) any member's. */
  @Delete(':messageId')
  @Authenticated()
  @HttpCode(204)
  @ApiNoContentResponse()
  async remove(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('messageId', ParseUUIDPipe) messageId: string,
  ): Promise<void> {
    await this.chat.remove(p, id, messageId);
  }
}
