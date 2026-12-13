import { Injectable } from '@nestjs/common';

/** Injected wall clock so time-dependent rules are testable. */
@Injectable()
export class Clock {
  now(): Date {
    return new Date();
  }
}

export const ADDIS_ABABA_TZ = 'Africa/Addis_Ababa';

export function addSeconds(d: Date, seconds: number): Date {
  return new Date(d.getTime() + seconds * 1000);
}

export function addMinutes(d: Date, minutes: number): Date {
  return addSeconds(d, minutes * 60);
}

export function addHours(d: Date, hours: number): Date {
  return addSeconds(d, hours * 3600);
}

export function addDays(d: Date, days: number): Date {
  return addSeconds(d, days * 86400);
}
