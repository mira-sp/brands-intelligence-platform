'use client';

// frontend/app/(app)/page.tsx - overview of how AI assistants talk about the brand
import { ClipboardPaste, MessageSquareText } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useState } from 'react';
import { AnswerDrawer, type DrawerTarget } from '../../src/components/visibility/AnswerDrawer';
import { AssistantColumns } from '../../src/components/visibility/AssistantColumns';
import { InsightBanner } from '../../src/components/visibility/InsightBanner';
import { KpiRow } from '../../src/components/visibility/KpiRow';
import { QuestionMatrix } from '../../src/components/visibility/QuestionMatrix';
import { ShareOfVoice } from '../../src/components/visibility/ShareOfVoice';
import { Sources } from '../../src/components/visibility/Sources';
import { TrendChart } from '../../src/components/visibility/TrendChart';
import { Button, EmptyState, ErrorNote, PageHeader, Skeleton, cx } from '../../src/components/ui';
import { useBrand } from '../../src/lib/brand-context';
import { useConfig, useMatrix, useQuestions, useSummary, useTrend } from '../../src/lib/queries';

const PERIODS = [7, 30, 90] as const;

export default function OverviewPage() {
  const { brand, canEdit } = useBrand();
  const [days, setDays] = useState<number>(30);
  const [drawer, setDrawer] = useState<DrawerTarget | null>(null);
  const closeDrawer = useCallback(() => setDrawer(null), []);

  const summary = useSummary(brand?.id, days);
  const trend = useTrend(brand?.id, Math.max(days, 90));
  const matrix = useMatrix(brand?.id, days);
  const config = useConfig(brand?.id);
  const questions = useQuestions(brand?.id);

  if (!brand) return null;
  const error = summary.error ?? trend.error ?? matrix.error ?? config.error;
  const ready = summary.data && trend.data && matrix.data && config.data;

  return (
    <>
      <PageHeader
        title={brand.name}
        description={
          summary.data
            ? `Last ${days} days · ${summary.data.runs.toLocaleString('en')} answers from ${Object.keys(summary.data.by_provider).length} assistants`
            : `Last ${days} days`
        }
        actions={
          <div role="radiogroup" aria-label="Period" className="flex rounded-lg border border-rule bg-paper-raised p-0.5">
            {PERIODS.map((p) => (
              <button
                key={p}
                role="radio"
                aria-checked={days === p}
                onClick={() => setDays(p)}
                className={cx(
                  'h-7 rounded-md px-3 text-[13px] transition-colors',
                  days === p ? 'bg-wash font-medium text-ink' : 'text-ink-3 hover:text-ink',
                )}
              >
                {p} days
              </button>
            ))}
          </div>
        }
      />

      <ErrorNote error={error} />

      {!ready && !error && <OverviewSkeleton />}

      {ready && summary.data!.runs === 0 && (
        <NoAnswersYet hasQuestions={(questions.data ?? []).some((q) => q.is_active)} canEdit={canEdit} days={days} />
      )}

      {ready && summary.data!.runs > 0 && (
        <div className="space-y-4">
          <InsightBanner summary={summary.data!} matrix={matrix.data!} brandName={brand.name} days={days} />
          <KpiRow summary={summary.data!} trend={trend.data!} days={days} />
          <AssistantColumns summary={summary.data!} trend={trend.data!} />
          <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <TrendChart trend={trend.data!} />
            <ShareOfVoice summary={summary.data!} brandName={brand.name} />
          </div>
          <QuestionMatrix
            matrix={matrix.data!}
            onOpen={(promptId, question, provider) => setDrawer({ promptId, question, provider })}
          />
          <Sources summary={summary.data!} />
          <p className="pt-2 text-xs text-ink-3">
            Mentions, competitors and list positions are found by name matching. Tone, recommendations and claims come
            from the AI judge and are empty for answers that were pasted in.
          </p>
        </div>
      )}

      {config.data && (
        <AnswerDrawer
          target={drawer}
          brandId={brand.id}
          brandNames={[brand.name, ...config.data.aliases]}
          competitors={config.data.competitors}
          onClose={closeDrawer}
        />
      )}
    </>
  );
}

function NoAnswersYet({ hasQuestions, canEdit, days }: { hasQuestions: boolean; canEdit: boolean; days: number }) {
  if (!hasQuestions) {
    return (
      <EmptyState
        icon={<MessageSquareText size={18} />}
        title="Start with the questions your customers ask"
        action={
          canEdit && (
            <Link href="/questions">
              <Button>Add questions</Button>
            </Link>
          )
        }
      >
        For example “What is the best CRM for a small company?”. Then collect what the AI assistants answer.
      </EmptyState>
    );
  }
  return (
    <EmptyState
      icon={<ClipboardPaste size={18} />}
      title={`No answers in the last ${days} days`}
      action={
        canEdit && (
          <Link href="/import">
            <Button>Add answers</Button>
          </Link>
        )
      }
    >
      Ask your questions in ChatGPT, Claude, Gemini or Perplexity and paste the answers in. It&apos;s free and takes a
      few minutes.
    </EmptyState>
  );
}

function OverviewSkeleton() {
  return (
    <div className="space-y-4" aria-label="Loading">
      <Skeleton className="h-36" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-36" />
        ))}
      </div>
      <Skeleton className="h-56" />
    </div>
  );
}
