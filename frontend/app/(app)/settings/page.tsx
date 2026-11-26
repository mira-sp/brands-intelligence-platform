'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Button, Card, ChipInput, ConfirmDialog, Field, Input, PageHeader } from '../../../src/components/ui';
import { useBrand } from '../../../src/lib/brand-context';
import { qk, useConfig } from '../../../src/lib/queries';
import { brandSchema, type BrandForm } from '../../../src/lib/schemas';
import { api } from '../../../src/services/visibility';

export default function SettingsPage() {
  const { brand, canEdit, isAdmin } = useBrand();
  const queryClient = useQueryClient();
  const config = useConfig(brand?.id);
  const [aliases, setAliases] = useState<string[]>([]);

  const form = useForm<BrandForm>({ resolver: zodResolver(brandSchema) });
  useEffect(() => {
    if (brand) form.reset({ name: brand.name, industry: brand.industry ?? '', website: brand.website ?? '' });
  }, [brand, form]);
  useEffect(() => {
    if (config.data) setAliases(config.data.aliases);
  }, [config.data]);

  const saveBrand = useMutation({
    mutationFn: (v: BrandForm) =>
      api.updateBrand(brand!.id, { name: v.name, industry: v.industry || null, website: v.website || null }),
    onSuccess: () => {
      toast.success('Brand saved');
      queryClient.invalidateQueries({ queryKey: qk.brands });
    },
    onError: (e) => form.setError('root', { message: e.message }),
  });

  const saveAliases = useMutation({
    mutationFn: () => api.saveConfig(brand!.id, { aliases, competitors: config.data!.competitors }),
    onSuccess: () => {
      toast.success('Alternative names saved');
      queryClient.invalidateQueries({ queryKey: ['brand', brand!.id] });
    },
    onError: (e) => toast.error(e.message),
  });

  const archive = useMutation({
    mutationFn: () => api.archiveBrand(brand!.id),
    onSuccess: () => {
      toast.success(`${brand!.name} archived`);
      queryClient.invalidateQueries({ queryKey: qk.brands });
    },
    onError: (e) => toast.error(e.message),
  });

  if (!brand) return null;
  const aliasesDirty = config.data && JSON.stringify(config.data.aliases) !== JSON.stringify(aliases);
  const errors = form.formState.errors;

  return (
    <>
      <PageHeader title="Settings" description={`Details for ${brand.name}.`} />
      <div className="space-y-4">
        <Card>
          <h2 className="mb-4 text-[15px] font-medium">Brand</h2>
          <form onSubmit={form.handleSubmit((v) => saveBrand.mutate(v))} className="max-w-lg space-y-4">
            <fieldset disabled={!canEdit} className="space-y-4">
              <Field label="Name" error={errors.name?.message}>
                <Input {...form.register('name')} aria-invalid={!!errors.name} />
              </Field>
              <Field label="Industry" hint="Optional, e.g. Software / CRM" error={errors.industry?.message}>
                <Input {...form.register('industry')} />
              </Field>
              <Field label="Website" hint="Optional" error={errors.website?.message}>
                <Input {...form.register('website')} placeholder="example.com" />
              </Field>
            </fieldset>
            {errors.root && <p className="text-sm text-bad">{errors.root.message}</p>}
            {canEdit && (
              <Button type="submit" busy={saveBrand.isPending} disabled={!form.formState.isDirty}>
                Save
              </Button>
            )}
          </form>
        </Card>

        <Card>
          <h2 className="text-[15px] font-medium">Alternative names</h2>
          <p className="mt-0.5 mb-4 max-w-xl text-xs text-ink-3">
            Other ways people write your brand: short forms, old names, product names. An answer that uses any of them
            counts as naming you.
          </p>
          <div className="max-w-lg">
            <ChipInput value={aliases} onChange={setAliases} disabled={!canEdit} placeholder="e.g. Kestrel" />
          </div>
          {canEdit && (
            <Button className="mt-4" onClick={() => saveAliases.mutate()} busy={saveAliases.isPending} disabled={!aliasesDirty}>
              Save
            </Button>
          )}
        </Card>

        {isAdmin && (
          <Card className="border-bad/30">
            <h2 className="text-[15px] font-medium">Archive brand</h2>
            <p className="mt-0.5 mb-4 text-xs text-ink-3">Hides the brand for everyone. Its answers stay in the database.</p>
            <ConfirmDialog
              title={`Archive ${brand.name}?`}
              description="The brand disappears from the app for all users. Its stored answers are kept."
              confirmLabel="Archive"
              busy={archive.isPending}
              onConfirm={() => archive.mutateAsync()}
              trigger={<Button variant="secondary">Archive {brand.name}</Button>}
            />
          </Card>
        )}
      </div>
    </>
  );
}
