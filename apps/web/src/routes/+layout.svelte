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

<div class="min-h-screen bg-[#0b0e14] text-zinc-100 flex flex-col selection:bg-emerald-500/30 selection:text-emerald-200">
  {#if $auth.isLoggedIn}
    <header class="border-b border-zinc-800/80 bg-[#0b0e14]/80 backdrop-blur-md sticky top-0 z-40">
      <div class="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
        <a href="/dashboard" class="flex items-center gap-2.5 group">
          <div class="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-lg shadow-sm shadow-emerald-500/10 group-hover:scale-105 transition-transform">
            💰
          </div>
          <span class="text-lg font-extrabold tracking-tight font-heading bg-gradient-to-r from-emerald-400 via-teal-300 to-emerald-400 bg-clip-text text-transparent">
            Neat Pocket
          </span>
        </a>
        <nav class="flex items-center gap-2 sm:gap-3">
          <a href="/dashboard" class="text-xs sm:text-sm font-medium px-3 py-1.5 rounded-xl transition-all {$page.url.pathname === '/dashboard' ? 'text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 font-semibold' : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/40'}">Dashboard</a>
          <a href="/transactions" class="text-xs sm:text-sm font-medium px-3 py-1.5 rounded-xl transition-all {$page.url.pathname === '/transactions' ? 'text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 font-semibold' : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/40'}">Transaksi</a>
          <a href="/pockets" class="text-xs sm:text-sm font-medium px-3 py-1.5 rounded-xl transition-all {$page.url.pathname.startsWith('/pockets') ? 'text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 font-semibold' : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/40'}">Pockets</a>
          <a href="/settings" class="text-xs sm:text-sm font-medium px-3 py-1.5 rounded-xl transition-all {$page.url.pathname.startsWith('/settings') ? 'text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 font-semibold' : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/40'}">Settings</a>
          <form action="/login?/logout" method="POST" class="m-0 p-0 ml-1">
            <button type="submit" class="text-xs sm:text-sm font-semibold text-zinc-400 hover:text-rose-400 px-3 py-1.5 rounded-xl hover:bg-rose-500/10 transition-colors">Keluar</button>
          </form>
        </nav>
      </div>
    </header>
  {/if}

  <main class="flex-1 max-w-6xl w-full mx-auto p-4 md:p-6">
    <slot />
  </main>
</div>
