// frontend/app/(app)/layout.tsx - everything behind the login shares the sidebar shell
import { AppShell } from '../../src/components/app/AppShell';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
