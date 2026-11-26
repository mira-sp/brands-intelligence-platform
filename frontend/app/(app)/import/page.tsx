'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, Check, ClipboardPaste, Copy, Plus, X } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button, Card, EmptyState, Field, Input, PageHeader, Select, Skeleton, Textarea, cx } from '../../../src/components/ui';
import { useBrand } from '../../../src/lib/brand-context';
import { useQuestions } from '../../../src/lib/queries';
import {
  api,
  KNOWN_PROVIDERS,
  PROVIDER_URL,
  providerColor,
  providerLabel,
  type ImportResult,
} from '../../../src/services/visibility';

/** The user's local calendar date (toISOString would give the UTC date). */
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const PROVIDER_NAME = /^[a-zA-Z0-9][a-zA-Z0-9 ._-]{0,39}$/;

const schema = z
  .object({
    questionId: z.string().min(1, 'Pick a question'),
    date: z.string().refine((d) => !!d && d <= today(), "Date can't be in the future"),
    answers: z.array(
      z.object({
        provider: z.string().trim(),
        text: z.string().max(20000, 'At most 20,000 characters'),
        custom: z.boolean(),
      }),
    ),
  })
  .superRefine((v, ctx) => {
    const filled = v.answers.filter((a) => a.text.trim());
    if (!filled.length) ctx.addIssue({ code: 'custom', path: ['answers'], message: 'Paste at least one answer' });
    v.answers.forEach((a, i) => {
      if (!a.text.trim()) return; // empty boxes are skipped, whatever their name
      if (a.text.trim().length < 20) {
        ctx.addIssue({ code: 'custom', path: ['answers', i, 'text'], message: 'That looks too short for a full answer' });
      }
      if (!PROVIDER_NAME.test(a.provider)) {
        ctx.addIssue({ code: 'custom', path: ['answers', i, 'provider'], message: 'Name: letters, digits, spaces, . _ -' });
      }
    });
  });
type ImportForm = z.infer<typeof schema>;

const blankAnswers = () => KNOWN_PROVIDERS.map((p) => ({ provider: p, text: '', custom: false }));

export default function ImportPage() {
  return (
    <Suspense fallback={<Skeleton className="mt-8 h-96" />}>
      <ImportForm />
    </Suspense>
  );
}

function ImportForm() {
  const { brand, canEdit } = useBrand();
  const params = useSearchParams();
  const questions = useQuestions(brand?.id);
  const active = (questions.data ?? []).filter((q) => q.is_active);
  const queryClient = useQueryClient();
  const [results, setResults] = useState<{ question: string; items: ImportResult[] } | null>(null);

  const form = useForm<ImportForm>({
    resolver: zodResolver(schema),
    defaultValues: { questionId: '', date: today(), answers: blankAnswers() },
  });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'answers' });
  const questionId = useWatch({ control: form.control, name: 'questionId' });
  const answers = useWatch({ control: form.control, name: 'answers' });
  const filledCount = answers.filter((a) => a.text.trim()).length;

  // Preselect the question from ?question=, else the first one
  useEffect(() => {
    if (!active.length || form.getValues('questionId')) return;
    const wanted = params.get('question');
    form.setValue('questionId', active.find((q) => q.id === wanted)?.id ?? active[0].id);
  }, [active, params, form]);

  const save = useMutation({
    mutationFn: (v: ImportForm) =>
      api.importAnswers(brand!.id, {
        prompt_id: v.questionId,
        // Noon UTC keeps the chosen calendar day in every time zone
        asked_at: v.date === today() ? undefined : new Date(`${v.date}T12:00:00`).toISOString(), // local noon
        answers: v.answers.filter((a) => a.text.trim()).map((a) => ({ provider: a.provider.trim(), text: a.text })),
      }),
    onSuccess: (items, v) => {
      queryClient.invalidateQueries({ queryKey: ['brand', brand!.id] });
      setResults({ question: active.find((q) => q.id === v.questionId)?.text ?? '', items });
      toast.success(`${items.length} answer${items.length === 1 ? '' : 's'} saved`);
      // Keep the date, move on to the next question, clear the boxes
      const idx = active.findIndex((q) => q.id === v.questionId);
      form.reset({ questionId: active[(idx + 1) % active.length]?.id ?? v.questionId, date: v.date, answers: blankAnswers() });
    },
    onError: (e) => toast.error(e.message),
  });

  if (!brand) return null;
  if (!canEdit) {
    return <EmptyState title="View-only account">Ask an admin or analyst to add answers.</EmptyState>;
  }
  if (questions.data && !active.length) {
    return (
      <>
        <PageHeader title="Add answers" />
        <EmptyState
          icon={<ClipboardPaste size={18} />}
          title="Add a question first"
          action={<Link href="/questions"><Button>Go to questions</Button></Link>}
        >
          Answers always belong to one of your tracked questions.
        </EmptyState>
      </>
    );
  }

  const question = active.find((q) => q.id === questionId);
  const answersError = (form.formState.errors.answers as { message?: string } | undefined)?.message;

  return (
    <>
      <PageHeader
        title="Add answers"
        description="Free mode: ask the question in each assistant yourself, then paste the answers here. We find your brand, competitors, list position and links. No AI costs."
      />

      {results && <ResultsCard results={results} onClose={() => setResults(null)} />}

      <form onSubmit={form.handleSubmit((v) => save.mutate(v))} className="space-y-4">
        <Card>
          <div className="grid gap-4 sm:grid-cols-[1fr_11rem]">
            <Field label="Question" error={form.formState.errors.questionId?.message}>
              <Select {...form.register('questionId')}>
                {active.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.text}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Asked on" error={form.formState.errors.date?.message}>
              <Input type="date" max={today()} {...form.register('date')} />
            </Field>
          </div>
          {question && <CopyQuestion text={question.text} />}
        </Card>

        <div className="grid gap-4 lg:grid-cols-2">
          {fields.map((f, i) => {
            const provider = answers[i]?.provider ?? f.provider;
            const err = form.formState.errors.answers?.[i];
            return (
              <Card key={f.id} className="p-5">
                <div className="mb-3 flex items-center gap-2">
                  <span className="size-2 rounded-full" style={{ background: providerColor(provider.toLowerCase()) }} aria-hidden />
                  {f.custom ? (
                    <Input
                      {...form.register(`answers.${i}.provider`)}
                      placeholder="Assistant name, e.g. Copilot"
                      className="h-8 max-w-[14rem]"
                      aria-invalid={!!err?.provider}
                    />
                  ) : (
                    <span className="text-sm font-medium">{providerLabel(provider)}</span>
                  )}
                  <span className="ml-auto flex items-center gap-1">
                    {PROVIDER_URL[provider] && (
                      <a
                        href={PROVIDER_URL[provider]}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 rounded-md px-2 py-1 text-xs text-ink-3 hover:bg-wash hover:text-ink"
                      >
                        Open <ArrowUpRight size={12} />
                      </a>
                    )}
                    {f.custom && (
                      <button
                        type="button"
                        onClick={() => remove(i)}
                        className="grid size-7 place-items-center rounded-md text-ink-3 hover:bg-wash hover:text-ink"
                        aria-label="Remove this assistant"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </span>
                </div>
                <Textarea
                  {...form.register(`answers.${i}.text`)}
                  rows={7}
                  placeholder={`Paste ${f.custom ? 'the' : providerLabel(provider) + "'s"} full answer here, including any links`}
                  aria-label={`${providerLabel(provider)} answer`}
                  aria-invalid={!!err?.text}
                  className="resize-y text-[13px]"
                />
                <div className="mt-1 flex justify-between text-xs">
                  <span className="text-bad">{err?.text?.message ?? err?.provider?.message}</span>
                  <span className="text-ink-3 tabular">
                    {answers[i]?.text.length ? `${answers[i].text.length.toLocaleString('en')} characters` : 'Leave empty to skip'}
                  </span>
                </div>
              </Card>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" busy={save.isPending} disabled={!filledCount}>
            Save {filledCount || ''} answer{filledCount === 1 ? '' : 's'}
          </Button>
          {fields.length < 10 && (
            <Button type="button" variant="ghost" onClick={() => append({ provider: '', text: '', custom: true })}>
              <Plus size={14} /> Another assistant
            </Button>
          )}
          {answersError && (
            <span role="alert" className="text-sm text-bad">
              {answersError}
            </span>
          )}
        </div>
      </form>
    </>
  );
}

function CopyQuestion({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          toast.error("Couldn't copy - select the text instead");
        }
      }}
      className="mt-3 inline-flex items-center gap-1.5 text-xs text-ink-3 hover:text-ink"
    >
      {copied ? <Check size={13} /> : <Copy size={13} />}
      {copied ? 'Copied' : 'Copy question to paste into the assistants'}
    </button>
  );
}

function ResultsCard({ results, onClose }: { results: { question: string; items: ImportResult[] }; onClose: () => void }) {
  return (
    <section className="card mb-4 overflow-hidden" aria-live="polite">
      <div className="flex items-start justify-between gap-3 border-b border-rule px-5 py-3">
        <div>
          <div className="text-[15px] font-medium">Saved</div>
          <div className="text-xs text-ink-3">{results.question}</div>
        </div>
        <button onClick={onClose} className="grid size-7 place-items-center rounded-md text-ink-3 hover:bg-wash" aria-label="Dismiss">
          <X size={14} />
        </button>
      </div>
      <ul className="divide-y divide-rule">
        {results.items.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-2.5 text-sm">
            <span className="inline-flex w-28 items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: providerColor(r.provider) }} aria-hidden />
              {providerLabel(r.provider)}
            </span>
            <span
              className={cx(
                'rounded-md px-2 py-0.5 text-xs font-medium',
                r.brand_mentioned ? 'bg-ink text-paper' : 'bg-wash text-ink-3',
              )}
            >
              {r.brand_mentioned ? (r.list_rank ? `Named · #${r.list_rank}` : 'Named') : 'Not named'}
            </span>
            <span className="text-xs text-ink-3">
              {r.competitors_mentioned.length ? `Competitors: ${r.competitors_mentioned.join(', ')}` : 'No competitors named'}
              {r.sources ? ` · ${r.sources} link${r.sources === 1 ? '' : 's'}` : ''}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
