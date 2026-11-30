import { redirect } from 'next/navigation';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { isAdmin } from '@/lib/admin/access';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  let supabase: SupabaseClient | null = null;
  let user: User | null = null;
  try {
    supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    user = data.user;
  } catch (err) {
    console.warn('admin/layout: getUser() failed', err);
  }

  if (!user || !isAdmin(user.email)) redirect('/');

  return (
    <div className="min-h-screen bg-[#050505] text-zinc-50">
      <header className="border-b border-zinc-800 px-5 py-4">
        <h1 className="text-lg font-semibold">
          TrueMile <span className="text-emerald-400">Operator</span>
        </h1>
        <p className="text-xs text-zinc-500">Admin — {user.email}</p>
      </header>
      <main className="mx-auto max-w-5xl px-5 py-6">{children}</main>
    </div>
  );
}
