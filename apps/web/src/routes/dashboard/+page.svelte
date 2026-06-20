<script>
  import { apiFetch } from '$lib/api.js';
  import { invalidateAll } from '$app/navigation';
  export let data;

  let quickTx = {
    type: 'expense',
    amount: '',
    category: 'Makan',
    note: '',
    pocketId: '',
    labels: [],
    counterparty: '',
    paymentMethodId: '',
    location: '',
    date: new Date().toISOString().substring(0, 16),
    attachment: ''
  };

  let categories = {
    income: ['Gaji', 'Bonus', 'Investasi', 'Lainnya'],
    expense: ['Makan', 'Transport', 'Belanja', 'Kesehatan', 'Tagihan', 'Hiburan', 'Lainnya'],
    saving: ['Tabungan']
  };

  $: selectedCategories = categories[quickTx.type];

  $: {
    if (data.pockets.length > 0 && !quickTx.pocketId) {
      const def = data.pockets.find(p => p.isDefault);
      quickTx.pocketId = def ? def._id : data.pockets[0]._id;
    }
    if (data.paymentMethods.length > 0 && !quickTx.paymentMethodId) {
      const def = data.paymentMethods.find(pm => pm.isDefault);
      if (def) quickTx.paymentMethodId = def._id;
    }
  }

  async function handleQuickTx() {
    if (!quickTx.amount || !quickTx.category || !quickTx.pocketId) return;
    try {
      await apiFetch('/api/transactions', {
        method: 'POST',
        body: JSON.stringify({
          type: quickTx.type,
          amount: parseFloat(quickTx.amount),
          category: quickTx.category,
          note: quickTx.note,
          pocketId: quickTx.pocketId,
          labels: quickTx.labels,
          counterparty: quickTx.counterparty,
          paymentMethodId: quickTx.paymentMethodId || null,
          location: quickTx.location || null,
          date: quickTx.date ? new Date(quickTx.date) : new Date(),
          attachments: quickTx.attachment ? [quickTx.attachment] : []
        })
      });
      quickTx.amount = '';
      quickTx.note = '';
      quickTx.labels = [];
      quickTx.counterparty = '';
      quickTx.location = '';
      quickTx.attachment = '';
      quickTx.date = new Date().toISOString().substring(0, 16);
      await invalidateAll();
    } catch (err) {
      alert(err.message);
    }
  }

  function formatIdr(amount) {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(amount);
  }
</script>

<div class="space-y-8">
  <div>
    <h1 class="text-3xl font-bold font-heading mb-2">Overview</h1>
    <p class="text-slate-400">Ringkasan keuangan dan tabungan personal Anda</p>
  </div>

  <!-- Summary Cards Grid -->
  <div class="grid grid-cols-1 md:grid-cols-4 gap-6">
    <div class="card-premium bg-gradient-to-br from-indigo-950/20 to-slate-900/40">
      <span class="text-xs font-semibold uppercase tracking-wider text-slate-400">Net Balance</span>
      <h3 class="text-2xl font-bold font-heading mt-2 text-indigo-400">{formatIdr(data.summary.net)}</h3>
    </div>
    <div class="card-premium">
      <span class="text-xs font-semibold uppercase tracking-wider text-slate-400">Pemasukan</span>
      <h3 class="text-2xl font-bold font-heading mt-2 text-emerald-400">+{formatIdr(data.summary.income)}</h3>
    </div>
    <div class="card-premium">
      <span class="text-xs font-semibold uppercase tracking-wider text-slate-400">Pengeluaran</span>
      <h3 class="text-2xl font-bold font-heading mt-2 text-rose-400">-{formatIdr(data.summary.expense)}</h3>
    </div>
    <div class="card-premium">
      <span class="text-xs font-semibold uppercase tracking-wider text-slate-400">Tabungan (Pockets)</span>
      <h3 class="text-2xl font-bold font-heading mt-2 text-violet-400">+{formatIdr(data.summary.saving)}</h3>
    </div>
  </div>

  <!-- Main Content Grid -->
  <div class="grid grid-cols-1 lg:grid-cols-3 gap-8">
    <!-- Left 2 Cols: Recent Tx & Pockets -->
    <div class="lg:col-span-2 space-y-8">
      <!-- Pockets -->
      <div class="space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="text-xl font-bold font-heading">Active Pockets</h2>
          <a href="/pockets" class="text-sm text-indigo-400 hover:text-indigo-300 font-medium">Manage Pockets →</a>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          {#each data.pockets as pocket}
            <div class="card-premium flex flex-col justify-between h-36">
              <div class="flex items-start justify-between">
                <div>
                  <span class="text-2xl">{pocket.icon || '💼'}</span>
                  <h4 class="font-bold mt-1 text-slate-200">{pocket.name}</h4>
                </div>
                <span class="text-xs font-semibold uppercase px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">{pocket.kind}</span>
              </div>
              <div>
                <div class="flex items-baseline justify-between text-sm mb-1">
                  <span class="text-slate-400">Balance</span>
                  <span class="font-semibold text-slate-200">{formatIdr(pocket.currentBalance)}</span>
                </div>
                {#if pocket.targetAmount}
                  <div class="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                    <div class="bg-indigo-500 h-full rounded-full" style="width: {Math.min(100, (pocket.currentBalance / pocket.targetAmount) * 100)}%"></div>
                  </div>
                {/if}
              </div>
            </div>
          {/each}
          {#if data.pockets.length === 0}
            <div class="col-span-2 border border-dashed border-slate-800 rounded-2xl p-8 text-center text-slate-500">
              Belum ada pocket tabungan. Mulai buat pocket tabungan baru!
            </div>
          {/if}
        </div>
      </div>

      <!-- Recent Transactions -->
      <div class="space-y-4">
        <h2 class="text-xl font-bold font-heading">Recent Transactions</h2>
        <div class="bg-slate-900/40 border border-slate-800/80 rounded-2xl overflow-hidden divide-y divide-slate-800/80">
          {#each data.recentTransactions as tx}
            <div class="p-4 flex items-center justify-between hover:bg-slate-900/20 transition-colors">
              <div>
                <h4 class="font-semibold text-slate-200">{tx.category}</h4>
                <p class="text-xs text-slate-500 whitespace-pre-line">{tx.note || 'No note'} • {new Date(tx.date).toLocaleDateString('id-ID')}</p>
              </div>
              <span class="font-bold text-sm {tx.type === 'income' ? 'text-emerald-400' : tx.type === 'expense' ? 'text-rose-400' : 'text-violet-400'}">
                {tx.type === 'income' ? '+' : '-'}{formatIdr(tx.amount)}
              </span>
            </div>
          {/each}
          {#if data.recentTransactions.length === 0}
            <div class="p-8 text-center text-slate-500">Belum ada transaksi.</div>
          {/if}
        </div>
      </div>
    </div>

    <!-- Right Col: Quick Transaction -->
    <div>
      <div class="card-premium sticky top-24 space-y-6">
        <h3 class="text-lg font-bold font-heading">Quick Add Transaction</h3>
        <form on:submit|preventDefault={handleQuickTx} class="space-y-4">
          <div>
            <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Type</label>
            <div class="grid grid-cols-3 gap-2 bg-slate-950 p-1 rounded-xl border border-slate-850">
              <button type="button" class="py-1.5 text-xs font-semibold rounded-lg {quickTx.type === 'expense' ? 'bg-rose-500/20 text-rose-400' : 'text-slate-400'}" on:click={() => { quickTx.type = 'expense'; quickTx.category = categories.expense[0]; }}>Expense</button>
              <button type="button" class="py-1.5 text-xs font-semibold rounded-lg {quickTx.type === 'income' ? 'bg-emerald-500/20 text-emerald-400' : 'text-slate-400'}" on:click={() => { quickTx.type = 'income'; quickTx.category = categories.income[0]; }}>Income</button>
              <button type="button" class="py-1.5 text-xs font-semibold rounded-lg {quickTx.type === 'saving' ? 'bg-indigo-500/20 text-indigo-400' : 'text-slate-400'}" on:click={() => { quickTx.type = 'saving'; quickTx.category = categories.saving[0]; }}>Saving</button>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-amount">Jumlah (IDR)</label>
              <input id="quick-amount" type="number" required bind:value={quickTx.amount} placeholder="50000" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors text-sm" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-date">Tanggal & Waktu</label>
              <input id="quick-date" type="datetime-local" bind:value={quickTx.date} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-slate-100 focus:outline-none text-xs" />
            </div>
          </div>

          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-pocket">Pocket</label>
              <select id="quick-pocket" required bind:value={quickTx.pocketId} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors text-sm">
                {#each data.pockets as pocket}
                  <option value={pocket._id}>{pocket.name}</option>
                {/each}
              </select>
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-category">Kategori</label>
              <select id="quick-category" bind:value={quickTx.category} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors text-sm">
                {#each selectedCategories as cat}
                  <option value={cat}>{cat}</option>
                {/each}
              </select>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-counterparty">{quickTx.type === 'income' ? 'Payer' : 'Payee'}</label>
              <input id="quick-counterparty" type="text" bind:value={quickTx.counterparty} placeholder={quickTx.type === 'income' ? 'Kantor' : 'Indomaret'} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-slate-100 focus:outline-none focus:border-indigo-500 text-sm" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-pm">Payment Method</label>
              <select id="quick-pm" bind:value={quickTx.paymentMethodId} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors text-sm">
                <option value="">Pilih Metode</option>
                {#each data.paymentMethods as pm}
                  <option value={pm._id}>{pm.name}</option>
                {/each}
              </select>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-location">Lokasi</label>
              <input id="quick-location" type="text" bind:value={quickTx.location} placeholder="Malang" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-slate-100 focus:outline-none text-sm" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-attachment">Attachment URL</label>
              <input id="quick-attachment" type="text" bind:value={quickTx.attachment} placeholder="https://..." class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-slate-100 focus:outline-none text-sm" />
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-labels">Labels (Multiple)</label>
            <div class="flex flex-wrap gap-2 max-h-24 overflow-y-auto bg-slate-950 p-2.5 rounded-xl border border-slate-800">
              {#each data.labels as label}
                <label class="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer bg-slate-900 border border-slate-800 px-2 py-1 rounded-lg">
                  <input type="checkbox" value={label._id} bind:group={quickTx.labels} class="accent-indigo-500 cursor-pointer" />
                  <span class="w-2.5 h-2.5 rounded-full" style="background-color: {label.color}"></span>
                  {label.name}
                </label>
              {/each}
              {#if data.labels.length === 0}
                <span class="text-xs text-slate-500">Belum ada label. Kelola di menu Settings.</span>
              {/if}
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-note">Catatan (Optional)</label>
            <input id="quick-note" type="text" bind:value={quickTx.note} placeholder="makan siang di warteg" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors text-sm" />
          </div>

          <button type="submit" class="w-full btn-premium py-2 text-sm font-semibold tracking-wider uppercase">Catat Transaksi</button>
        </form>
      </div>
    </div>
  </div>
</div>
