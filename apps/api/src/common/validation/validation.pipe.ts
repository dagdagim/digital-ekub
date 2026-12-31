import { BadRequestException, ValidationError, ValidationPipe } from '@nestjs/common';

function flatten(
  errors: ValidationError[],
  parent = '',
): { field: string; code: string; message?: string }[] {
  return errors.flatMap((e) => {
    const field = parent ? `${parent}.${e.property}` : e.property;
    const own = Object.entries(e.constraints ?? {}).map(([constraint, text]) => ({
      field,
      // whitelistValidation => unknown property sent by client
      code: constraint === 'whitelistValidation' ? 'UNKNOWN_FIELD' : constraint.toUpperCase(),
      // Only wording marked with say(); class-validator's defaults describe regexes, not fixes.
      ...((e.contexts?.[constraint] as { forPeople?: boolean } | undefined)?.forPeople
        ? { message: text }
        : {}),
    }));
    return [...own, ...flatten(e.children ?? [], field)];
  });
}

/**
 * A validation message written for the person filling the form, e.g. `@Matches(CODE, say('Code:
 * CAPITAL letters, like BASIC'))`. Forms show it beside the field instead of the bare error code.
 */
export const say = (message: string) => ({ message, context: { forPeople: true } });

/** Strict validation: unknown fields are rejected (prevents mass assignment). */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: false },
    stopAtFirstError: false,
    exceptionFactory: (errors) => new BadRequestException({ message: flatten(errors) }),
  });
}
