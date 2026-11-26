'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '../services/visibility';

/** Query keys in one place, so mutations can invalidate exactly what they change. */
export const qk = {
  me: ['me'] as const,
  brands: ['brands'] as const,
  brand: (id: string) => ['brand', id] as const,
  config: (id: string) => ['brand', id, 'config'] as const,
  questions: (id: string) => ['brand', id, 'questions'] as const,
  summary: (id: string, days: number) => ['brand', id, 'summary', days] as const,
  trend: (id: string, days: number) => ['brand', id, 'trend', days] as const,
  matrix: (id: string, days: number) => ['brand', id, 'matrix', days] as const,
  runs: (id: string, promptId?: string, provider?: string) => ['brand', id, 'runs', promptId ?? '', provider ?? ''] as const,
  users: ['users'] as const,
};

export const useMe = () => useQuery({ queryKey: qk.me, queryFn: api.me, staleTime: 5 * 60_000 });
export const useBrands = () => useQuery({ queryKey: qk.brands, queryFn: api.brands });

export const useConfig = (brandId?: string) =>
  useQuery({ queryKey: qk.config(brandId ?? ''), queryFn: () => api.config(brandId!), enabled: !!brandId });

export const useQuestions = (brandId?: string) =>
  useQuery({ queryKey: qk.questions(brandId ?? ''), queryFn: () => api.questions(brandId!), enabled: !!brandId });

export const useSummary = (brandId: string | undefined, days: number) =>
  useQuery({ queryKey: qk.summary(brandId ?? '', days), queryFn: () => api.summary(brandId!, days), enabled: !!brandId });

export const useTrend = (brandId: string | undefined, days: number) =>
  useQuery({ queryKey: qk.trend(brandId ?? '', days), queryFn: () => api.trend(brandId!, days), enabled: !!brandId });

export const useMatrix = (brandId: string | undefined, days: number) =>
  useQuery({ queryKey: qk.matrix(brandId ?? '', days), queryFn: () => api.matrix(brandId!, days), enabled: !!brandId });

export const useRuns = (brandId: string | undefined, opts: { promptId?: string; provider?: string; limit?: number }) =>
  useQuery({
    queryKey: qk.runs(brandId ?? '', opts.promptId, opts.provider),
    queryFn: () => api.runs(brandId!, opts),
    enabled: !!brandId,
  });
