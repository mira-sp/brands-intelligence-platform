'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { BrandRef, Me } from '../services/visibility';

const KEY = 'briefing-brand';

interface BrandContextValue {
  me: Me;
  brands: BrandRef[];
  brand: BrandRef | undefined;
  selectBrand: (id: string) => void;
  /** admins and analysts can change things; viewers only look */
  canEdit: boolean;
  isAdmin: boolean;
}

const BrandContext = createContext<BrandContextValue | null>(null);

export function BrandProvider({ me, brands, children }: { me: Me; brands: BrandRef[]; children: React.ReactNode }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    try {
      setSelectedId(window.localStorage.getItem(KEY));
    } catch {
      /* ignore */
    }
  }, []);

  const selectBrand = useCallback((id: string) => {
    setSelectedId(id);
    try {
      window.localStorage.setItem(KEY, id);
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo<BrandContextValue>(
    () => ({
      me,
      brands,
      // Fall back to the first brand if the stored one was archived or never existed
      brand: brands.find((b) => b.id === selectedId) ?? brands[0],
      selectBrand,
      canEdit: me.role === 'admin' || me.role === 'analyst',
      isAdmin: me.role === 'admin',
    }),
    [me, brands, selectedId, selectBrand],
  );

  return <BrandContext.Provider value={value}>{children}</BrandContext.Provider>;
}

export function useBrand() {
  const ctx = useContext(BrandContext);
  if (!ctx) throw new Error('useBrand must be used inside <BrandProvider>');
  return ctx;
}
