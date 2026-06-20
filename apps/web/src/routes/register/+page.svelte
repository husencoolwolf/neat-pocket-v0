<script>
  import { enhance } from '$app/forms';
  export let form;
</script>

<div class="max-w-md mx-auto mt-12 md:mt-24">
  <div class="card-premium">
    <h2 class="text-2xl font-bold font-heading text-center mb-2">Create Account</h2>
    <p class="text-slate-400 text-sm text-center mb-8">Sign up to manage your pockets and budget</p>

    {#if form?.error}
      <div class="bg-rose-500/10 border border-rose-500/30 text-rose-400 text-sm p-4 rounded-xl mb-6">
        {form.error}
      </div>
    {/if}

    <form method="POST" action="?/register" use:enhance class="space-y-5">
      <div>
        <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="name">Full Name</label>
        <input
          id="name"
          name="name"
          type="text"
          required
          value={form?.name ?? ''}
          class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors"
          placeholder="John Doe"
        />
      </div>

      <div>
        <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="email">Email Address</label>
        <input
          id="email"
          name="email"
          type="email"
          required
          value={form?.email ?? ''}
          class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors"
          placeholder="name@domain.com"
        />
      </div>

      <div>
        <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="password">Password (min 8 chars)</label>
        <input
          id="password"
          name="password"
          type="password"
          required
          class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors"
          placeholder="••••••••"
        />
      </div>

      <button type="submit" class="w-full btn-premium py-3 mt-4">Sign Up</button>
    </form>

    <p class="text-center text-sm text-slate-400 mt-6">
      Already have an account? <a href="/login" class="text-indigo-400 hover:text-indigo-300 font-medium">Sign In</a>
    </p>
  </div>
</div>
