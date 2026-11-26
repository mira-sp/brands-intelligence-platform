'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Radar, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button, ChipInput, ErrorNote, Field, Input, Textarea, cx } from '../../../src/components/ui';
import { useBrand } from '../../../src/lib/brand-context';
import { qk } from '../../../src/lib/queries';
import { brandSchema, type BrandForm } from '../../../src/lib/schemas';
import { api, type BrandRef } from '../../../src/services/visibility';

const STEPS = ['Brand', 'Competitors', 'Questions', 'Done'];

export default function WelcomePage() {
  const { brands, canEdit, selectBrand } = useBrand();
  const queryClient = useQueryClient();
  const [step, setStep] = useState(0);
  const [created, setCreated] = useState<BrandRef | null>(null);

  if (!canEdit) {
    return (
      <Shell canClose={brands.length > 0}>
        <h1 className="text-2xl font-medium tracking-tight">Nothing to see yet</h1>
        <p className="mt-2 text-sm text-ink-2">
          Your account can view brands but not create them. Ask an admin or analyst to set one up.
        </p>
      </Shell>
    );
  }

  return (
    <Shell canClose={brands.length > 0 && step === 0}>
      <ol className="mb-10 flex items-center gap-2" aria-label="Progress">
        {STEPS.map((s, i) => (
          <li key={s} className="flex items-center gap-2">
            <span
              className={cx(
                'grid size-6 place-items-center rounded-full text-xs font-medium',
                i < step ? 'bg-ink text-paper' : i === step ? 'border border-ink text-ink' : 'border border-rule-strong text-ink-3',
              )}
              aria-current={i === step ? 'step' : undefined}
            >
              {i < step ? <Check size={12} /> : i + 1}
            </span>
            <span className={cx('hidden text-[13px] sm:inline', i === step ? 'text-ink' : 'text-ink-3')}>{s}</span>
            {i < STEPS.length - 1 && <span className="h-px w-6 bg-rule-strong" aria-hidden />}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <BrandStep
          first={brands.length === 0}
          onDone={async (b) => {
            setCreated(b);
            await queryClient.invalidateQueries({ queryKey: qk.brands });
            selectBrand(b.id);
            setStep(1);
          }}
        />
      )}
      {step === 1 && created && <CompetitorsStep brand={created} onDone={() => setStep(2)} />}
      {step === 2 && created && <QuestionsStep brand={created} onDone={() => setStep(3)} />}
      {step === 3 && created && <DoneStep brand={created} />}
    </Shell>
  );
}

function Shell({ children, canClose }: { children: React.ReactNode; canClose: boolean }) {
  return (
    <div className="min-h-screen px-4 py-10">
      <div className="mx-auto max-w-xl">
        <div className="mb-12 flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-[15px] font-medium">
            <span className="grid size-6 place-items-center rounded-md bg-ink text-paper" aria-hidden>
              <Radar size={14} strokeWidth={1.75} />
            </span>
            Visibility
          </span>
          {canClose && (
            <Link href="/" className="grid size-8 place-items-center rounded-md text-ink-3 hover:bg-wash hover:text-ink" aria-label="Cancel">
              <X size={16} />
            </Link>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

function BrandStep({ first, onDone }: { first: boolean; onDone: (b: BrandRef) => Promise<void> }) {
  const form = useForm<BrandForm>({ resolver: zodResolver(brandSchema), defaultValues: { name: '', industry: '', website: '' } });
  const errors = form.formState.errors;
  const submit = form.handleSubmit(async (v) => {
    try {
      const b = await api.createBrand({ name: v.name, industry: v.industry || null, website: v.website || null });
      await onDone(b);
    } catch (e) {
      form.setError('root', { message: (e as Error).message });
    }
  });
  return (
    <form onSubmit={submit}>
      <h1 className="text-2xl font-medium tracking-tight">{first ? 'Welcome! Which brand do you want to track?' : 'Add a brand'}</h1>
      <p className="mt-2 text-sm text-ink-2">
        You&apos;ll see how often ChatGPT, Claude, Gemini and Perplexity name it when customers ask for advice.
      </p>
      <div className="mt-8 space-y-4">
        <Field label="Brand name" error={errors.name?.message}>
          <Input {...form.register('name')} autoFocus placeholder="e.g. Kestrel CRM" aria-invalid={!!errors.name} />
        </Field>
        <Field label="Industry" hint="Optional" error={errors.industry?.message}>
          <Input {...form.register('industry')} placeholder="e.g. Software / CRM" />
        </Field>
        <Field label="Website" hint="Optional" error={errors.website?.message}>
          <Input {...form.register('website')} placeholder="example.com" />
        </Field>
      </div>
      {errors.root && <p className="mt-4 text-sm text-bad">{errors.root.message}</p>}
      <Button type="submit" className="mt-8" busy={form.formState.isSubmitting}>
        Continue
      </Button>
    </form>
  );
}

function CompetitorsStep({ brand, onDone }: { brand: BrandRef; onDone: () => void }) {
  const [competitors, setCompetitors] = useState<string[]>([]);
  const [aliases, setAliases] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.saveConfig(brand.id, { aliases, competitors });
      onDone();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <h1 className="text-2xl font-medium tracking-tight">Who do you compete with?</h1>
      <p className="mt-2 text-sm text-ink-2">We count how often the assistants name them next to {brand.name}.</p>
      <div className="mt-8 space-y-5">
        <Field label="Competitors" hint="Press Enter after each name">
          <ChipInput value={competitors} onChange={setCompetitors} placeholder="e.g. HubSpot" />
        </Field>
        <Field label="Other names for your brand" hint="Short forms or old names that should also count. Optional.">
          <ChipInput value={aliases} onChange={setAliases} placeholder={`e.g. ${brand.name.split(' ')[0]}`} />
        </Field>
      </div>
      <div className="mt-4">
        <ErrorNote error={error} />
      </div>
      <div className="mt-8 flex gap-2">
        <Button onClick={submit} busy={busy}>
          Continue
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Skip for now
        </Button>
      </div>
    </div>
  );
}

function QuestionsStep({ brand, onDone }: { brand: BrandRef; onDone: () => void }) {
  const topic = brand.industry?.split('/').pop()?.trim() || 'tool';
  const [text, setText] = useState(
    [`What is the best ${topic} for a small company?`, `Which ${topic} is cheapest for freelancers?`, `What are good alternatives to the biggest ${topic}?`].join('\n'),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const tooShort = lines.find((l) => l.length < 5 || l.length > 500);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const pending = [...new Set(lines)];
    try {
      while (pending.length) {
        await api.addQuestion(brand.id, pending[0]);
        pending.shift();
      }
      onDone();
    } catch (e) {
      // Keep only the questions that weren't saved, so trying again doesn't add duplicates
      setText(pending.join('\n'));
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <h1 className="text-2xl font-medium tracking-tight">What do your customers ask?</h1>
      <p className="mt-2 text-sm text-ink-2">
        One question per line, the way a person would type it into ChatGPT. Mix languages if your customers do. You can
        change these any time.
      </p>
      <Field label="Questions" className="mt-8" hint={`${lines.length} question${lines.length === 1 ? '' : 's'}`} error={tooShort ? `"${tooShort.slice(0, 40)}" must be 5-500 characters` : undefined}>
        <Textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      <div className="mt-4">
        <ErrorNote error={error} />
      </div>
      <div className="mt-8 flex gap-2">
        <Button onClick={submit} busy={busy} disabled={!lines.length || !!tooShort}>
          Add {lines.length} question{lines.length === 1 ? '' : 's'}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Skip for now
        </Button>
      </div>
    </div>
  );
}

function DoneStep({ brand }: { brand: BrandRef }) {
  const router = useRouter();
  return (
    <div>
      <h1 className="text-2xl font-medium tracking-tight">{brand.name} is set up</h1>
      <p className="mt-2 text-sm text-ink-2">
        Next: ask your questions in the assistants and paste their answers in. Each round takes a few minutes and costs
        nothing. Do it every week or two to see a trend.
      </p>
      <div className="mt-8 flex gap-2">
        <Button onClick={() => router.push('/import')}>Add the first answers</Button>
        <Button variant="ghost" onClick={() => router.push('/')}>
          Go to overview
        </Button>
      </div>
    </div>
  );
}
