<script>
  import '../index.css';
  import { auth } from '$lib/stores/auth.js';
  import { page } from '$app/stores';

  export let data;

  $: if (data.user) {
    auth.set({ user: data.user, isLoggedIn: true });
  } else {
    auth.set({ user: null, isLoggedIn: false });
  }
</script>

<div class="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
  {#if $auth.isLoggedIn}
    <header class="border-b border-slate-900 bg-slate-950/80 backdrop-blur-md sticky top-0 z-40">
      <div class="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <span class="text-xl font-bold tracking-tight font-heading text-indigo-500">💰 Neat Pocket</span>
        </div>
        <nav class="flex items-center gap-6">
          <a href="/dashboard" class="text-sm font-medium {$page.url.pathname === '/dashboard' ? 'text-indigo-400' : 'text-slate-400 hover:text-slate-200'}">Dashboard</a>
          <a href="/transactions" class="text-sm font-medium {$page.url.pathname === '/transactions' ? 'text-indigo-400' : 'text-slate-400 hover:text-slate-200'}">Transactions</a>
          <a href="/pockets" class="text-sm font-medium {$page.url.pathname.startsWith('/pockets') ? 'text-indigo-400' : 'text-slate-400 hover:text-slate-200'}">Pockets</a>
          <a href="/settings" class="text-sm font-medium {$page.url.pathname.startsWith('/settings') ? 'text-indigo-400' : 'text-slate-400 hover:text-slate-200'}">Settings</a>
          <form action="/login?/logout" method="POST" class="m-0 p-0">
            <button type="submit" class="text-sm font-medium text-rose-400 hover:text-rose-300">Sign Out</button>
          </form>
        </nav>
      </div>
    </header>
  {/if}

  <main class="flex-1 max-w-6xl w-full mx-auto p-4 md:p-6">
    <slot />
  </main>
</div>
