'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button, Card, ConfirmDialog, EmptyState, ErrorNote, Field, Input, PageHeader, Select, Skeleton, cx } from '../../../src/components/ui';
import { useBrand } from '../../../src/lib/brand-context';
import { qk } from '../../../src/lib/queries';
import { api, type Role } from '../../../src/services/visibility';

const ROLE_HINT: Record<Role, string> = {
  admin: 'Everything, including users and archiving brands',
  analyst: 'Edit brands, questions and competitors, add answers',
  viewer: 'Look only',
};

const userSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  password: z
    .string()
    .min(12, 'At least 12 characters')
    .refine((v) => new TextEncoder().encode(v).length <= 72, 'At most 72 bytes'),
  role: z.enum(['admin', 'analyst', 'viewer']),
});
type UserForm = z.infer<typeof userSchema>;

export default function UsersPage() {
  const { me, isAdmin } = useBrand();
  const queryClient = useQueryClient();
  const users = useQuery({ queryKey: qk.users, queryFn: api.users, enabled: isAdmin });

  const form = useForm<UserForm>({ resolver: zodResolver(userSchema), defaultValues: { email: '', password: '', role: 'viewer' } });
  const role = form.watch('role');

  const create = useMutation({
    mutationFn: api.createUser,
    onSuccess: (u) => {
      toast.success(`Account created for ${u.email}`, { description: 'Share the password with them privately.' });
      form.reset();
      queryClient.invalidateQueries({ queryKey: qk.users });
    },
    onError: (e) => form.setError('root', { message: e.message }),
  });
  const deactivate = useMutation({
    mutationFn: api.deactivateUser,
    onSuccess: (u) => {
      toast.success(`${u.email} can no longer sign in`);
      queryClient.invalidateQueries({ queryKey: qk.users });
    },
    onError: (e) => toast.error(e.message),
  });

  if (!isAdmin) return <EmptyState title="Admins only">You need the admin role to manage users.</EmptyState>;
  const errors = form.formState.errors;

  return (
    <>
      <PageHeader title="Users" description="Who can sign in, and what they can do." />
      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <section className="card self-start overflow-hidden">
          <ErrorNote error={users.error} />
          {users.isLoading && <Skeleton className="m-5 h-32" />}
          <ul className="divide-y divide-rule">
            {users.data?.map((u) => (
              <li key={u.id} className="flex items-center gap-3 px-5 py-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-wash text-xs font-medium text-ink-2" aria-hidden>
                  {u.email.slice(0, 1).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cx('block truncate text-sm', !u.is_active && 'text-ink-3 line-through')}>{u.email}</span>
                  <span className="text-xs text-ink-3 capitalize">
                    {u.role}
                    {u.id === me.id && ' · you'}
                    {!u.is_active && ' · deactivated'}
                  </span>
                </span>
                {u.is_active && u.id !== me.id && (
                  <ConfirmDialog
                    title={`Deactivate ${u.email}?`}
                    description="They are signed out right away and can't sign in again."
                    confirmLabel="Deactivate"
                    busy={deactivate.isPending}
                    onConfirm={() => deactivate.mutateAsync(u.id)}
                    trigger={
                      <Button variant="ghost" size="sm" className="text-ink-3 hover:text-bad">
                        Deactivate
                      </Button>
                    }
                  />
                )}
              </li>
            ))}
          </ul>
        </section>

        <Card>
          <h2 className="mb-4 text-[15px] font-medium">Add a user</h2>
          <form onSubmit={form.handleSubmit((v) => create.mutate(v))} className="space-y-4">
            <Field label="Email" error={errors.email?.message}>
              <Input type="email" autoComplete="off" {...form.register('email')} aria-invalid={!!errors.email} />
            </Field>
            <Field label="Password" hint="At least 12 characters" error={errors.password?.message}>
              <Input type="password" autoComplete="new-password" {...form.register('password')} aria-invalid={!!errors.password} />
            </Field>
            <Field label="Role" hint={ROLE_HINT[role]}>
              <Select {...form.register('role')}>
                <option value="viewer">Viewer</option>
                <option value="analyst">Analyst</option>
                <option value="admin">Admin</option>
              </Select>
            </Field>
            {errors.root && <p className="text-sm text-bad">{errors.root.message}</p>}
            <Button type="submit" busy={create.isPending}>
              Create account
            </Button>
          </form>
        </Card>
      </div>
    </>
  );
}
