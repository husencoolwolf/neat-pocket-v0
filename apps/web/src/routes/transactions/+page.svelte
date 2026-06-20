<script>
  import { goto } from '$app/navigation';
  import { apiFetch } from '$lib/api.js';
  import { invalidateAll } from '$app/navigation';
  export let data;

  let filterType = '';
  let filterCategory = '';

  function handleFilter() {
    const params = new URLSearchParams();
    if (filterType) params.set('type', filterType);
    if (filterCategory) params.set('category', filterCategory);
    goto(`/transactions?${params.toString()}`);
  }

  async function handleDelete(id) {
    if (!confirm('Apakah anda yakin ingin menghapus transaksi ini?')) return;
    try {
      await apiFetch(`/api/transactions/${id}`, { method: 'DELETE' });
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
      <h1 class="text-3xl font-bold font-heading mb-1">Riwayat Transaksi</h1>
      <p class="text-slate-400">Total {data.total} transaksi tercatat</p>
    </div>
  </div>

  <!-- Filters Section -->
  <div class="card-premium p-4 flex flex-col md:flex-row gap-4 items-end">
    <div class="flex-1 w-full">
      <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="filter-type">Type</label>
      <select id="filter-type" bind:value={filterType} on:change={handleFilter} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-slate-100 focus:outline-none focus:border-indigo-500">
        <option value="">Semua Type</option>
        <option value="income">Income</option>
        <option value="expense">Expense</option>
        <option value="saving">Saving</option>
      </select>
    </div>

    <div class="flex-1 w-full">
      <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="filter-category">Kategori</label>
      <input id="filter-category" type="text" bind:value={filterCategory} placeholder="Cari kategori..." class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-slate-100 focus:outline-none focus:border-indigo-500" />
    </div>

    <button on:click={handleFilter} class="btn-premium w-full md:w-auto">Filter</button>
  </div>

  <!-- Transactions List -->
  <div class="bg-slate-900/40 border border-slate-800/80 rounded-2xl overflow-hidden divide-y divide-slate-800/80">
    {#each data.transactions as tx}
      <div class="p-5 flex items-center justify-between hover:bg-slate-900/20 transition-all duration-200">
        <div class="space-y-1.5">
          <div class="flex items-center gap-2">
            <h4 class="font-semibold text-slate-200">{tx.category}</h4>
            {#if tx.location}
              <span class="text-[10px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded flex items-center gap-1">📍 {tx.location}</span>
            {/if}
          </div>
          
          <p class="text-xs text-slate-500 whitespace-pre-line">
            {tx.note || 'Tanpa catatan'}
            {#if tx.counterparty}
              • <span class="text-slate-400 font-medium">{tx.type === 'income' ? 'Dari: ' : 'Kepada: '}{tx.counterparty}</span>
            {/if}
            {#if tx.pocketId}
              • <span class="text-indigo-400">Pocket: {tx.pocketId.name || 'Default'}</span>
            {/if}
            • {new Date(tx.date).toLocaleDateString('id-ID')}
          </p>

          {#if tx.labels && tx.labels.length > 0}
            <div class="flex flex-wrap gap-1.5 pt-1">
              {#each tx.labels as label}
                <span class="text-[9px] font-semibold px-2 py-0.5 rounded-full border border-slate-950 text-slate-200" style="background-color: {label.color || '#6366f1'}">
                  {label.name}
                </span>
              {/each}
            </div>
          {/if}
        </div>
        <div class="flex items-center gap-6">
          <span class="font-bold {tx.type === 'income' ? 'text-emerald-400' : tx.type === 'expense' ? 'text-rose-400' : 'text-violet-400'}">
            {tx.type === 'income' ? '+' : '-'}{formatIdr(tx.amount)}
          </span>
          <button on:click={() => handleDelete(tx._id)} class="text-rose-500/80 hover:text-rose-400 text-xs font-semibold px-3 py-1.5 rounded-lg hover:bg-rose-500/10 transition-colors">Hapus</button>
        </div>
      </div>
    {/each}
    {#if data.transactions.length === 0}
      <div class="p-12 text-center text-slate-500">Belum ada transaksi yang sesuai filter.</div>
    {/if}
  </div>
</div>
