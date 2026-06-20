<script>
  import { apiFetch } from '$lib/api.js';
  import { invalidateAll } from '$app/navigation';
  export let data;

  let showModal = false;
  let newPocket = {
    name: '',
    kind: 'cash',
    targetAmount: '',
    description: '',
    icon: '🏖️',
    color: '#6366f1',
    isDefault: false
  };

  async function handleCreate() {
    if (!newPocket.name || !newPocket.kind) return;
    try {
      await apiFetch('/api/pockets', {
        method: 'POST',
        body: JSON.stringify({
          name: newPocket.name,
          kind: newPocket.kind,
          targetAmount: newPocket.targetAmount ? parseFloat(newPocket.targetAmount) : null,
          description: newPocket.description || null,
          icon: newPocket.icon,
          color: newPocket.color,
          isDefault: newPocket.isDefault
        })
      });
      showModal = false;
      newPocket = { name: '', kind: 'cash', targetAmount: '', description: '', icon: '🏖️', color: '#6366f1', isDefault: false };
      await invalidateAll();
    } catch (e) {
      alert(e.message);
    }
  }

  function formatIdr(amount) {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(amount);
  }
</script>

<div class="space-y-6">
  <div class="flex items-center justify-between">
    <div>
      <h1 class="text-3xl font-bold font-heading mb-1">Savings Pockets</h1>
      <p class="text-slate-400">Pilah pos tabungan dan aset investasi Anda</p>
    </div>
    <button on:click={() => showModal = true} class="btn-premium">Buat Pocket</button>
  </div>

  <!-- Pockets Grid -->
  <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
    {#each data.pockets as pocket}
      <a href="/pockets/{pocket._id}" class="card-premium flex flex-col justify-between h-44 border-t-4 hover:border-indigo-400 transition-colors" style="border-top-color: {pocket.color || '#6366f1'}">
        <div class="flex items-start justify-between">
          <div>
            <span class="text-3xl">{pocket.icon || '💼'}</span>
            <h3 class="font-bold text-lg mt-2 text-slate-100 flex items-center gap-1.5">
              {pocket.name}
              {#if pocket.isDefault}
                <span class="text-[9px] font-bold uppercase px-1 py-0.5 rounded bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">DEFAULT</span>
              {/if}
            </h3>
            <p class="text-xs text-slate-500 mt-1">{pocket.description || 'Tanpa deskripsi'}</p>
          </div>
          <span class="text-xs font-semibold uppercase px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 border border-slate-700">{pocket.kind}</span>
        </div>

        <div class="space-y-2">
          <div class="flex items-baseline justify-between text-sm">
            <span class="text-slate-400">Saldo</span>
            <span class="font-bold text-slate-200">{formatIdr(pocket.currentBalance)}</span>
          </div>
          {#if pocket.targetAmount}
            <div class="flex items-center justify-between text-xs text-slate-500">
              <span>Target: {formatIdr(pocket.targetAmount)}</span>
              <span>{Math.round((pocket.currentBalance / pocket.targetAmount) * 100)}%</span>
            </div>
            <div class="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
              <div class="bg-indigo-500 h-full rounded-full" style="width: {Math.min(100, (pocket.currentBalance / pocket.targetAmount) * 100)}%"></div>
            </div>
          {/if}
        </div>
      </a>
    {/each}
    {#if data.pockets.length === 0}
      <div class="col-span-3 border border-dashed border-slate-800 rounded-3xl p-16 text-center text-slate-500">
        Belum ada savings pocket. Ketuk "Buat Pocket" di atas untuk memulai.
      </div>
    {/if}
  </div>

  <!-- Create Pocket Modal -->
  {#if showModal}
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div class="bg-slate-900 border border-slate-800 w-full max-w-lg rounded-2xl p-6 shadow-xl space-y-6">
        <h3 class="text-xl font-bold font-heading text-slate-100">Pocket Baru</h3>
        <form on:submit|preventDefault={handleCreate} class="space-y-4">
          <div>
            <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="new-name">Nama Pocket</label>
            <input id="new-name" type="text" required bind:value={newPocket.name} placeholder="Dana Darurat" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 focus:outline-none focus:border-indigo-500" />
          </div>

          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="new-kind">Kind (Aset)</label>
              <select id="new-kind" bind:value={newPocket.kind} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 focus:outline-none focus:border-indigo-500">
                <option value="cash">Cash (IDR)</option>
                <option value="gold">Gold (Emas)</option>
                <option value="stock">Stock (Saham)</option>
                <option value="crypto">Crypto</option>
              </select>
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="new-target">Target Saldo (Optional)</label>
              <input id="new-target" type="number" bind:value={newPocket.targetAmount} placeholder="10000000" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 focus:outline-none focus:border-indigo-500" />
            </div>
          </div>

          <div class="grid grid-cols-3 gap-4">
            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="new-icon">Icon (Emoji)</label>
              <input id="new-icon" type="text" bind:value={newPocket.icon} placeholder="🏖️" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 text-center focus:outline-none" />
            </div>
            <div class="col-span-2">
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="new-color">Color Hex</label>
              <input id="new-color" type="color" bind:value={newPocket.color} class="w-full bg-slate-950 border border-slate-800 h-11 rounded-xl cursor-pointer" />
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="new-desc">Deskripsi</label>
            <textarea id="new-desc" bind:value={newPocket.description} placeholder="Tabungan khusus cadangan darurat..." class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 h-20 focus:outline-none focus:border-indigo-500"></textarea>
          </div>

          <div class="flex items-center gap-2">
            <input id="new-default" type="checkbox" bind:checked={newPocket.isDefault} class="w-4 h-4 accent-indigo-500 cursor-pointer" />
            <label for="new-default" class="text-xs font-semibold text-slate-400 uppercase tracking-wider cursor-pointer">Set sebagai Pocket Default</label>
          </div>

          <div class="flex items-center gap-4 pt-4">
            <button type="submit" class="flex-1 btn-premium">Buat</button>
            <button type="button" on:click={() => showModal = false} class="flex-1 bg-slate-800 hover:bg-slate-750 text-slate-300 font-semibold py-2.5 px-4 rounded-xl transition-all">Batal</button>
          </div>
        </form>
      </div>
    </div>
  {/if}
</div>
