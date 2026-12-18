'use client';

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationOptions,
  type UseQueryOptions,
} from '@tanstack/react-query';
import { useRef } from 'react';
import { ApiError, call, newIdempotencyKey } from '@digital-ekub/web-kit/client';
import type { paths } from '@/generated/api';

/*
 * Typed TanStack Query hooks over the generated OpenAPI types (src/generated/api.d.ts, from
 * `pnpm api:generate`). Paths, path/query parameters, request bodies and responses are all
 * checked against the contract at compile time.
 */

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
type PathsWith<M extends Method> = {
  [P in keyof paths]: [NonNullable<paths[P][M]>] extends [never] ? never : P;
}[keyof paths];

export type GetPath = PathsWith<'get'>;
type Op<P extends keyof paths, M extends Method> = NonNullable<paths[P][M]>;

type Json<R> = R extends { content: { 'application/json': infer J } } ? J : null;
type Responses<O> = O extends { responses: infer R } ? R : never;
export type Ok<O> =
  Responses<O> extends { 200: infer A }
    ? Json<A>
    : Responses<O> extends { 201: infer B }
      ? Json<B>
      : Responses<O> extends { 202: infer C }
        ? Json<C>
        : null;
type BodyOf<O> = O extends { requestBody: { content: { 'application/json': infer B } } }
  ? B
  : O extends { requestBody?: { content: { 'application/json': infer B } } }
    ? B | undefined
    : undefined;
type PathParamsOf<O> = O extends { parameters: { path: infer P } }
  ? [P] extends [never]
    ? undefined
    : P
  : undefined;
type QueryOf<O> = O extends { parameters: { query?: infer Q } }
  ? [Q] extends [never]
    ? undefined
    : Q
  : undefined;

export type Data<P extends GetPath> = Ok<Op<P, 'get'>>;

/** `/api/v1/ekubs/{id}` + `{ id }` → `/api/v1/ekubs/<id>`; every value is encoded. */
export function fill(path: string, params?: Record<string, unknown>): string {
  return path.replace(/\{(\w+)\}/g, (_, name: string) => {
    const v = params?.[name];
    if (v === undefined || v === null || v === '') throw new Error(`missing path parameter ${name}`);
    return encodeURIComponent(String(v));
  });
}

type Query = Record<string, string | number | boolean | undefined | null>;

export function useApi<P extends GetPath>(
  path: P,
  args: { params?: PathParamsOf<Op<P, 'get'>>; query?: QueryOf<Op<P, 'get'>> } = {},
  options: Omit<UseQueryOptions<Data<P>, ApiError>, 'queryKey' | 'queryFn'> = {},
) {
  return useQuery<Data<P>, ApiError>({
    queryKey: [path, args.params ?? null, args.query ?? null],
    queryFn: () =>
      call<Data<P>>('GET', fill(path, args.params as Record<string, unknown>), {
        query: args.query as Query | undefined,
      }),
    ...options,
  });
}

type MutationPath<M extends Exclude<Method, 'get'>> = PathsWith<M>;
export interface MutationVars<O> {
  params?: PathParamsOf<O>;
  body?: BodyOf<O>;
}

/**
 * A command. Commands marked idempotent in the contract get an Idempotency-Key that stays the
 * same for every retry of one attempt (including the retry after a PIN step-up) and changes
 * after a success, so a double tap or a timeout never runs a payment twice (docs/16 Phase 6).
 */
export function useCommand<M extends Exclude<Method, 'get'>, P extends MutationPath<M>>(
  method: M,
  path: P,
  options: Omit<UseMutationOptions<Ok<Op<P, M>>, ApiError, MutationVars<Op<P, M>>>, 'mutationFn'> & {
    /** Query keys (paths) to refetch after success; default: everything. */
    invalidates?: GetPath[];
  } = {},
) {
  const qc = useQueryClient();
  const key = useRef(newIdempotencyKey());
  const { invalidates, onSuccess, ...rest } = options;
  return useMutation<Ok<Op<P, M>>, ApiError, MutationVars<Op<P, M>>>({
    mutationFn: (vars) =>
      call<Ok<Op<P, M>>>(method.toUpperCase(), fill(path, vars.params as Record<string, unknown>), {
        body: vars.body,
        idempotencyKey: key.current,
      }),
    onSuccess: async (data, vars, ...more) => {
      key.current = newIdempotencyKey();
      if (invalidates) {
        await Promise.all(invalidates.map((p) => qc.invalidateQueries({ queryKey: [p] })));
      } else {
        await qc.invalidateQueries();
      }
      await onSuccess?.(data, vars, ...more);
    },
    ...rest,
  });
}

/** A short, human message for an API error. */
export function errorText(err: unknown): string {
  if (err instanceof ApiError) return err.problem.detail ?? err.problem.title;
  return err instanceof Error ? err.message : 'Something went wrong';
}
