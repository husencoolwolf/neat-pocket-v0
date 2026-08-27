<script>
  export let data;
</script>

<div class="max-w-xl mx-auto mt-8 space-y-6">
  <div class="flex items-center justify-between">
    <div>
      <h1 class="text-2xl font-bold font-heading text-zinc-100">💳 Metode Pembayaran</h1>
      <p class="text-xs text-zinc-400 mt-0.5">Daftar metode pembayaran standar sistem</p>
    </div>
    <a href="/settings" class="text-xs text-zinc-400 hover:text-zinc-200">← Kembali ke Settings</a>
  </div>

  <div class="bg-[#12161f]/80 border border-zinc-800/80 rounded-2xl overflow-hidden divide-y divide-zinc-800/70 shadow-sm">
    {#each data.paymentMethods as pm}
      <div class="p-4 flex items-center justify-between hover:bg-zinc-800/30 transition-colors">
        <div class="flex items-center gap-3.5">
          <div class="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-lg flex-shrink-0">
            {pm.icon || '💳'}
          </div>
          <div>
            <span class="font-semibold text-zinc-200 text-sm block">{pm.name}</span>
            <span class="text-[10px] text-zinc-500 font-mono uppercase tracking-wider">{pm.category || 'other'}</span>
          </div>
        </div>
        <span class="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 font-medium border border-emerald-500/20">
          Tersedia
        </span>
      </div>
    {/each}
    {#if data.paymentMethods.length === 0}
      <div class="p-8 text-center text-zinc-500 text-sm">Belum ada metode pembayaran tersedia.</div>
    {/if}
  </div>
</div>
