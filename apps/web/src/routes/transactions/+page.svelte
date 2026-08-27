<script>
  import { onMount, onDestroy } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { apiFetch } from '$lib/api.js';
  import { invalidateAll } from '$app/navigation';
  import { formatCurrency } from '$lib/format.js';
  import TransactionDetailModal from '$lib/components/TransactionDetailModal.svelte';
  import TimeframePicker from '$lib/components/TimeframePicker.svelte';
  import MultiSelectDropdown from '$lib/components/MultiSelectDropdown.svelte';
  import CategoryMultiSelectDropdown from '$lib/components/CategoryMultiSelectDropdown.svelte';
  import AmountRangeSlider from '$lib/components/AmountRangeSlider.svelte';

  export let data;

  // Form filter state (submitted on form submit or timeframe change)
  let filterSearch = $page.url.searchParams.get('search') || data?.search || '';
  let filterType = $page.url.searchParams.get('type') || '';
  let filterStartDate = $page.url.searchParams.get('startDate') || data?.startDate || '';
  let filterEndDate = $page.url.searchParams.get('endDate') || data?.endDate || '';

  // Multi-select categories and subcategories
  let selectedCategoryIds = ($page.url.searchParams.get('categoryIds') || data?.categoryIds || '')
    .split(',')
    .filter(Boolean);

  let selectedSubcategoryIds = ($page.url.searchParams.get('subcategoryIds') || data?.subcategoryIds || '')
    .split(',')
    .filter(Boolean);

  // Multi-select pockets, labels, currencies
  let selectedPocketIds = ($page.url.searchParams.get('pocketIds') || data?.pocketIds || '')
    .split(',')
    .filter(Boolean);

  let selectedLabelIds = ($page.url.searchParams.get('labelIds') || data?.labelIds || '')
    .split(',')
    .filter(Boolean);

  let selectedCurrencies = ($page.url.searchParams.get('currencies') || data?.currencies || '')
    .split(',')
    .filter(Boolean);

  let filterMinAmount = $page.url.searchParams.get('minAmount') || data?.minAmount || '';
  let filterMaxAmount = $page.url.searchParams.get('maxAmount') || data?.maxAmount || '';

  let showAdvancedFilters = false;

  // Active items list accumulating paginated transactions
  let items = [];
  let currentPage = 1;
  let totalCount = 0;
  let hasMore = true;
  let isLoadingMore = false;

  let sentinelElement = null;
  let observer = null;

  // Reactively sync initial items from server load data
  $: {
    items = data.transactions ? [...data.transactions] : [];
    currentPage = data.page || 1;
    totalCount = data.total || 0;
    hasMore = items.length < totalCount;
  }

  // Synchronize filter inputs when URL search parameters change externally
  let lastSearch = $page.url.search;
  $: if ($page.url.search !== lastSearch) {
    lastSearch = $page.url.search;
    filterSearch = $page.url.searchParams.get('search') || '';
    filterType = $page.url.searchParams.get('type') || '';
    filterStartDate = $page.url.searchParams.get('startDate') || '';
    filterEndDate = $page.url.searchParams.get('endDate') || '';
    selectedCategoryIds = ($page.url.searchParams.get('categoryIds') || '').split(',').filter(Boolean);
    selectedSubcategoryIds = ($page.url.searchParams.get('subcategoryIds') || '').split(',').filter(Boolean);
    selectedPocketIds = ($page.url.searchParams.get('pocketIds') || '').split(',').filter(Boolean);
    selectedLabelIds = ($page.url.searchParams.get('labelIds') || '').split(',').filter(Boolean);
    selectedCurrencies = ($page.url.searchParams.get('currencies') || '').split(',').filter(Boolean);
    filterMinAmount = $page.url.searchParams.get('minAmount') || '';
    filterMaxAmount = $page.url.searchParams.get('maxAmount') || '';
  }

  let selectedDetailTx = null;
  let showDetailModal = false;

  // Filter categories by selected transaction type if a type is chosen
  $: filteredCategoryTree = (data?.categories || []).filter(c => (filterType ? c.type === filterType : true));

  // Prepare options for MultiSelectDropdowns
  $: pocketOptions = (data?.pockets || []).map(p => ({
    id: p._id,
    name: p.name,
    icon: p.icon || '💼'
  }));

  $: labelOptions = (data?.labels || []).map(l => ({
    id: l._id,
    name: l.name,
    color: l.color || '#10b981'
  }));

  const AVAILABLE_CURRENCIES = ['IDR', 'USD', 'SGD', 'EUR', 'MYR', 'JPY', 'AUD', 'GBP'];
  const currencyOptions = AVAILABLE_CURRENCIES.map(c => ({ id: c, name: c }));

  /**
   * Applies all active filters by navigating to updated query params on form submit.
   */
  async function applyFilter() {
    const params = new URLSearchParams();
    if (filterSearch) params.set('search', filterSearch.trim());
    if (filterType) params.set('type', filterType);
    if (filterStartDate) params.set('startDate', filterStartDate);
    if (filterEndDate) params.set('endDate', filterEndDate);
    if (!filterStartDate && !filterEndDate && ($page.url.searchParams.has('startDate') || $page.url.searchParams.get('timeframe') === 'all')) {
      params.set('timeframe', 'all');
    }

    if (selectedCategoryIds.length > 0) {
      params.set('categoryIds', selectedCategoryIds.join(','));
    }
    if (selectedSubcategoryIds.length > 0) {
      params.set('subcategoryIds', selectedSubcategoryIds.join(','));
    }
    if (selectedPocketIds.length > 0) {
      params.set('pocketIds', selectedPocketIds.join(','));
    }
    if (selectedLabelIds.length > 0) {
      params.set('labelIds', selectedLabelIds.join(','));
    }
    if (selectedCurrencies.length > 0) {
      params.set('currencies', selectedCurrencies.join(','));
    }
    if (filterMinAmount !== '') params.set('minAmount', filterMinAmount);
    if (filterMaxAmount !== '') params.set('maxAmount', filterMaxAmount);

    params.set('page', '1');
    params.set('limit', '15');

    const queryString = params.toString();
    lastSearch = queryString ? `?${queryString}` : '';
    await goto(queryString ? `/transactions?${queryString}` : '/transactions', {
      invalidateAll: true,
      keepFocus: true,
      noScroll: true
    });
  }

  /**
   * Handles timeframe date range changes from TimeframePicker component.
   * @param {CustomEvent<{ startDate: string|null, endDate: string|null }>} e
   */
  function handleTimeframeChange(e) {
    filterStartDate = e.detail.startDate || '';
    filterEndDate = e.detail.endDate || '';
    applyFilter();
  }

  /**
   * Resets all active filters to default state and clears URL params.
   */
  async function resetFilter() {
    filterSearch = '';
    filterType = '';
    selectedCategoryIds = [];
    selectedSubcategoryIds = [];
    selectedPocketIds = [];
    selectedLabelIds = [];
    selectedCurrencies = [];
    filterMinAmount = '';
    filterMaxAmount = '';
    lastSearch = '';
    await goto('/transactions', { invalidateAll: true, noScroll: true });
  }

  /**
   * Calculates total active filter count (excluding timeframe).
   */
  $: activeFilterCount = [
    Boolean(filterSearch),
    Boolean(filterType),
    selectedCategoryIds.length > 0 || selectedSubcategoryIds.length > 0,
    selectedPocketIds.length > 0,
    selectedLabelIds.length > 0,
    selectedCurrencies.length > 0,
    Boolean(filterMinAmount !== '' || filterMaxAmount !== '')
  ].filter(Boolean).length;

  /**
   * Loads the next batch of 15 transactions asynchronously (infinite scroll).
   */
  async function loadMore() {
    if (isLoadingMore || !hasMore) return;

    isLoadingMore = true;
    try {
      const nextPage = currentPage + 1;
      const params = new URLSearchParams();
      params.set('page', String(nextPage));
      params.set('limit', '15');
      if (filterSearch) params.set('search', filterSearch.trim());
      if (filterType) params.set('type', filterType);
      if (filterStartDate) params.set('startDate', filterStartDate);
      if (filterEndDate) params.set('endDate', filterEndDate);
      if (selectedCategoryIds.length > 0) params.set('categoryIds', selectedCategoryIds.join(','));
      if (selectedSubcategoryIds.length > 0) params.set('subcategoryIds', selectedSubcategoryIds.join(','));
      if (selectedPocketIds.length > 0) params.set('pocketIds', selectedPocketIds.join(','));
      if (selectedLabelIds.length > 0) params.set('labelIds', selectedLabelIds.join(','));
      if (selectedCurrencies.length > 0) params.set('currencies', selectedCurrencies.join(','));
      if (filterMinAmount !== '') params.set('minAmount', filterMinAmount);
      if (filterMaxAmount !== '') params.set('maxAmount', filterMaxAmount);

      const res = await apiFetch(`/api/transactions?${params.toString()}`);
      if (res?.data && res.data.length > 0) {
        const existingIds = new Set(items.map(t => t._id));
        const newItems = res.data.filter(t => !existingIds.has(t._id));
        items = [...items, ...newItems];
        currentPage = nextPage;
        totalCount = res.total ?? totalCount;
        hasMore = items.length < totalCount;
      } else {
        hasMore = false;
      }
    } catch (err) {
      console.error('Failed to load more transactions:', err);
    } finally {
      isLoadingMore = false;
    }
  }

  /**
   * Sets up IntersectionObserver on the sentinel element.
   */
  function setupIntersectionObserver() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }

    if (typeof IntersectionObserver === 'undefined') return;

    observer = new IntersectionObserver((entries) => {
      const entry = entries[0];
      if (entry && entry.isIntersecting && hasMore && !isLoadingMore) {
        loadMore();
      }
    }, {
      rootMargin: '250px'
    });

    if (sentinelElement) {
      observer.observe(sentinelElement);
    }
  }

  $: if (sentinelElement) {
    setupIntersectionObserver();
  }

  onMount(() => {
    setupIntersectionObserver();
  });

  onDestroy(() => {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
  });

  /**
   * Deletes a transaction by ID after user confirmation, then invalidates data.
   * @param {string} id - Transaction unique identifier.
   */
  async function handleDelete(id) {
    if (!confirm('Apakah anda yakin ingin menghapus transaksi ini?')) return;
    try {
      await apiFetch(`/api/transactions/${id}`, { method: 'DELETE' });
      await invalidateAll();
    } catch (e) {
      alert(e.message);
    }
  }
</script>

<div class="space-y-6">
  <!-- Header with Title & Timeframe Navigation -->
  <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
    <div>
      <h1 class="text-3xl font-bold font-heading mb-1 text-zinc-100">Riwayat Transaksi</h1>
      <p class="text-zinc-400 text-sm">
        Ditemukan <span class="text-emerald-400 font-semibold">{totalCount}</span> catatan transaksi
        {#if items.length < totalCount}
          <span class="text-zinc-500 font-normal">(menampilkan {items.length})</span>
        {/if}
      </p>
    </div>

    <!-- Timeframe Picker Controller -->
    <div class="self-start sm:self-auto">
      <TimeframePicker
        startDate={filterStartDate}
        endDate={filterEndDate}
        on:change={handleTimeframeChange}
      />
    </div>
  </div>

  <!-- Primary Filter Bar Form (Requires Submit) -->
  <form on:submit|preventDefault={applyFilter} class="card-premium p-4 sm:p-5 space-y-4">
    <!-- Top Search and Action Row -->
    <div class="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
      <!-- Search Input -->
      <div class="relative flex-1">
        <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500 text-sm pointer-events-none select-none">🔍</span>
        <input
          type="text"
          bind:value={filterSearch}
          placeholder="Cari catatan, counterparty (toko/pemberi), lokasi..."
          class="input-fintech w-full !pl-11 pr-4"
        />
      </div>

      <div class="flex items-center gap-2">
        <button
          type="button"
          on:click={() => (showAdvancedFilters = !showAdvancedFilters)}
          class="btn-secondary px-3.5 py-2.5 flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap {showAdvancedFilters || activeFilterCount > 0 ? 'border-emerald-500/40 text-emerald-400' : ''}"
        >
          <span>⚙️ Filter Lanjutan</span>
          {#if activeFilterCount > 0}
            <span class="px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-400 text-[10px] font-bold">
              {activeFilterCount}
            </span>
          {/if}
        </button>

        <button type="submit" class="btn-premium px-6 py-2.5 text-xs font-semibold whitespace-nowrap">
          Terapkan Filter
        </button>

        {#if activeFilterCount > 0 || filterStartDate || filterEndDate}
          <button type="button" on:click={resetFilter} class="btn-secondary px-3.5 py-2.5 text-xs font-semibold text-zinc-400 hover:text-rose-400">
            Reset
          </button>
        {/if}
      </div>
    </div>

    <!-- Collapsible Advanced Filter Section -->
    {#if showAdvancedFilters}
      <div class="pt-4 border-t border-zinc-800/80 space-y-5 animate-scale-in">
        <!-- 1. Type and Hierarchical Category Row -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label class="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1.5" for="adv-type">Tipe Transaksi</label>
            <select id="adv-type" bind:value={filterType} class="input-fintech w-full text-xs">
              <option value="">Semua Tipe</option>
              <option value="income">Pemasukan (Income)</option>
              <option value="expense">Pengeluaran (Expense)</option>
              <option value="saving">Tabungan (Saving)</option>
            </select>
          </div>

          <div>
            <CategoryMultiSelectDropdown
              label="Kategori & Subkategori"
              placeholder="Semua Kategori"
              categories={filteredCategoryTree}
              bind:selectedCategoryIds
              bind:selectedSubcategoryIds
            />
          </div>
        </div>

        <!-- 2. Multi-Select Dropdowns Row (Pockets, Labels, Currencies) -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <MultiSelectDropdown
              label="Wadah Uang (Pocket)"
              placeholder="Semua Pocket"
              options={pocketOptions}
              bind:selected={selectedPocketIds}
            />
          </div>

          <div>
            <MultiSelectDropdown
              label="Label & Tag"
              placeholder="Semua Label"
              options={labelOptions}
              bind:selected={selectedLabelIds}
            />
          </div>

          <div>
            <MultiSelectDropdown
              label="Mata Uang"
              placeholder="Semua Mata Uang"
              options={currencyOptions}
              bind:selected={selectedCurrencies}
            />
          </div>
        </div>

        <!-- 3. Rentang Jumlah Transaksi (Dual Slider & Inputs) -->
        <div class="pt-2">
          <AmountRangeSlider
            bind:minAmount={filterMinAmount}
            bind:maxAmount={filterMaxAmount}
            currency={data?.user?.defaultCurrency || 'IDR'}
          />
        </div>

        <!-- Apply Button Inside Drawer -->
        <div class="pt-2 flex justify-end gap-2 border-t border-zinc-800/60">
          <button type="button" on:click={() => (showAdvancedFilters = false)} class="btn-secondary px-4 py-2 text-xs">
            Tutup Panel
          </button>
          <button type="submit" class="btn-premium px-6 py-2 text-xs font-semibold">
            Terapkan Semua Filter
          </button>
        </div>
      </div>
    {/if}

    <!-- Active Filter Chips Summary -->
    {#if activeFilterCount > 0}
      <div class="pt-3 border-t border-zinc-800/60 flex flex-wrap items-center gap-1.5 text-xs">
        <span class="text-[10px] font-bold uppercase tracking-wider text-zinc-500 mr-1">Filter Aktif:</span>

        {#if filterSearch}
          <span class="px-2 py-0.5 rounded-lg bg-zinc-800 text-zinc-300 border border-zinc-700 flex items-center gap-1">
            🔍 "{filterSearch}"
            <button type="button" on:click={() => { filterSearch = ''; applyFilter(); }} class="text-zinc-400 hover:text-rose-400 text-xs">✕</button>
          </span>
        {/if}

        {#if filterType}
          <span class="px-2 py-0.5 rounded-lg bg-zinc-800 text-zinc-300 border border-zinc-700 flex items-center gap-1">
            Tipe: {filterType === 'income' ? 'Pemasukan' : filterType === 'expense' ? 'Pengeluaran' : 'Tabungan'}
            <button type="button" on:click={() => { filterType = ''; applyFilter(); }} class="text-zinc-400 hover:text-rose-400 text-xs">✕</button>
          </span>
        {/if}

        {#if selectedCategoryIds.length > 0}
          {#each selectedCategoryIds as catId}
            {@const cat = (data?.categories || []).find(c => c._id === catId)}
            {#if cat}
              <span class="px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                {cat.icon || '🏷️'} {cat.name}
                <button type="button" on:click={() => { selectedCategoryIds = selectedCategoryIds.filter(id => id !== catId); applyFilter(); }} class="text-emerald-400 hover:text-rose-400 text-xs">✕</button>
              </span>
            {/if}
          {/each}
        {/if}

        {#if selectedSubcategoryIds.length > 0}
          {#each selectedSubcategoryIds as subId}
            {@const matchedSub = (data?.categories || []).flatMap(c => c.subcategories || []).find(s => s._id === subId)}
            {#if matchedSub}
              <span class="px-2 py-0.5 rounded-lg bg-teal-500/15 text-teal-300 border border-teal-500/30 flex items-center gap-1">
                ↳ {matchedSub.name}
                <button type="button" on:click={() => { selectedSubcategoryIds = selectedSubcategoryIds.filter(id => id !== subId); applyFilter(); }} class="text-teal-400 hover:text-rose-400 text-xs">✕</button>
              </span>
            {/if}
          {/each}
        {/if}

        {#if filterMinAmount !== '' || filterMaxAmount !== ''}
          <span class="px-2 py-0.5 rounded-lg bg-zinc-800 text-zinc-300 border border-zinc-700 flex items-center gap-1">
            Jumlah: {filterMinAmount || '0'} – {filterMaxAmount || '∞'}
            <button type="button" on:click={() => { filterMinAmount = ''; filterMaxAmount = ''; applyFilter(); }} class="text-zinc-400 hover:text-rose-400 text-xs">✕</button>
          </span>
        {/if}

        {#if selectedPocketIds.length > 0}
          <span class="px-2 py-0.5 rounded-lg bg-teal-500/15 text-teal-300 border border-teal-500/30 flex items-center gap-1">
            👛 {selectedPocketIds.length} Pocket
            <button type="button" on:click={() => { selectedPocketIds = []; applyFilter(); }} class="text-teal-400 hover:text-rose-400 text-xs">✕</button>
          </span>
        {/if}

        {#if selectedLabelIds.length > 0}
          <span class="px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
            🏷️ {selectedLabelIds.length} Label
            <button type="button" on:click={() => { selectedLabelIds = []; applyFilter(); }} class="text-emerald-400 hover:text-rose-400 text-xs">✕</button>
          </span>
        {/if}

        {#if selectedCurrencies.length > 0}
          <span class="px-2 py-0.5 rounded-lg bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 flex items-center gap-1">
            💱 {selectedCurrencies.join(', ')}
            <button type="button" on:click={() => { selectedCurrencies = []; applyFilter(); }} class="text-cyan-400 hover:text-rose-400 text-xs">✕</button>
          </span>
        {/if}

        <button type="button" on:click={resetFilter} class="text-[10px] text-rose-400 hover:underline ml-1">
          Hapus Semua
        </button>
      </div>
    {/if}
  </form>

  <!-- Transactions List (Infinite Scroll & Lazy Loading) -->
  <div class="bg-[#12161f]/80 border border-zinc-800/80 rounded-2xl overflow-hidden divide-y divide-zinc-800/70 shadow-sm">
    {#each items as tx (tx._id)}
      {@const attachmentList = (tx.attachments && tx.attachments.length > 0) ? tx.attachments : (tx.receiptImageUrl ? [tx.receiptImageUrl] : [])}
      <div 
        class="p-5 flex items-center justify-between hover:bg-zinc-800/40 cursor-pointer transition-all duration-200"
        on:click={() => { selectedDetailTx = tx; showDetailModal = true; }}
        role="button"
        tabindex="0"
        on:keydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { selectedDetailTx = tx; showDetailModal = true; } }}
      >
        <div class="flex items-start gap-4">
          <!-- Category Icon -->
          <div class="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-xl flex-shrink-0">
            {tx.categoryId?.icon || (tx.type === 'income' ? '💰' : tx.type === 'saving' ? '👛' : '🍔')}
          </div>

          <div class="space-y-1.5">
            <div class="flex items-center gap-2">
              <h4 class="font-semibold text-zinc-200">
                {tx.categoryId?.name || tx.category}{#if tx.subcategoryId?.name} <span class="text-zinc-400 font-normal text-xs">• {tx.subcategoryId.name}</span>{/if}
              </h4>
              {#if tx.location}
                <span class="text-[10px] bg-zinc-800 text-zinc-400 px-1.5 py-0.5 rounded flex items-center gap-1">📍 {tx.location}</span>
              {/if}
            </div>
            
            <p class="text-xs text-zinc-500 whitespace-pre-line">
              {tx.note || 'Tanpa catatan'}
              {#if tx.counterparty}
                • <span class="text-zinc-400 font-medium">{tx.type === 'income' ? 'Dari: ' : 'Kepada: '}{tx.counterparty}</span>
              {/if}
              {#if tx.pocketId}
                • <span class="text-teal-400">Pocket: {tx.pocketId.name || 'Default'}</span>
              {/if}
              • {new Date(tx.date).toLocaleDateString('id-ID')}
            </p>

            <div class="flex flex-wrap items-center gap-2 pt-1">
              {#if attachmentList.length > 0}
                <span class="text-[10px] font-medium text-teal-400 bg-teal-500/10 px-2 py-0.5 rounded-md border border-teal-500/20 flex items-center gap-1">
                  📎 {attachmentList.length} Foto/Struk
                </span>
              {/if}

              {#if tx.labels && tx.labels.length > 0}
                {#each tx.labels as label}
                  <span class="text-[9px] font-semibold px-2 py-0.5 rounded-full border border-zinc-950 text-zinc-200" style="background-color: {label.color || '#10b981'}">
                    {label.name}
                  </span>
                {/each}
              {/if}
            </div>
          </div>
        </div>

        <div class="flex items-center gap-4">
          <span class="font-bold text-base {tx.type === 'income' ? 'text-emerald-400' : tx.type === 'expense' ? 'text-rose-400' : 'text-teal-400'}">
            {tx.type === 'income' || tx.type === 'saving' ? '+' : '-'}{formatCurrency(tx.amount, data?.user?.defaultCurrency)}
          </span>
          <span class="text-zinc-600 text-xs font-semibold">➔</span>
        </div>
      </div>
    {/each}

    {#if items.length === 0 && !isLoadingMore}
      <div class="p-12 text-center text-zinc-500 text-sm">
        Belum ada catatan transaksi pada rentang waktu atau filter ini.
      </div>
    {/if}

    <!-- Lazy Loading Skeletons & Sentinel Indicator -->
    {#if isLoadingMore}
      <div class="p-5 space-y-3 animate-pulse bg-zinc-900/20">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-zinc-800"></div>
            <div class="space-y-1.5">
              <div class="w-32 h-3.5 bg-zinc-800 rounded"></div>
              <div class="w-48 h-2.5 bg-zinc-850 rounded"></div>
            </div>
          </div>
          <div class="w-24 h-4 bg-zinc-800 rounded"></div>
        </div>
      </div>
    {/if}
  </div>

  <!-- Intersection Sentinel Element -->
  {#if hasMore}
    <div bind:this={sentinelElement} class="w-full h-8 flex items-center justify-center text-xs text-zinc-500">
      {#if isLoadingMore}
        <span class="inline-flex items-center gap-2">
          <span class="animate-spin text-sm">⏳</span> Memuat transaksi selanjutnya...
        </span>
      {/if}
    </div>
  {:else if items.length > 0}
    <p class="text-center text-xs text-zinc-600 py-2">
      ✓ Seluruh {totalCount} transaksi telah ditampilkan.
    </p>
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
    on:delete={(e) => { handleDelete(e.detail.id); showDetailModal = false; selectedDetailTx = null; }}
  />
</div>
