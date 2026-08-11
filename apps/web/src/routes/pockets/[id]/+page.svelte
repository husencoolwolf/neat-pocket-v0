<script>
  import { apiFetch } from '$lib/api.js';
  import { invalidateAll, goto } from '$app/navigation';
  export let data;

  let showModal = false;
  let topupAmount = '';
  let topupNote = '';

  let showEditModal = false;
  let editData = {
    name: '',
    kind: 'cash',
    targetAmount: '',
    description: '',
    icon: '',
    color: '',
    isDefault: false
  };

  $: pocket = data.pocket;
  $: entries = data.entries;

  function startEdit() {
    editData = {
      name: pocket.name,
      kind: pocket.kind,
      targetAmount: pocket.targetAmount || '',
      description: pocket.description || '',
      icon: pocket.icon || '💼',
      color: pocket.color || '#6366f1',
      isDefault: !!pocket.isDefault
    };
    showEditModal = true;
  }

  async function handleUpdate() {
    try {
      await apiFetch(`/api/pockets/${pocket._id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: editData.name,
          kind: editData.kind,
          targetAmount: editData.targetAmount ? parseFloat(editData.targetAmount) : null,
          description: editData.description || null,
          icon: editData.icon,
          color: editData.color,
          isDefault: editData.isDefault
        })
      });
      showEditModal = false;
      await invalidateAll();
    } catch (e) {
      alert(e.message);
    }
  }

  async function handleDeletePocket() {
    if (!confirm('Apakah anda yakin ingin menghapus pocket ini? Seluruh transaksi yang terhubung dengan pocket ini akan tetap tercatat namun pocketnya terhapus.')) return;
    try {
      await apiFetch(`/api/pockets/${pocket._id}`, { method: 'DELETE' });
      await goto('/pockets');
    } catch (e) {
      alert(e.message);
    }
  }

  // Compute SVG chart coordinates based on balance history over time
  // SVG Dimensions: 500 width, 200 height
  $: chartPoints = (() => {
    if (!entries || entries.length === 0) return [];
    
    // Chronological order (oldest to newest)
    const sorted = [...entries].sort((a, b) => new Date(a.date) - new Date(b.date));
    
    // Calculate cumulative balance points
    let balance = pocket.currentBalance - entries.reduce((acc, curr) => acc + curr.amountIdr, 0);
    const history = [];

    // Add starting point
    history.push({ date: sorted.length ? new Date(sorted[0].date) : new Date(), balance });

    sorted.forEach(entry => {
      balance += entry.amountIdr;
      history.push({ date: new Date(entry.date), balance });
    });

    const maxBal = Math.max(...history.map(h => h.balance), 1000);
    const minBal = Math.min(...history.map(h => h.balance), 0);
    const balDiff = maxBal - minBal || 1;

    return history.map((item, idx) => {
      const x = (idx / (history.length - 1 || 1)) * 500;
      const y = 200 - ((item.balance - minBal) / balDiff) * 160 - 20; // 20px padding top/bottom
      return { x, y, balance: item.balance, date: item.date };
    });
  })();

  $: pathString = chartPoints.map(p => `${p.x},${p.y}`).join(' L ');
  $: areaPathString = chartPoints.length 
    ? `M 0,200 L ${pathString} L 500,200 Z`
    : '';

  async function handleTopup() {
    if (!topupAmount) return;
    try {
      await apiFetch(`/api/pockets/${pocket._id}/topup`, {
        method: 'POST',
        body: JSON.stringify({
          amountIdr: parseFloat(topupAmount),
          note: topupNote || 'Topup Tabungan'
        })
      });
      showModal = false;
      topupAmount = '';
      topupNote = '';
      await invalidateAll();
    } catch (e) {
      alert(e.message);
    }
  }

  function formatIdr(amount) {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(amount);
  }
</script>

{#if !pocket}
  <div class="card-premium p-12 text-center text-rose-400">
    Pocket tidak ditemukan.
  </div>
{:else}
  <div class="space-y-8">
    <!-- Header -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div class="flex items-center gap-3">
        <span class="text-4xl">{pocket.icon || '💼'}</span>
        <div>
          <h1 class="text-3xl font-bold font-heading flex items-center gap-2">
            {pocket.name}
            {#if pocket.isDefault}
              <span class="text-xs font-bold uppercase px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">DEFAULT</span>
            {/if}
          </h1>
          <p class="text-slate-400 mt-1">{pocket.description || 'Tanpa deskripsi'}</p>
        </div>
      </div>
      <div class="flex items-center gap-3">
        <button on:click={() => showModal = true} class="btn-premium">Top-up Pocket</button>
        <button on:click={startEdit} class="bg-indigo-900/30 border border-indigo-500/30 text-indigo-400 font-semibold py-2.5 px-4 rounded-xl hover:bg-indigo-900/50 transition-all text-sm">Edit</button>
        <button on:click={handleDeletePocket} class="bg-rose-950/20 border border-rose-500/20 text-rose-400 font-semibold py-2.5 px-4 rounded-xl hover:bg-rose-950/50 transition-all text-sm">Hapus</button>
        <a href="/pockets" class="bg-slate-800 hover:bg-slate-750 text-slate-300 font-semibold py-2.5 px-5 rounded-xl transition-all text-sm">Kembali</a>
      </div>
    </div>

    <!-- Overview Cards -->
    <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
      <div class="card-premium">
        <span class="text-xs font-semibold uppercase tracking-wider text-slate-400">Current Valuation</span>
        <h3 class="text-2xl font-bold font-heading mt-2 text-indigo-400">{formatIdr(pocket.currentBalance)}</h3>
      </div>
      <div class="card-premium">
        <span class="text-xs font-semibold uppercase tracking-wider text-slate-400">Asset Type</span>
        <h3 class="text-2xl font-bold font-heading mt-2 text-slate-200 capitalize">{pocket.kind}</h3>
      </div>
      <div class="card-premium">
        <span class="text-xs font-semibold uppercase tracking-wider text-slate-400">Units Owned</span>
        <h3 class="text-2xl font-bold font-heading mt-2 text-emerald-400">
          {pocket.totalUnits ? pocket.totalUnits.toFixed(4) : '0'}
          <span class="text-sm font-medium text-slate-500">{pocket.kind === 'gold' ? 'grams' : pocket.kind === 'cash' ? 'IDR' : 'shares'}</span>
        </h3>
      </div>
    </div>

    <!-- Chart & Table Grid -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-8">
      <!-- SVG Area Chart -->
      <div class="lg:col-span-2 card-premium flex flex-col justify-between">
        <h3 class="text-lg font-bold font-heading mb-4">Balance Growth History</h3>
        <div class="relative w-full h-56 bg-slate-950/40 rounded-xl overflow-hidden border border-slate-850 p-2">
          {#if chartPoints.length > 1}
            <svg viewBox="0 0 500 200" preserveAspectRatio="none" class="w-full h-full overflow-visible">
              <defs>
                <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#6366f1" stop-opacity="0.3" />
                  <stop offset="100%" stop-color="#6366f1" stop-opacity="0.0" />
                </linearGradient>
              </defs>
              
              <!-- Area path fill -->
              <path d={areaPathString} fill="url(#chartGrad)" />
              
              <!-- Line path stroke -->
              <path d={`M ${pathString}`} fill="none" stroke="#6366f1" stroke-width="2.5" />
            </svg>
          {:else}
            <div class="w-full h-full flex items-center justify-center text-slate-500 text-sm">
              Grafik membutuhkan minimal 2 top-up entry.
            </div>
          {/if}
        </div>
      </div>

      <!-- Details Card -->
      <div class="card-premium h-fit space-y-4">
        <h3 class="text-lg font-bold font-heading">Asset Price Details</h3>
        <div class="space-y-3 divide-y divide-slate-800">
          <div class="pt-2 flex justify-between text-sm">
            <span class="text-slate-400">Asset Ticker</span>
            <span class="font-medium text-slate-200">{pocket.assetTicker || '-'}</span>
          </div>
          <div class="pt-3 flex justify-between text-sm">
            <span class="text-slate-400">Last Price per Unit</span>
            <span class="font-medium text-slate-200">{pocket.lastPricePerUnit ? formatIdr(pocket.lastPricePerUnit) : '-'}</span>
          </div>
          <div class="pt-3 flex justify-between text-sm">
            <span class="text-slate-400">Last Synced</span>
            <span class="font-medium text-slate-200">{pocket.lastPriceUpdatedAt ? new Date(pocket.lastPriceUpdatedAt).toLocaleString('id-ID') : 'Never'}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Historical Logs Table -->
    <div class="space-y-4">
      <h3 class="text-xl font-bold font-heading">Top-up History</h3>
      <div class="bg-slate-900/40 border border-slate-800/80 rounded-2xl overflow-hidden divide-y divide-slate-800/80">
        {#each entries as entry}
          <div class="p-4 flex flex-col md:flex-row md:items-center justify-between hover:bg-slate-900/20 transition-colors gap-2">
            <div>
              <p class="font-semibold text-slate-200">{entry.note || 'Pocket Topup'}</p>
              <p class="text-xs text-slate-500 mt-0.5">{new Date(entry.date).toLocaleString('id-ID')}</p>
            </div>
            <div class="flex items-center justify-between md:justify-end gap-8 text-right">
              {#if pocket.kind !== 'cash' && entry.units}
                <div>
                  <span class="text-xs text-slate-400 block">Units Added</span>
                  <span class="font-medium text-slate-300 text-sm">+{entry.units.toFixed(4)}</span>
                </div>
              {/if}
              <div>
                <span class="text-xs text-slate-400 block">Amount IDR</span>
                <span class="font-bold text-indigo-400 text-sm">+{formatIdr(entry.amountIdr)}</span>
              </div>
            </div>
          </div>
        {/each}
        {#if entries.length === 0}
          <div class="p-12 text-center text-slate-500">Belum ada riwayat top-up.</div>
        {/if}
      </div>
    </div>
  </div>

  <!-- Top-up Modal overlay -->
  {#if showModal}
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div class="bg-slate-900 border border-slate-800 w-full max-w-md rounded-2xl p-6 shadow-xl space-y-6">
        <h3 class="text-xl font-bold font-heading text-slate-100">Top-up Savings</h3>
        <form on:submit|preventDefault={handleTopup} class="space-y-4">
          <div>
            <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="topup-amount">Jumlah (IDR)</label>
            <input id="topup-amount" type="number" required bind:value={topupAmount} placeholder="500000" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 focus:outline-none focus:border-indigo-500" />
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="topup-note">Catatan</label>
            <input id="topup-note" type="text" bind:value={topupNote} placeholder="Menabung dari bonus lembur" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 focus:outline-none focus:border-indigo-500" />
          </div>

          <div class="flex items-center gap-4 pt-4">
            <button type="submit" class="flex-1 btn-premium">Simpan</button>
            <button type="button" on:click={() => showModal = false} class="flex-1 bg-slate-800 hover:bg-slate-750 text-slate-300 font-semibold py-2.5 px-4 rounded-xl transition-all">Batal</button>
          </div>
        </form>
      </div>
    </div>
  {/if}

  {#if showEditModal}
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div class="bg-slate-900 border border-slate-800 w-full max-w-lg rounded-2xl p-6 shadow-xl space-y-6">
        <h3 class="text-xl font-bold font-heading text-slate-100">Edit Pocket</h3>
        <form on:submit|preventDefault={handleUpdate} class="space-y-4">
          <div>
            <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="edit-name">Nama Pocket</label>
            <input id="edit-name" type="text" required bind:value={editData.name} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 focus:outline-none focus:border-indigo-500" />
          </div>

          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="edit-kind">Kind (Aset)</label>
              <select id="edit-kind" bind:value={editData.kind} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 focus:outline-none focus:border-indigo-500">
                <option value="cash">Cash (IDR)</option>
                <option value="gold">Gold (Emas)</option>
                <option value="stock">Stock (Saham)</option>
                <option value="crypto">Crypto</option>
              </select>
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="edit-target">Target Saldo (Optional)</label>
              <input id="edit-target" type="number" bind:value={editData.targetAmount} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 focus:outline-none" />
            </div>
          </div>

          <div class="grid grid-cols-3 gap-4">
            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="edit-icon">Icon (Emoji)</label>
              <input id="edit-icon" type="text" bind:value={editData.icon} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 text-center" />
            </div>
            <div class="col-span-2">
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="edit-color">Color Hex</label>
              <input id="edit-color" type="color" bind:value={editData.color} class="w-full bg-slate-950 border border-slate-800 h-11 rounded-xl cursor-pointer" />
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="edit-desc">Deskripsi</label>
            <textarea id="edit-desc" bind:value={editData.description} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 h-20 focus:outline-none"></textarea>
          </div>

          <div class="flex items-center gap-2">
            <input id="edit-default" type="checkbox" bind:checked={editData.isDefault} class="w-4 h-4 accent-indigo-500 cursor-pointer" />
            <label for="edit-default" class="text-xs font-semibold text-slate-400 uppercase tracking-wider cursor-pointer">Set sebagai Pocket Default</label>
          </div>

          <div class="flex items-center gap-4 pt-4">
            <button type="submit" class="flex-1 btn-premium">Simpan</button>
            <button type="button" on:click={() => showEditModal = false} class="flex-1 bg-slate-800 text-slate-300 font-semibold py-2.5 px-4 rounded-xl">Batal</button>
          </div>
        </form>
      </div>
    </div>
  {/if}
{/if}
