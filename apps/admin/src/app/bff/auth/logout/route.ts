import type { NextRequest } from 'next/server';
import { endSession } from '@digital-ekub/web-kit/server';
import { bff } from '@/lib/bff';

export const dynamic = 'force-dynamic';

export function POST(req: NextRequest) {
  return endSession(bff, req, '/api/v1/admin/auth/logout');
}
