import './dialogs.css';
import { ViewState } from '@/components/layout/ViewState';
import { portalRole, portalHome } from '@/lib/auth-routing';
import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { AdminLayoutClient } from '@/components/layout/AdminLayoutClient';
import { publicPrivateRobots } from '@/lib/public-seo';

export const metadata = { robots: publicPrivateRobots };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect('/login?role=tutor');
  if (portalRole(user) !== 'admin') redirect(portalHome(portalRole(user)));

  const name = user.user_metadata?.name ?? user.email?.split('@')[0] ?? 'Người dùng';
  const initials = name.substring(0, 2).toUpperCase();

  return (
    <AdminLayoutClient user={{ name, role: 'Admin', initials }}>
      <ViewState key={user.id}>{children}</ViewState>
    </AdminLayoutClient>
  );
}

