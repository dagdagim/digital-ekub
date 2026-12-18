import type { NextRequest } from 'next/server';
import { proxy } from '@digital-ekub/web-kit/server';
import { bff } from '@/lib/bff';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ path: string[] }> };

const handle = async (req: NextRequest, ctx: Ctx) => proxy(bff, req, (await ctx.params).path);

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
