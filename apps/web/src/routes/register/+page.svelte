<script>
  import { enhance } from '$app/forms';
  export let form;
</script>

<div class="max-w-md mx-auto mt-12 md:mt-24">
  <div class="card-premium">
    <div class="text-center mb-8">
      <div class="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-2xl mx-auto mb-3">
        ✨
      </div>
      <h2 class="text-2xl font-bold font-heading text-zinc-100">Create Account</h2>
      <p class="text-zinc-400 text-xs mt-1">Mulai pencatatan keuangan cerdas bersama Neat Pocket</p>
    </div>

    {#if form?.error}
      <div class="bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs p-3.5 rounded-xl mb-6">
        {form.error}
      </div>
    {/if}

    <form method="POST" action="?/register" use:enhance class="space-y-4">
      <div>
        <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="name">Nama Lengkap</label>
        <input
          id="name"
          name="name"
          type="text"
          required
          value={form?.name ?? ''}
          class="input-fintech w-full"
          placeholder="Ali Akbar"
        />
      </div>

      <div>
        <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="email">Email Address</label>
        <input
          id="email"
          name="email"
          type="email"
          required
          value={form?.email ?? ''}
          class="input-fintech w-full"
          placeholder="name@domain.com"
        />
      </div>

      <div>
        <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="password">Password (min 8 karakter)</label>
        <input
          id="password"
          name="password"
          type="password"
          required
          class="input-fintech w-full"
          placeholder="••••••••"
        />
      </div>

      <button type="submit" class="w-full btn-premium py-3 mt-2">Daftar Akun</button>
    </form>

    <p class="text-center text-xs text-zinc-400 mt-6">
      Sudah memiliki akun? <a href="/login" class="text-emerald-400 hover:text-emerald-300 font-semibold">Masuk di sini</a>
    </p>
  </div>
</div>
