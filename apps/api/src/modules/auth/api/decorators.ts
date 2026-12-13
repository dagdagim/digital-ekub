import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Request } from 'express';
import { AppError } from '../../../common/errors/app-error';
import type { Principal } from '../domain/principal';

export const IS_PUBLIC = 'auth:isPublic';
export const IS_AUTHENTICATED_ONLY = 'auth:authenticatedOnly';
export const IS_ADMIN_API = 'auth:adminApi';
export const REQUIRED_PERMISSIONS = 'auth:requiredPermissions';
export const REQUIRES_STEP_UP = 'auth:requiresStepUp';

/** No token required. Every route must declare exactly one access decision. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Any authenticated principal; resource-level checks happen in the service. */
export const Authenticated = () => SetMetadata(IS_AUTHENTICATED_ONLY, true);

/** Platform permission(s) required (all of them). */
export const RequirePermission = (...permissions: string[]) => SetMetadata(REQUIRED_PERMISSIONS, permissions);

/** Staff-only controller: requires an ADMIN-audience token. */
export const AdminApi = () => SetMetadata(IS_ADMIN_API, true);

/** Requires a recent PIN/TOTP confirmation on the current session. */
export const RequireStepUp = () => SetMetadata(REQUIRES_STEP_UP, true);

export const CurrentPrincipal = createParamDecorator((_: unknown, ctx: ExecutionContext): Principal => {
  const req = ctx.switchToHttp().getRequest<Request & { principal?: Principal }>();
  if (!req.principal) throw new AppError('UNAUTHENTICATED');
  return req.principal;
});
