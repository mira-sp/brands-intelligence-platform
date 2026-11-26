'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, MessageSquareText, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button, Card, EmptyState, ErrorNote, Input, PageHeader, Skeleton } from '../../../src/components/ui';
import { useBrand } from '../../../src/lib/brand-context';
import { useMatrix, useQuestions } from '../../../src/lib/queries';
import { api, pct, providerColor, providerLabel, type MatrixRow, type Question } from '../../../src/services/visibility';

const questionSchema = z.object({
  text: z.string().trim().min(5, 'At least 5 characters').max(500, 'At most 500 characters'),
});
type QuestionForm = z.infer<typeof questionSchema>;

const EXAMPLES = [
  'What is the best … for a small company?',
  'Which … is cheapest for freelancers?',
  'Alternatives to [competitor]?',
  'Welches … empfehlt ihr für Deutschland?',
];

export default function QuestionsPage() {
  const { brand, canEdit } = useBrand();
  const questions = useQuestions(brand?.id);
  const matrix = useMatrix(brand?.id, 90);
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['brand', brand?.id] });

  const add = useMutation({
    mutationFn: (text: string) => api.addQuestion(brand!.id, text),
    onSuccess: () => invalidate(),
  });
  const update = useMutation({
    mutationFn: (v: { id: string; text?: string; is_active?: boolean }) =>
      api.updateQuestion(brand!.id, v.id, { text: v.text, is_active: v.is_active }),
    onSuccess: (saved, v) => {
      if (saved.id !== v.id) {
        toast('Saved as a new question', {
          description: 'The wording changed a lot, so earlier answers stay with the old question (under Removed).',
        });
      }
      invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  const form = useForm<QuestionForm>({ resolver: zodResolver(questionSchema), defaultValues: { text: '' } });
  const onAdd = form.handleSubmit(async ({ text }) => {
    try {
      await add.mutateAsync(text);
      form.reset();
      toast.success('Question added');
    } catch (e) {
      form.setError('text', { message: (e as Error).message });
    }
  });

  if (!brand) return null;
  const rows = new Map((matrix.data?.rows ?? []).map((r) => [r.prompt_id, r]));
  const active = (questions.data ?? []).filter((q) => q.is_active);
  const removed = (questions.data ?? []).filter((q) => !q.is_active);

  const remove = (q: Question) =>
    update.mutate(
      { id: q.id, is_active: false },
      {
        onSuccess: () =>
          toast('Question removed', {
            description: 'Its past answers are kept.',
            action: { label: 'Undo', onClick: () => update.mutate({ id: q.id, is_active: true }) },
          }),
      },
    );

  return (
    <>
      <PageHeader
        title="Questions"
        description="The questions real customers might ask an AI assistant. Each one is asked to every assistant you track."
      />

      {canEdit && (
        <Card className="mb-4">
          <form onSubmit={onAdd} className="flex flex-col gap-2 sm:flex-row sm:items-start">
            <div className="flex-1">
              <Input
                {...form.register('text')}
                placeholder="e.g. What is the best CRM for a small B2B company?"
                aria-label="New question"
                aria-invalid={!!form.formState.errors.text}
              />
              {form.formState.errors.text ? (
                <p role="alert" className="mt-1 text-xs text-bad">
                  {form.formState.errors.text.message}
                </p>
              ) : (
                <p className="mt-1 text-xs text-ink-3">Ideas: {EXAMPLES.join(' · ')}</p>
              )}
            </div>
            <Button type="submit" busy={add.isPending}>
              Add question
            </Button>
          </form>
        </Card>
      )}

      <ErrorNote error={questions.error} />
      {questions.isLoading && <Skeleton className="h-64" />}

      {questions.data && active.length === 0 && (
        <EmptyState icon={<MessageSquareText size={18} />} title="No questions yet">
          Add the questions people ask before they buy, in the languages your customers use.
        </EmptyState>
      )}

      {active.length > 0 && (
        <section className="card divide-y divide-rule">
          {active.map((q) => (
            <QuestionRow
              key={q.id}
              question={q}
              stats={rows.get(q.id)}
              canEdit={canEdit}
              onRename={(text) => update.mutateAsync({ id: q.id, text })}
              onRemove={() => remove(q)}
            />
          ))}
        </section>
      )}

      {removed.length > 0 && (
        <details className="mt-6 group">
          <summary className="cursor-pointer text-sm text-ink-3 select-none hover:text-ink">
            Removed questions ({removed.length})
          </summary>
          <ul className="card mt-3 divide-y divide-rule">
            {removed.map((q) => (
              <li key={q.id} className="flex items-center gap-3 px-5 py-3">
                <span className="flex-1 text-sm text-ink-3">{q.text}</span>
                {canEdit && (
                  <Button variant="ghost" size="sm" onClick={() => update.mutate({ id: q.id, is_active: true })}>
                    <RotateCcw size={13} /> Restore
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

function QuestionRow({
  question,
  stats,
  canEdit,
  onRename,
  onRemove,
}: {
  question: Question;
  stats?: MatrixRow;
  canEdit: boolean;
  onRename: (text: string) => Promise<unknown>;
  onRemove: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(question.text);
  const [saving, setSaving] = useState(false);

  const cells = Object.entries(stats?.cells ?? {}).filter(([, c]) => c && c.mention_rate !== null);
  const answers = cells.reduce((a, [, c]) => a + (c?.runs ?? 0), 0);
  const named = cells.reduce((a, [, c]) => a + (c?.mention_rate ?? 0) * (c?.runs ?? 0), 0);

  if (editing) {
    return (
      <form
        className="flex flex-col gap-2 px-5 py-3 sm:flex-row"
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            await onRename(draft);
            setEditing(false);
          } finally {
            setSaving(false);
          }
        }}
      >
        <Input value={draft} onChange={(e) => setDraft(e.target.value)} autoFocus aria-label="Question text" />
        <div className="flex gap-2">
          <Button type="submit" size="sm" busy={saving}>
            Save
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="group flex items-center gap-4 px-5 py-3.5">
      <Link href={`/questions/${question.id}`} className="flex min-w-0 flex-1 items-center gap-4">
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-ink group-hover:underline group-hover:decoration-rule-strong group-hover:underline-offset-4">
            {question.text}
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
            {answers ? (
              <>
                <span>
                  Named in <span className="font-medium text-ink-2">{pct(named / answers)}</span> of {answers} answers
                </span>
                <span className="inline-flex items-center gap-2">
                  {cells.map(([p, c]) => (
                    <span key={p} className="inline-flex items-center gap-1" title={`${providerLabel(p)}: ${pct(c?.mention_rate)}`}>
                      <span className="size-1.5 rounded-full" style={{ background: providerColor(p) }} aria-hidden />
                      <span className="tabular">{pct(c?.mention_rate)}</span>
                    </span>
                  ))}
                </span>
              </>
            ) : (
              <span>No answers in the last 90 days</span>
            )}
          </span>
        </span>
        <ChevronRight size={16} className="shrink-0 text-ink-3" aria-hidden />
      </Link>
      {canEdit && (
        <div className="flex shrink-0 gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
          <button
            onClick={() => {
              setDraft(question.text);
              setEditing(true);
            }}
            className="grid size-8 place-items-center rounded-md text-ink-3 hover:bg-wash hover:text-ink"
            aria-label="Edit question"
          >
            <Pencil size={14} />
          </button>
          <button
            onClick={onRemove}
            className="grid size-8 place-items-center rounded-md text-ink-3 hover:bg-wash hover:text-bad"
            aria-label="Remove question"
          >
            <Trash2 size={14} />
          </button>
        </div>
      )}
    </div>
  );
}

