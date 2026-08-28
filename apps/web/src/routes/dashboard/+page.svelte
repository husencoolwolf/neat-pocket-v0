<script>
  import { onMount } from 'svelte';
  import { apiFetch } from '$lib/api.js';
  import { invalidateAll } from '$app/navigation';
  import { formatCurrency, formatDateTimeLocal } from '$lib/format.js';
  import TransactionDetailModal from '$lib/components/TransactionDetailModal.svelte';
  export let data;

  let hideBalance = true;

  onMount(() => {
    try {
      const stored = localStorage.getItem('neat_hide_balance');
      if (stored !== null) {
        hideBalance = stored === 'true';
      }
    } catch (e) {}
  });

  /**
   * Toggles balance visibility state and persists the preference in localStorage.
   */
  function toggleHideBalance() {
    hideBalance = !hideBalance;
    try {
      localStorage.setItem('neat_hide_balance', String(hideBalance));
    } catch (e) {}
  }

  let showQuickAddModal = false;
  let isUploading = false;
  let selectedFile = null;

  let selectedDetailTx = null;
  let showDetailModal = false;

  let selectedCategoryId = '';
  let selectedSubcategoryId = '';
  let selectedCompositeKey = '';

  $: defaultPocketId = (data.pockets && data.pockets.find(p => p.isDefault)?._id) || (data.pockets && data.pockets[0]?._id) || '';
  $: defaultPaymentMethodId = (data.paymentMethods && (data.paymentMethods.find(pm => pm.slug === 'cash')?._id || data.paymentMethods[0]?._id)) || '';

  /**
   * Generates a fresh default state for quick transaction creation form.
   * @returns {Object} Initial quick transaction object.
   */
  function createDefaultQuickTx() {
    return {
      type: 'expense',
      amount: '',
      note: '',
      pocketId: defaultPocketId,
      labels: [],
      counterparty: '',
      paymentMethodId: defaultPaymentMethodId,
      location: '',
      date: formatDateTimeLocal(new Date())
    };
  }

  let quickTx = createDefaultQuickTx();

  $: if (showQuickAddModal && !quickTx.pocketId && defaultPocketId) {
    quickTx.pocketId = defaultPocketId;
  }

  $: if (showQuickAddModal && !quickTx.paymentMethodId && defaultPaymentMethodId) {
    quickTx.paymentMethodId = defaultPaymentMethodId;
  }

  $: filteredCategories = (data?.categories || []).filter(c => (quickTx.type === 'saving' ? true : c.type === quickTx.type));

  $: if (filteredCategories.length > 0 && !filteredCategories.some(c => c._id === selectedCategoryId)) {
    selectedCategoryId = filteredCategories[0]._id;
    selectedSubcategoryId = '';
    selectedCompositeKey = `${filteredCategories[0]._id}:`;
  }

  $: if (selectedCompositeKey) {
    const [catId, subId] = selectedCompositeKey.split(':');
    selectedCategoryId = catId;
    selectedSubcategoryId = subId || '';
  }

  /**
   * Submits the quick transaction form, uploading attachment if provided,
   * sending transaction POST request, resetting form state, and refreshing data.
   * @returns {Promise<void>}
   */
  async function handleQuickTx() {
    const selectedCat = (data?.categories || []).find(c => c._id === selectedCategoryId);
    const categoryName = selectedCat?.name || '';
    if (!quickTx.amount || !selectedCategoryId || !categoryName) return;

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
          categoryId: selectedCategoryId,
          subcategoryId: selectedSubcategoryId || null,
          category: categoryName,
          note: quickTx.note,
          pocketId: quickTx.pocketId || defaultPocketId,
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
      selectedSubcategoryId = '';
      if (filteredCategories.length > 0) {
        selectedCategoryId = filteredCategories[0]._id;
        selectedCompositeKey = `${filteredCategories[0]._id}:`;
      }
      showQuickAddModal = false;
      await invalidateAll();
    } catch (err) {
      isUploading = false;
      alert(err.message);
    }
  }

  /**
   * Deletes a transaction by ID after user confirmation, then invalidates data.
   * @param {string} id - Transaction unique identifier.
   * @returns {Promise<void>}
   */
  async function handleDeleteTransaction(id) {
    if (!confirm('Apakah anda yakin ingin menghapus transaksi ini?')) return;
    try {
      await apiFetch(`/api/transactions/${id}`, { method: 'DELETE' });
      await invalidateAll();
    } catch (e) {
      alert(e.message);
    }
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
  <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
    <div>
      <div class="flex items-center gap-3">
        <h1 class="text-3xl font-bold font-heading text-zinc-100">Overview</h1>
        <button
          type="button"
          on:click={toggleHideBalance}
          class="py-1.5 px-3 rounded-xl bg-zinc-900/90 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 border border-zinc-800 transition-all flex items-center gap-2 text-xs font-medium"
          title={hideBalance ? 'Tampilkan Nominal Saldo' : 'Sembunyikan Saldo'}
          aria-label={hideBalance ? 'Tampilkan Nominal Saldo' : 'Sembunyikan Saldo'}
        >
          {#if hideBalance}
            <!-- Eye Off Icon -->
            <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 text-emerald-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
              <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
              <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
              <line x1="2" y1="2" x2="22" y2="22" />
            </svg>
            <span class="text-zinc-300 text-xs font-medium">Saldo Tersembunyi</span>
          {:else}
            <!-- Eye Open Icon -->
            <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 text-zinc-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            <span class="text-zinc-400 text-xs font-medium">Sembunyikan</span>
          {/if}
        </button>
      </div>
      <p class="text-zinc-400 text-sm mt-1">Ringkasan keuangan dan konsolidasi saldo pocket Anda</p>
    </div>
    <button 
      type="button" 
      on:click={() => (showQuickAddModal = true)} 
      class="btn-premium self-start sm:self-auto flex items-center gap-2"
    >
      <span>+</span> Catat Transaksi
    </button>
  </div>

  <!-- Summary Cards Grid -->
  <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
    <div class="card-premium relative overflow-hidden group">
      <div class="absolute -right-6 -bottom-6 w-24 h-24 bg-teal-500/5 rounded-full blur-2xl group-hover:bg-teal-500/10 transition-all"></div>
      <span class="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Total Saldo (Pockets)</span>
      <h3 class="text-2xl font-extrabold font-heading mt-2 text-teal-400">
        {hideBalance ? 'Rp ••••••••' : formatCurrency(data.totalPocketBalance ?? data.summary.net, data?.user?.defaultCurrency)}
      </h3>
      <div class="mt-2 text-[11px] text-zinc-500 font-medium">Konsolidasi seluruh wadah uang</div>
    </div>

    <div class="card-premium relative overflow-hidden group">
      <div class="absolute -right-6 -bottom-6 w-24 h-24 bg-emerald-500/5 rounded-full blur-2xl group-hover:bg-emerald-500/10 transition-all"></div>
      <span class="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Pemasukan Bulan Ini</span>
      <h3 class="text-2xl font-extrabold font-heading mt-2 text-emerald-400">
        {hideBalance ? '+Rp ••••••••' : `+${formatCurrency(data.summary.income, data?.user?.defaultCurrency)}`}
      </h3>
      <div class="mt-2 text-[11px] text-emerald-500/80 font-medium">Bulan berjalan</div>
    </div>

    <div class="card-premium relative overflow-hidden group">
      <div class="absolute -right-6 -bottom-6 w-24 h-24 bg-rose-500/5 rounded-full blur-2xl group-hover:bg-rose-500/10 transition-all"></div>
      <span class="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Pengeluaran Bulan Ini</span>
      <h3 class="text-2xl font-extrabold font-heading mt-2 text-rose-400">
        {hideBalance ? '-Rp ••••••••' : `-${formatCurrency(data.summary.expense, data?.user?.defaultCurrency)}`}
      </h3>
      <div class="mt-2 text-[11px] text-rose-500/80 font-medium">Total belanja & tagihan</div>
    </div>

    <div class="card-premium relative overflow-hidden group">
      <div class="absolute -right-6 -bottom-6 w-24 h-24 bg-cyan-500/5 rounded-full blur-2xl group-hover:bg-cyan-500/10 transition-all"></div>
      <span class="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Net Arus Kas</span>
      <h3 class="text-2xl font-extrabold font-heading mt-2 {data.summary.net >= 0 ? 'text-emerald-400' : 'text-rose-400'}">
        {hideBalance ? 'Rp ••••••••' : `${data.summary.net >= 0 ? '+' : ''}${formatCurrency(data.summary.net, data?.user?.defaultCurrency)}`}
      </h3>
      <div class="mt-2 text-[11px] text-zinc-500 font-medium">Selisih masuk - keluar</div>
    </div>
  </div>

  <!-- Recent Transactions Full Width Section -->
  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <h2 class="text-lg font-bold font-heading text-zinc-100 flex items-center gap-2">
        <span>🕒</span> Transaksi Terbaru
      </h2>
      <a href="/transactions" class="text-xs font-semibold text-emerald-400 hover:text-emerald-300 transition-colors flex items-center gap-1">
        Lihat Semua ➔
      </a>
    </div>
    <div class="bg-[#12161f]/80 border border-zinc-800/80 rounded-2xl overflow-hidden divide-y divide-zinc-800/70 shadow-sm">
      {#each data.recentTransactions as tx}
        <div 
          class="p-4 flex items-center justify-between hover:bg-zinc-800/40 cursor-pointer transition-colors"
          on:click={() => { selectedDetailTx = tx; showDetailModal = true; }}
          role="button"
          tabindex="0"
          on:keydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { selectedDetailTx = tx; showDetailModal = true; } }}
        >
          <div class="flex items-center gap-3.5">
            {#if tx.attachments && tx.attachments.length > 0}
              {@const imgUrl = getAttachmentViewUrl(tx.attachments[0])}
              <div class="w-10 h-10 rounded-xl bg-zinc-800 overflow-hidden border border-zinc-700/60 flex-shrink-0">
                <img src={imgUrl} alt="Attachment" class="w-full h-full object-cover" />
              </div>
            {:else}
              <div class="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-lg flex-shrink-0">
                {tx.categoryId?.icon || (tx.type === 'income' ? '💰' : tx.type === 'saving' ? '👛' : '🍔')}
              </div>
            {/if}
            <div>
              <h4 class="font-semibold text-sm text-zinc-200">
                {tx.categoryId?.name || tx.category}{#if tx.subcategoryId?.name} <span class="text-zinc-400 font-normal text-xs">• {tx.subcategoryId.name}</span>{/if}
              </h4>
              <p class="text-xs text-zinc-500 whitespace-pre-line mt-0.5">
                {tx.note || 'Tanpa catatan'} • {new Date(tx.date).toLocaleDateString('id-ID')}
                {#if tx.pocketId}
                  • <span class="text-teal-400">{tx.pocketId.name || 'Pocket'}</span>
                {/if}
              </p>
            </div>
          </div>
          <span class="font-bold text-sm {tx.type === 'income' ? 'text-emerald-400' : tx.type === 'expense' ? 'text-rose-400' : 'text-teal-400'}">
            {hideBalance ? '••••••' : `${tx.type === 'income' || tx.type === 'saving' ? '+' : '-'}${formatCurrency(tx.amount, data?.user?.defaultCurrency)}`}
          </span>
        </div>
      {/each}
      {#if data.recentTransactions.length === 0}
        <div class="p-10 text-center text-zinc-500 text-sm">Belum ada transaksi. Tambahkan transaksi pertama Anda!</div>
      {/if}
    </div>
  </div>

  <!-- Sticky Floating Action Button (FAB) -->
  <button
    type="button"
    on:click={() => (showQuickAddModal = true)}
    class="fixed bottom-6 left-6 z-40 flex items-center justify-center w-13 h-13 bg-gradient-to-tr from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-zinc-950 rounded-full shadow-xl shadow-emerald-500/25 hover:scale-105 active:scale-95 transition-all duration-200 group"
    title="Tambah Transaksi"
    aria-label="Tambah Transaksi"
  >
    <svg xmlns="http://www.w3.org/2000/svg" class="w-6 h-6 group-hover:rotate-90 transition-transform duration-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M12 4v16m8-8H4" />
    </svg>
  </button>

  <!-- Quick Add Transaction Modal -->
  {#if showQuickAddModal}
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/80 backdrop-blur-md p-4 overflow-y-auto">
      <div class="bg-[#12161f] border border-zinc-800 w-full max-w-xl rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6 my-8">
        <div class="flex items-center justify-between border-b border-zinc-800/80 pb-4">
          <div>
            <h3 class="text-xl font-bold font-heading text-zinc-100">Catat Transaksi</h3>
            <p class="text-xs text-zinc-400 mt-0.5">Tambah pengeluaran, pemasukan, atau tabungan baru</p>
          </div>
          <button type="button" on:click={() => showQuickAddModal = false} aria-label="Tutup modal" class="text-zinc-400 hover:text-zinc-200 p-2 rounded-xl hover:bg-zinc-800 transition-colors text-sm">
            ✕
          </button>
        </div>

        <form on:submit|preventDefault={handleQuickTx} class="space-y-4">
          <div>
            <span class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">Tipe Transaksi</span>
            <div class="grid grid-cols-3 gap-2 bg-zinc-950 p-1.5 rounded-xl border border-zinc-800">
              <button type="button" class="py-2 text-xs font-semibold rounded-lg transition-all {quickTx.type === 'expense' ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30' : 'text-zinc-400 hover:text-zinc-200'}" on:click={() => { quickTx.type = 'expense'; }}>Pengeluaran</button>
              <button type="button" class="py-2 text-xs font-semibold rounded-lg transition-all {quickTx.type === 'income' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'text-zinc-400 hover:text-zinc-200'}" on:click={() => { quickTx.type = 'income'; }}>Pemasukan</button>
              <button type="button" class="py-2 text-xs font-semibold rounded-lg transition-all {quickTx.type === 'saving' ? 'bg-teal-500/20 text-teal-400 border border-teal-500/30' : 'text-zinc-400 hover:text-zinc-200'}" on:click={() => { quickTx.type = 'saving'; }}>Tabungan</button>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="quick-amount">Jumlah ({data?.user?.defaultCurrency || 'IDR'})</label>
              <input id="quick-amount" type="number" required bind:value={quickTx.amount} placeholder="50000" class="input-fintech w-full" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="quick-date">Tanggal & Jam</label>
              <input
                id="quick-date"
                type="datetime-local"
                bind:value={quickTx.date}
                on:click={(e) => { const el = /** @type {HTMLInputElement} */ (e.currentTarget); if (el.showPicker) el.showPicker(); }}
                class="input-fintech w-full text-xs cursor-pointer"
              />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="quick-pocket">Pocket (Wadah Uang) *</label>
              <select id="quick-pocket" required bind:value={quickTx.pocketId} class="input-fintech w-full">
                {#each data.pockets as pocket}
                  <option value={pocket._id}>{pocket.name} ({pocket.kind}){pocket.isDefault ? ' - Default' : ''}</option>
                {/each}
              </select>
            </div>

            <div>
              <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="quick-category">Kategori & Subkategori *</label>
              <select id="quick-category" required bind:value={selectedCompositeKey} class="input-fintech w-full">
                {#each filteredCategories as cat}
                  <optgroup label="{cat.icon || '🏷️'} {cat.name}">
                    <option value="{cat._id}:">{cat.icon || '🏷️'} {cat.name} (Umum / Tanpa Subkategori)</option>
                    {#each (cat.subcategories || []) as sub}
                      <option value="{cat._id}:{sub._id}">&nbsp;&nbsp;&nbsp;{sub.icon || '•'} {sub.name}</option>
                    {/each}
                  </optgroup>
                {/each}
              </select>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="quick-counterparty">{quickTx.type === 'income' ? 'Payer (Sumber)' : 'Penerima (Payee)'}</label>
              <input id="quick-counterparty" type="text" bind:value={quickTx.counterparty} placeholder={quickTx.type === 'income' ? 'Perusahaan' : 'Indomaret'} class="input-fintech w-full" />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="quick-pm">Metode Pembayaran *</label>
              <select id="quick-pm" required bind:value={quickTx.paymentMethodId} class="input-fintech w-full">
                {#each data.paymentMethods as pm}
                  <option value={pm._id}>{pm.icon || '💳'} {pm.name}</option>
                {/each}
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="quick-location">Lokasi</label>
              <input id="quick-location" type="text" bind:value={quickTx.location} placeholder="Malang" class="input-fintech w-full" />
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="quick-file">Attachment (Upload File/Struk)</label>
            <input id="quick-file" type="file" accept="image/*,.pdf" on:change={(e) => selectedFile = e.target.files[0]} class="input-fintech w-full text-xs file:mr-3 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-emerald-500/10 file:text-emerald-400 hover:file:bg-emerald-500/20 cursor-pointer" />
          </div>

          <div>
            <span class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">Labels</span>
            <div class="flex flex-wrap gap-2 max-h-24 overflow-y-auto bg-zinc-950 p-2.5 rounded-xl border border-zinc-800">
              {#each data.labels as label}
                <label class="flex items-center gap-1.5 text-xs text-zinc-300 cursor-pointer bg-zinc-900 border border-zinc-800 px-2 py-1 rounded-lg">
                  <input type="checkbox" value={label._id} bind:group={quickTx.labels} class="accent-emerald-500 cursor-pointer" />
                  <span class="w-2.5 h-2.5 rounded-full" style="background-color: {label.color}"></span>
                  {label.name}
                </label>
              {/each}
              {#if data.labels.length === 0}
                <span class="text-xs text-zinc-500">Belum ada label. Kelola di Settings.</span>
              {/if}
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="quick-note">Catatan (Optional)</label>
            <input id="quick-note" type="text" bind:value={quickTx.note} placeholder="makan siang di warteg" class="input-fintech w-full" />
          </div>

          <div class="flex items-center gap-4 pt-4">
            <button type="submit" disabled={isUploading} class="flex-1 btn-premium py-2.5 text-sm font-semibold tracking-wider uppercase">
              {isUploading ? 'Uploading File...' : 'Catat Transaksi'}
            </button>
            <button type="button" on:click={() => showQuickAddModal = false} class="btn-secondary py-2.5 px-6">Batal</button>
          </div>
        </form>
      </div>
    </div>
  {/if}

  <!-- Transaction Detail Modal -->
  <TransactionDetailModal 
    isOpen={showDetailModal}
    tx={selectedDetailTx}
    currency={data?.user?.defaultCurrency || 'IDR'}
    categories={data?.categories || []}
    pockets={data?.pockets || []}
    labels={data?.labels || []}
    paymentMethods={data?.paymentMethods || []}
    on:close={() => { showDetailModal = false; selectedDetailTx = null; }}
    on:delete={(e) => { handleDeleteTransaction(e.detail.id); showDetailModal = false; selectedDetailTx = null; }}
  />
</div>
