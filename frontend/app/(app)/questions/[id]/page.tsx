'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowUpRight, ChevronDown, ClipboardPaste, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button, ConfirmDialog, EmptyState, ErrorNote, PageHeader, Skeleton, cx } from '../../../../src/components/ui';
import { AnswerText } from '../../../../src/components/visibility/AnswerDrawer';
import { useBrand } from '../../../../src/lib/brand-context';
import { useConfig, useMatrix, useQuestions, useRuns } from '../../../../src/lib/queries';
import {
  api,
  fmtDate,
  hostname,
  pct,
  providerColor,
  providerLabel,
  safeHref,
  type Run,
} from '../../../../src/services/visibility';

export default function QuestionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { brand, canEdit } = useBrand();
  const [provider, setProvider] = useState<string | null>(null);

  const questions = useQuestions(brand?.id);
  const matrix = useMatrix(brand?.id, 90);
  const config = useConfig(brand?.id);
  const runs = useRuns(brand?.id, { promptId: id, limit: 200 });

  const question = questions.data?.find((q) => q.id === id);
  const row = matrix.data?.rows.find((r) => r.prompt_id === id);
  const providers = useMemo(() => [...new Set((runs.data ?? []).map((r) => r.provider))].sort(), [runs.data]);
  const shown = (runs.data ?? []).filter((r) => !provider || r.provider === provider);

  if (!brand) return null;
  if (questions.data && !question) {
    return (
      <EmptyState title="Question not found" action={<Link href="/questions"><Button variant="secondary">Back to questions</Button></Link>}>
        It may belong to another brand.
      </EmptyState>
    );
  }

  const names = [brand.name, ...(config.data?.aliases ?? [])];
  const competitors = config.data?.competitors ?? [];

  return (
    <>
      <Link href="/questions" className="mt-6 inline-flex items-center gap-1 text-[13px] text-ink-3 hover:text-ink">
        <ArrowLeft size={14} /> Questions
      </Link>
      <PageHeader
        title={question?.text ?? '…'}
        description={question && !question.is_active ? 'Removed - no longer asked, history kept.' : undefined}
        actions={
          canEdit && (
            <Link href={`/import?question=${encodeURIComponent(id)}`}>
              <Button variant="secondary">
                <ClipboardPaste size={14} /> Add answers
              </Button>
            </Link>
          )
        }
      />

      {row && Object.values(row.cells).some(Boolean) && (
        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Object.entries(row.cells)
            .filter(([, c]) => c)
            .map(([p, c]) => (
              <div key={p} className="card p-4">
                <div className="flex items-center gap-2 text-sm text-ink-2">
                  <span className="size-2 rounded-full" style={{ background: providerColor(p) }} aria-hidden />
                  {providerLabel(p)}
                </div>
                <div className="mt-2 text-2xl font-medium tracking-tight tabular">{pct(c!.mention_rate)}</div>
                <div className="mt-0.5 text-xs text-ink-3">
                  of {c!.runs} answers name you · last 90 days
                  {c!.last_mentioned && c!.last_list_rank ? ` · latest #${c!.last_list_rank}` : ''}
                </div>
              </div>
            ))}
        </div>
      )}

      <section className="card">
        <div className="flex flex-wrap items-center gap-1.5 border-b border-rule px-5 py-3">
          <span className="mr-2 text-[15px] font-medium">Answers</span>
          {[null, ...providers].map((p) => (
            <button
              key={p ?? 'all'}
              onClick={() => setProvider(p)}
              className={cx(
                'inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[13px] transition-colors',
                provider === p ? 'bg-wash font-medium text-ink' : 'text-ink-3 hover:text-ink',
              )}
            >
              {p && <span className="size-1.5 rounded-full" style={{ background: providerColor(p) }} aria-hidden />}
              {p ? providerLabel(p) : 'All'}
            </button>
          ))}
          <span className="ml-auto text-xs text-ink-3">{shown.length} answers</span>
        </div>

        <ErrorNote error={runs.error} />
        {runs.isLoading && <Skeleton className="m-5 h-40" />}
        {runs.data && shown.length === 0 && <p className="px-5 py-10 text-center text-sm text-ink-3">No answers stored yet.</p>}

        <ul className="divide-y divide-rule">
          {shown.map((r) => (
            <RunRow key={r.id} run={r} brandId={brand.id} names={names} competitors={competitors} canEdit={canEdit} />
          ))}
        </ul>
      </section>
    </>
  );
}

function RunRow({
  run,
  brandId,
  names,
  competitors,
  canEdit,
}: {
  run: Run;
  brandId: string;
  names: string[];
  competitors: string[];
  canEdit: boolean;
}) {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const del = useMutation({
    mutationFn: () => api.deleteRun(brandId, run.id),
    onSuccess: () => {
      toast.success('Answer deleted');
      queryClient.invalidateQueries({ queryKey: ['brand', brandId] });
    },
    onError: (e) => toast.error(e.message),
  });
  const manual = run.model === 'manual';

  return (
    <li>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-wash/60"
      >
        <span className="w-20 shrink-0 text-xs text-ink-3 tabular">{fmtDate(run.created_at, true)}</span>
        <span className="inline-flex w-28 shrink-0 items-center gap-1.5 text-sm">
          <span className="size-2 rounded-full" style={{ background: providerColor(run.provider) }} aria-hidden />
          {providerLabel(run.provider)}
        </span>
        <span
          className={cx(
            'shrink-0 rounded-md px-2 py-0.5 text-xs font-medium',
            run.error ? 'bg-wash text-bad' : run.brand_mentioned ? 'bg-ink text-paper' : 'bg-wash text-ink-3',
          )}
        >
          {run.error ? 'Failed' : run.brand_mentioned ? (run.list_rank ? `Named · #${run.list_rank}` : 'Named') : 'Not named'}
        </span>
        <span className="hidden min-w-0 flex-1 truncate text-xs text-ink-3 sm:block">
          {run.competitors_mentioned.length ? `Also: ${run.competitors_mentioned.join(', ')}` : ''}
        </span>
        <span className="ml-auto hidden shrink-0 text-[11px] text-ink-3 sm:inline">{manual ? 'pasted' : 'automatic'}</span>
        <ChevronDown size={15} className={cx('shrink-0 text-ink-3 transition-transform', open && 'rotate-180')} aria-hidden />
      </button>

      {open && (
        <div className="border-t border-rule bg-paper/50 px-5 py-4">
          {run.summary && <p className="mb-3 rounded-lg bg-wash px-3 py-2 text-sm text-ink-2">{run.summary}</p>}
          <div className="max-w-3xl text-[14px] leading-relaxed">
            {run.answer_text ? (
              <AnswerText text={run.answer_text} brandNames={names} competitors={competitors} />
            ) : (
              <p className="text-ink-3">{run.error ?? 'No answer text.'}</p>
            )}
          </div>

          {run.claims.length > 0 && (
            <div className="mt-4">
              <div className="label mb-1">Claims about the brand</div>
              <ul className="list-inside list-disc text-sm text-ink-2">
                {run.claims.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {run.sources.map((s) => {
                const href = safeHref(s.url);
                return href ? (
                  <a
                    key={s.url}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex items-center gap-0.5 text-xs text-ink-2 underline decoration-rule-strong underline-offset-[3px] hover:text-ink"
                  >
                    {hostname(s.url)} <ArrowUpRight size={11} />
                  </a>
                ) : null;
              })}
            </div>
            {canEdit && (
              <ConfirmDialog
                title="Delete this answer?"
                description="It will be removed from all numbers. This can't be undone."
                confirmLabel="Delete"
                busy={del.isPending}
                onConfirm={() => del.mutateAsync()}
                trigger={
                  <Button variant="ghost" size="sm" className="text-ink-3 hover:text-bad">
                    <Trash2 size={13} /> Delete
                  </Button>
                }
              />
            )}
          </div>
        </div>
      )}
    </li>
  );
}
