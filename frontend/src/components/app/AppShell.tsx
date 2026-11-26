'use client';

import * as Dialog from '@radix-ui/react-dialog';
import * as Menu from '@radix-ui/react-dropdown-menu';
import { useQueryClient } from '@tanstack/react-query';
import {
  Check,
  ChevronsUpDown,
  ClipboardPaste,
  LayoutGrid,
  LogOut,
  Menu as MenuIcon,
  MessageSquareText,
  Moon,
  Plus,
  Radar,
  Settings,
  Sun,
  Swords,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BrandProvider, useBrand } from '../../lib/brand-context';
import { useBrands, useMe } from '../../lib/queries';
import { useTheme } from '../../lib/theme';
import { apiService } from '../../services/api';
import { ApiError } from '../../services/visibility';
import { cx, Skeleton } from '../ui';

const NAV = [
  { href: '/', label: 'Overview', icon: LayoutGrid },
  { href: '/questions', label: 'Questions', icon: MessageSquareText },
  { href: '/import', label: 'Add answers', icon: ClipboardPaste, editorOnly: true },
  { href: '/competitors', label: 'Competitors', icon: Swords },
  { href: '/settings', label: 'Settings', icon: Settings },
  { href: '/users', label: 'Users', icon: Users, adminOnly: true },
];

const isActive = (pathname: string, href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href));

export function AppShell({ children }: { children: React.ReactNode }) {
  const me = useMe();
  const brands = useBrands();
  const pathname = usePathname();
  const router = useRouter();

  const noBrands = brands.data && brands.data.length === 0;
  useEffect(() => {
    if (noBrands && pathname !== '/welcome') router.replace('/welcome');
  }, [noBrands, pathname, router]);

  if (!me.data || !brands.data) {
    // 401s redirect to /login from the query client; anything else is shown here
    const error = me.error ?? brands.error;
    return (
      <div className="grid min-h-screen place-items-center px-4">
        {error && !(error instanceof ApiError && error.status === 401) ? (
          <p className="text-sm text-ink-3">Can&apos;t reach the server. Is the backend running?</p>
        ) : (
          <Skeleton className="h-8 w-40" />
        )}
      </div>
    );
  }

  // The welcome flow has its own full-screen layout
  if (pathname === '/welcome') {
    return (
      <BrandProvider me={me.data} brands={brands.data}>
        {children}
      </BrandProvider>
    );
  }

  return (
    <BrandProvider me={me.data} brands={brands.data}>
      <div className="lg:grid lg:grid-cols-[15rem_1fr]">
        <aside className="sticky top-0 hidden h-screen flex-col border-r border-rule bg-paper lg:flex">
          <SidebarContent />
        </aside>
        <MobileBar />
        <main className="min-w-0 px-4 pb-20 sm:px-8">
          <div className="mx-auto max-w-[1100px]">{children}</div>
        </main>
      </div>
    </BrandProvider>
  );
}

function Logo() {
  return (
    <span className="inline-flex items-center gap-2 text-[15px] font-medium">
      <span className="grid size-6 place-items-center rounded-md bg-ink text-paper" aria-hidden>
        <Radar size={14} strokeWidth={1.75} />
      </span>
      Visibility
    </span>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { canEdit, isAdmin } = useBrand();
  return (
    <div className="flex h-full flex-col px-3 py-4">
      <div className="px-2 pb-4">
        <Logo />
      </div>
      <BrandSwitcher onNavigate={onNavigate} />
      <nav className="mt-4 space-y-0.5" aria-label="Main">
        {NAV.filter((n) => (!n.adminOnly || isAdmin) && (!n.editorOnly || canEdit)).map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              className={cx(
                'flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors',
                active ? 'bg-paper-raised font-medium text-ink shadow-[0_0_0_1px_var(--rule)]' : 'text-ink-2 hover:bg-wash hover:text-ink',
              )}
            >
              <Icon size={16} strokeWidth={1.75} aria-hidden className={active ? 'text-ink' : 'text-ink-3'} />
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto">
        <UserFooter />
      </div>
    </div>
  );
}

function BrandSwitcher({ onNavigate }: { onNavigate?: () => void }) {
  const { brands, brand, selectBrand, canEdit } = useBrand();
  const router = useRouter();
  return (
    <Menu.Root>
      <Menu.Trigger className="flex w-full items-center gap-2.5 rounded-lg border border-rule bg-paper-raised px-2.5 py-2 text-left transition-colors hover:border-rule-strong">
        <span className="grid size-7 shrink-0 place-items-center rounded-md bg-wash text-xs font-medium text-ink-2" aria-hidden>
          {brand?.name.slice(0, 1).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{brand?.name}</span>
          <span className="block truncate text-xs text-ink-3">{brand?.industry ?? 'Brand'}</span>
        </span>
        <ChevronsUpDown size={14} className="text-ink-3" aria-hidden />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          align="start"
          sideOffset={6}
          className="card z-50 w-[var(--radix-dropdown-menu-trigger-width)] min-w-56 p-1 shadow-[0_12px_32px_-16px_rgba(0,0,0,0.35)]"
        >
          <Menu.Label className="px-2 py-1.5 text-xs text-ink-3">Brands</Menu.Label>
          {brands.map((b) => (
            <Menu.Item
              key={b.id}
              onSelect={() => {
                selectBrand(b.id);
                onNavigate?.();
              }}
              className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none data-[highlighted]:bg-wash"
            >
              <span className="flex-1 truncate">{b.name}</span>
              {b.id === brand?.id && <Check size={14} aria-hidden />}
            </Menu.Item>
          ))}
          {canEdit && (
            <>
              <Menu.Separator className="my-1 h-px bg-rule" />
              <Menu.Item
                onSelect={() => {
                  router.push('/welcome?new=1');
                  onNavigate?.();
                }}
                className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm text-ink-2 outline-none data-[highlighted]:bg-wash"
              >
                <Plus size={14} aria-hidden /> New brand
              </Menu.Item>
            </>
          )}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

function UserFooter() {
  const { me } = useBrand();
  const { theme, toggle } = useTheme();
  const queryClient = useQueryClient();
  const signOut = async () => {
    await apiService.logout();
    queryClient.clear();
    window.location.assign('/login');
  };
  return (
    <div className="flex items-center gap-1 border-t border-rule px-1 pt-3">
      <div className="min-w-0 flex-1 px-1">
        <div className="truncate text-[13px]">{me.email}</div>
        <div className="text-xs text-ink-3 capitalize">{me.role}</div>
      </div>
      <button
        onClick={toggle}
        aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        className="grid size-8 place-items-center rounded-md text-ink-3 hover:bg-wash hover:text-ink"
      >
        {theme === 'dark' ? <Sun size={15} strokeWidth={1.75} /> : <Moon size={15} strokeWidth={1.75} />}
      </button>
      <button
        onClick={signOut}
        aria-label="Sign out"
        className="grid size-8 place-items-center rounded-md text-ink-3 hover:bg-wash hover:text-ink"
      >
        <LogOut size={15} strokeWidth={1.75} />
      </button>
    </div>
  );
}

function MobileBar() {
  const [open, setOpen] = useState(false);
  return (
    <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-rule bg-paper/90 px-4 backdrop-blur lg:hidden">
      <Logo />
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger className="grid size-9 place-items-center rounded-lg text-ink-2 hover:bg-wash" aria-label="Open menu">
          <MenuIcon size={18} />
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/30" />
          <Dialog.Content className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] border-r border-rule bg-paper">
            <Dialog.Title className="sr-only">Menu</Dialog.Title>
            <Dialog.Close className="absolute top-4 right-3 grid size-8 place-items-center rounded-md text-ink-3 hover:bg-wash" aria-label="Close menu">
              <X size={16} />
            </Dialog.Close>
            <SidebarContent onNavigate={() => setOpen(false)} />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
