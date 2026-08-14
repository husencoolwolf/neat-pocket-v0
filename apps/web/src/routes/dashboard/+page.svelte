<script>
  import { apiFetch } from '$lib/api.js';
  import { invalidateAll } from '$app/navigation';
  export let data;

  let showQuickAddModal = false;
  let isUploading = false;
  let selectedFile = null;

  /**
   * Generates a fresh default state for quick transaction creation form.
   * @returns {Object} Initial quick transaction object.
   */
  function createDefaultQuickTx() {
    return {
      type: 'expense',
      amount: '',
      category: 'Makan',
      note: '',
      pocketId: '',
      labels: [],
      counterparty: '',
      paymentMethodId: '',
      location: '',
      date: new Date().toISOString().substring(0, 16)
    };
  }

  let quickTx = createDefaultQuickTx();

  let categories = {
    income: ['Gaji', 'Bonus', 'Investasi', 'Lainnya'],
    expense: ['Makan', 'Transport', 'Belanja', 'Kesehatan', 'Tagihan', 'Hiburan', 'Lainnya'],
    saving: ['Tabungan']
  };

  $: selectedCategories = categories[quickTx.type];

  /**
   * Submits the quick transaction form, uploading attachment if provided,
   * sending transaction POST request, resetting form state, and refreshing data.
   * @returns {Promise<void>}
   */
  async function handleQuickTx() {
    if (!quickTx.amount || !quickTx.category) return;
    try {
      let attachmentId = null;
      if (selectedFile) {
        isUploading = true;
        const formData = new FormData();
        formData.append('file', selectedFile);
        const uploadRes = await apiFetch('/api/upload', {
          method: 'POST',
          body: formData
        });
        attachmentId = uploadRes?.data?._id || uploadRes?._id;
        isUploading = false;
      }

      await apiFetch('/api/transactions', {
        method: 'POST',
        body: JSON.stringify({
          type: quickTx.type,
          amount: parseFloat(quickTx.amount),
          category: quickTx.category,
          note: quickTx.note,
          pocketId: quickTx.pocketId || null,
          labels: quickTx.labels,
          counterparty: quickTx.counterparty,
          paymentMethodId: quickTx.paymentMethodId || null,
          location: quickTx.location || null,
          date: quickTx.date ? new Date(quickTx.date) : new Date(),
          attachments: attachmentId ? [attachmentId] : []
        })
      });

      quickTx = createDefaultQuickTx();
      selectedFile = null;
      showQuickAddModal = false;
      await invalidateAll();
    } catch (err) {
      isUploading = false;
      alert(err.message);
    }
  }

  /**
   * Formats a numeric value into Indonesian Rupiah currency format.
   * @param {number} amount - Numeric amount to format.
   * @returns {string} Formatted IDR currency string.
   */
  function formatIdr(amount) {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(amount);
  }

  /**
   * Constructs view URL for a given attachment object or string identifier.
   * @param {Object|string|null} att - Attachment object or ID string.
   * @returns {string} Viewable URL for attachment.
   */
  function getAttachmentViewUrl(att) {
    if (!att) return '';
    if (typeof att === 'object' && att._id) return `/api/attachments/${att._id}/view`;
    if (typeof att === 'string') {
      if (att.startsWith('/') || att.startsWith('http')) return att;
      return `/api/attachments/${att}/view`;
    }
    return '';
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

  <!-- Recent Transactions Full Width Section -->
  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <h2 class="text-xl font-bold font-heading">Recent Transactions</h2>
      <a href="/transactions" class="text-sm text-indigo-400 hover:text-indigo-300 font-medium">Lihat Semua →</a>
    </div>
    <div class="bg-slate-900/40 border border-slate-800/80 rounded-2xl overflow-hidden divide-y divide-slate-800/80">
      {#each data.recentTransactions as tx}
        <div class="p-4 flex items-center justify-between hover:bg-slate-900/20 transition-colors">
          <div class="flex items-center gap-3">
            {#if tx.attachments && tx.attachments.length > 0}
              {@const imgUrl = getAttachmentViewUrl(tx.attachments[0])}
              <a href={imgUrl} target="_blank" class="w-10 h-10 rounded-xl bg-slate-800 overflow-hidden border border-slate-700 flex-shrink-0">
                <img src={imgUrl} alt="Attachment" class="w-full h-full object-cover" />
              </a>
            {:else}
              <div class="w-10 h-10 rounded-xl bg-slate-800/80 flex items-center justify-center text-slate-400 flex-shrink-0">
                📄
              </div>
            {/if}
            <div>
              <h4 class="font-semibold text-slate-200">{tx.category}</h4>
              <p class="text-xs text-slate-500 whitespace-pre-line">
                {tx.note || 'Tanpa catatan'} • {new Date(tx.date).toLocaleDateString('id-ID')}
                {#if tx.pocketId}
                  • <span class="text-indigo-400">Pocket: {tx.pocketId.name || 'Pocket'}</span>
                {/if}
              </p>
            </div>
          </div>
          <span class="font-bold text-sm {tx.type === 'income' ? 'text-emerald-400' : tx.type === 'expense' ? 'text-rose-400' : 'text-violet-400'}">
            {tx.type === 'income' ? '+' : '-'}{formatIdr(tx.amount)}
          </span>
        </div>
      {/each}
      {#if data.recentTransactions.length === 0}
        <div class="p-8 text-center text-slate-500">Belum ada transaksi. Tambahkan transaksi pertama Anda!</div>
      {/if}
    </div>
  </div>

  <!-- Sticky Floating Action Button (FAB - WhatsApp Style at Bottom Left) -->
  <button
    type="button"
    on:click={() => (showQuickAddModal = true)}
    class="fixed bottom-6 left-6 z-40 flex items-center justify-center w-14 h-14 bg-gradient-to-tr from-indigo-600 to-violet-500 hover:from-indigo-500 hover:to-violet-400 text-white rounded-full shadow-xl shadow-indigo-600/30 hover:scale-110 active:scale-95 transition-all duration-200 group"
    title="Tambah Transaksi"
    aria-label="Tambah Transaksi"
  >
    <svg xmlns="http://www.w3.org/2000/svg" class="w-7 h-7 group-hover:rotate-90 transition-transform duration-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M12 4v16m8-8H4" />
    </svg>
  </button>

  <!-- Quick Add Transaction Modal -->
  {#if showQuickAddModal}
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4 overflow-y-auto">
      <div class="bg-slate-900 border border-slate-800 w-full max-w-xl rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6 my-8">
        <div class="flex items-center justify-between border-b border-slate-800 pb-4">
          <div>
            <h3 class="text-xl font-bold font-heading text-slate-100">Catat Transaksi</h3>
            <p class="text-xs text-slate-400">Tambah pengeluaran, pemasukan, atau tabungan baru</p>
          </div>
          <button type="button" on:click={() => showQuickAddModal = false} aria-label="Tutup modal" class="text-slate-400 hover:text-slate-200 p-2 rounded-xl hover:bg-slate-800 transition-colors">
            ✕
          </button>
        </div>

        <form on:submit|preventDefault={handleQuickTx} class="space-y-4">
          <div>
            <span class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Tipe Transaksi</span>
            <div class="grid grid-cols-3 gap-2 bg-slate-950 p-1.5 rounded-xl border border-slate-800">
              <button type="button" class="py-2 text-xs font-semibold rounded-lg transition-all {quickTx.type === 'expense' ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30' : 'text-slate-400 hover:text-slate-200'}" on:click={() => { quickTx.type = 'expense'; quickTx.category = categories.expense[0]; }}>Pengeluaran</button>
              <button type="button" class="py-2 text-xs font-semibold rounded-lg transition-all {quickTx.type === 'income' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'text-slate-400 hover:text-slate-200'}" on:click={() => { quickTx.type = 'income'; quickTx.category = categories.income[0]; }}>Pemasukan</button>
              <button type="button" class="py-2 text-xs font-semibold rounded-lg transition-all {quickTx.type === 'saving' ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30' : 'text-slate-400 hover:text-slate-200'}" on:click={() => { quickTx.type = 'saving'; quickTx.category = categories.saving[0]; }}>Tabungan</button>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-amount">Jumlah (IDR)</label>
              <input id="quick-amount" type="number" required bind:value={quickTx.amount} placeholder="50000" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors text-sm" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-date">Tanggal & Waktu</label>
              <input id="quick-date" type="datetime-local" bind:value={quickTx.date} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 focus:outline-none text-xs" />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-pocket">Pocket (Opsional)</label>
              <select id="quick-pocket" bind:value={quickTx.pocketId} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors text-sm">
                <option value="">Tanpa Pocket (Opsional)</option>
                {#each data.pockets as pocket}
                  <option value={pocket._id}>{pocket.name} ({pocket.kind})</option>
                {/each}
              </select>
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-category">Kategori</label>
              <select id="quick-category" bind:value={quickTx.category} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors text-sm">
                {#each selectedCategories as cat}
                  <option value={cat}>{cat}</option>
                {/each}
              </select>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-counterparty">{quickTx.type === 'income' ? 'Payer (Sumber)' : 'Penerima (Payee)'}</label>
              <input id="quick-counterparty" type="text" bind:value={quickTx.counterparty} placeholder={quickTx.type === 'income' ? 'Perusahaan' : 'Indomaret'} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 focus:outline-none focus:border-indigo-500 text-sm" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-pm">Metode Pembayaran</label>
              <select id="quick-pm" bind:value={quickTx.paymentMethodId} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors text-sm">
                <option value="">Pilih Metode (Opsional)</option>
                {#each data.paymentMethods as pm}
                  <option value={pm._id}>{pm.name}</option>
                {/each}
              </select>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-location">Lokasi</label>
              <input id="quick-location" type="text" bind:value={quickTx.location} placeholder="Malang" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 focus:outline-none text-sm" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-file">Attachment (Upload File/Struk)</label>
              <input id="quick-file" type="file" accept="image/*,.pdf" on:change={(e) => selectedFile = e.target.files[0]} class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-300 text-xs focus:outline-none file:mr-3 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-indigo-500/20 file:text-indigo-400 hover:file:bg-indigo-500/30 cursor-pointer" />
            </div>
          </div>

          <div>
            <span class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Labels</span>
            <div class="flex flex-wrap gap-2 max-h-24 overflow-y-auto bg-slate-950 p-2.5 rounded-xl border border-slate-800">
              {#each data.labels as label}
                <label class="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer bg-slate-900 border border-slate-800 px-2 py-1 rounded-lg">
                  <input type="checkbox" value={label._id} bind:group={quickTx.labels} class="accent-indigo-500 cursor-pointer" />
                  <span class="w-2.5 h-2.5 rounded-full" style="background-color: {label.color}"></span>
                  {label.name}
                </label>
              {/each}
              {#if data.labels.length === 0}
                <span class="text-xs text-slate-500">Belum ada label. Kelola di Settings.</span>
              {/if}
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="quick-note">Catatan (Optional)</label>
            <input id="quick-note" type="text" bind:value={quickTx.note} placeholder="makan siang di warteg" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 focus:outline-none focus:border-indigo-500 transition-colors text-sm" />
          </div>

          <div class="flex items-center gap-4 pt-4">
            <button type="submit" disabled={isUploading} class="flex-1 btn-premium py-2.5 text-sm font-semibold tracking-wider uppercase">
              {isUploading ? 'Uploading File...' : 'Catat Transaksi'}
            </button>
            <button type="button" on:click={() => showQuickAddModal = false} class="bg-slate-800 hover:bg-slate-750 text-slate-300 font-semibold py-2.5 px-6 rounded-xl transition-all">Batal</button>
          </div>
        </form>
      </div>
    </div>
  {/if}
</div>
