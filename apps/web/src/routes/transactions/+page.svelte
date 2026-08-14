<script>
  import { goto } from '$app/navigation';
  import { apiFetch } from '$lib/api.js';
  import { invalidateAll } from '$app/navigation';
  export let data;

  let filterType = '';
  let filterCategory = '';

  let activeGallery = null;

  /**
   * Formats raw attachment item or string into structured view/download URL object.
   * @param {Object|string|null} att - Raw attachment string or object.
   * @returns {Object|null} Formatted attachment object with viewUrl, downloadUrl, and filename.
   */
  function formatAttachment(att) {
    if (!att) return null;
    if (typeof att === 'object' && att._id) {
      return {
        viewUrl: `/api/attachments/${att._id}/view`,
        downloadUrl: `/api/attachments/${att._id}/download`,
        filename: att.filename || ''
      };
    }
    if (typeof att === 'string') {
      if (att.startsWith('/') || att.startsWith('http')) {
        return {
          viewUrl: att,
          downloadUrl: att,
          filename: ''
        };
      }
      return {
        viewUrl: `/api/attachments/${att}/view`,
        downloadUrl: `/api/attachments/${att}/download`,
        filename: ''
      };
    }
    return null;
  }

  /**
   * Opens the image gallery modal for a specific transaction and its attachments.
   * @param {Object} tx - Transaction object.
   * @param {Array<Object|string>} attachmentList - List of raw attachments.
   */
  function openGallery(tx, attachmentList) {
    if (!attachmentList || attachmentList.length === 0) return;
    const formatted = attachmentList.map(formatAttachment).filter(Boolean);
    if (formatted.length === 0) return;
    activeGallery = {
      title: tx.category,
      date: new Date(tx.date).toLocaleDateString('id-ID'),
      items: formatted,
      activeIndex: 0,
      get activeItem() {
        return this.items[this.activeIndex];
      }
    };
  }

  /**
   * Closes the active gallery popup modal.
   */
  function closeGallery() {
    activeGallery = null;
  }

  /**
   * Navigates to the next image in the active gallery modal.
   */
  function nextImage() {
    if (!activeGallery) return;
    activeGallery.activeIndex = (activeGallery.activeIndex + 1) % activeGallery.items.length;
    activeGallery = activeGallery;
  }

  /**
   * Navigates to the previous image in the active gallery modal.
   */
  function prevImage() {
    if (!activeGallery) return;
    activeGallery.activeIndex = (activeGallery.activeIndex - 1 + activeGallery.items.length) % activeGallery.items.length;
    activeGallery = activeGallery;
  }

  /**
   * Selects a specific image index in the gallery.
   * @param {number} idx - Index of target image.
   */
  function selectImage(idx) {
    if (!activeGallery) return;
    activeGallery.activeIndex = idx;
    activeGallery = activeGallery;
  }

  /**
   * Handles keyboard shortcuts (Escape, ArrowLeft, ArrowRight) when gallery modal is open.
   * @param {KeyboardEvent} event - Keyboard event object.
   */
  function handleKeydown(event) {
    if (!activeGallery) return;
    if (event.key === 'Escape') {
      closeGallery();
    } else if (event.key === 'ArrowRight') {
      nextImage();
    } else if (event.key === 'ArrowLeft') {
      prevImage();
    }
  }

  /**
   * Filters transactions list by type and category via URL search params navigation.
   */
  function handleFilter() {
    const params = new URLSearchParams();
    if (filterType) params.set('type', filterType);
    if (filterCategory) params.set('category', filterCategory);
    goto(`/transactions?${params.toString()}`);
  }

  /**
   * Deletes a transaction by ID after user confirmation, then invalidates data.
   * @param {string} id - Transaction unique identifier.
   * @returns {Promise<void>}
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

  /**
   * Formats a numeric value into Indonesian Rupiah currency format.
   * @param {number} amount - Numeric amount to format.
   * @returns {string} Formatted IDR currency string.
   */
  function formatIdr(amount) {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(amount);
  }
</script>

<svelte:window on:keydown={handleKeydown} />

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

    <button type="button" on:click={handleFilter} class="btn-premium w-full md:w-auto">Filter</button>
  </div>

  <!-- Transactions List -->
  <div class="bg-slate-900/40 border border-slate-800/80 rounded-2xl overflow-hidden divide-y divide-slate-800/80">
    {#each data.transactions as tx}
      {@const attachmentList = (tx.attachments && tx.attachments.length > 0) ? tx.attachments : (tx.receiptImageUrl ? [tx.receiptImageUrl] : [])}
      <div class="p-5 flex items-center justify-between hover:bg-slate-900/20 transition-all duration-200">
        <div class="flex items-start gap-4">
          <!-- Document Icon or View Attachment Button -->
          <div class="w-12 h-12 rounded-xl bg-slate-800/50 border border-slate-800 flex items-center justify-center text-slate-500 text-lg flex-shrink-0">
            📄
          </div>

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

            <div class="flex flex-wrap items-center gap-2 pt-1">
              {#if attachmentList.length > 0}
                <button 
                  type="button" 
                  on:click={() => openGallery(tx, attachmentList)}
                  class="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/20 text-indigo-400 text-xs font-medium transition-colors"
                >
                  📎 View Attachment ({attachmentList.length})
                </button>
              {/if}

              {#if tx.labels && tx.labels.length > 0}
                {#each tx.labels as label}
                  <span class="text-[9px] font-semibold px-2 py-0.5 rounded-full border border-slate-950 text-slate-200" style="background-color: {label.color || '#6366f1'}">
                    {label.name}
                  </span>
                {/each}
              {/if}
            </div>
          </div>
        </div>

        <div class="flex items-center gap-6">
          <span class="font-bold {tx.type === 'income' ? 'text-emerald-400' : tx.type === 'expense' ? 'text-rose-400' : 'text-violet-400'}">
            {tx.type === 'income' ? '+' : '-'}{formatIdr(tx.amount)}
          </span>
          <button type="button" on:click={() => handleDelete(tx._id)} aria-label="Hapus transaksi" class="text-rose-500/80 hover:text-rose-400 text-xs font-semibold px-3 py-1.5 rounded-lg hover:bg-rose-500/10 transition-colors">Hapus</button>
        </div>
      </div>
    {/each}
    {#if data.transactions.length === 0}
      <div class="p-12 text-center text-slate-500">Belum ada transaksi yang sesuai filter.</div>
    {/if}
  </div>

  <!-- Popup Gallery Modal -->
  {#if activeGallery}
    <!-- svelte-ignore a11y-click-events-have-key-events -->
    <!-- svelte-ignore a11y-no-static-element-interactions -->
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4" on:click|self={closeGallery}>
      <div class="bg-slate-900 border border-slate-800 w-full max-w-2xl rounded-3xl p-6 shadow-2xl space-y-4 relative flex flex-col max-h-[90vh]">
        <!-- Header -->
        <div class="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h3 class="text-lg font-bold text-slate-100">{activeGallery.title}</h3>
            <p class="text-xs text-slate-400">Lampiran Transaksi • {activeGallery.date}</p>
          </div>
          <button type="button" on:click={closeGallery} aria-label="Tutup galeri" class="text-slate-400 hover:text-slate-200 p-1.5 rounded-xl hover:bg-slate-800 transition-colors">
            ✕
          </button>
        </div>

        <!-- Main Display -->
        <div class="relative flex-1 flex items-center justify-center bg-slate-950 rounded-2xl overflow-hidden min-h-[300px] border border-slate-800/80 p-2">
          <img 
            src={activeGallery.activeItem?.viewUrl} 
            alt="Attachment preview" 
            class="max-h-[55vh] max-w-full object-contain rounded-lg shadow-md"
          />

          {#if activeGallery.items.length > 1}
            <button type="button" on:click={prevImage} aria-label="Foto sebelumnya" class="absolute left-3 p-2.5 rounded-full bg-slate-900/80 text-slate-200 hover:bg-indigo-600 transition-colors border border-slate-700 shadow">
              ❮
            </button>
            <button type="button" on:click={nextImage} aria-label="Foto selanjutnya" class="absolute right-3 p-2.5 rounded-full bg-slate-900/80 text-slate-200 hover:bg-indigo-600 transition-colors border border-slate-700 shadow">
              ❯
            </button>
          {/if}
        </div>

        <!-- Thumbnail Navigation Bar -->
        {#if activeGallery.items.length > 1}
          <div class="flex items-center justify-center gap-2 pt-1 overflow-x-auto">
            {#each activeGallery.items as item, idx}
              <button 
                type="button" 
                on:click={() => selectImage(idx)}
                class="w-12 h-12 rounded-xl overflow-hidden border-2 transition-all flex-shrink-0 {activeGallery.activeIndex === idx ? 'border-indigo-500 scale-105' : 'border-slate-800 opacity-60 hover:opacity-100'}"
              >
                <img src={item.viewUrl} alt="Thumbnail" class="w-full h-full object-cover" />
              </button>
            {/each}
          </div>
        {/if}

        <!-- Footer -->
        <div class="flex items-center justify-between text-xs text-slate-400 pt-2 border-t border-slate-800/80">
          <span>{activeGallery.activeIndex + 1} dari {activeGallery.items.length} foto</span>
          <div class="flex items-center gap-3">
            {#if activeGallery.activeItem?.downloadUrl}
              <a 
                href={activeGallery.activeItem.downloadUrl} 
                download={activeGallery.activeItem.filename || 'attachment'} 
                class="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors"
              >
                ⬇️ Download ({activeGallery.activeItem.filename || 'Struk'})
              </a>
            {/if}
            <a href={activeGallery.activeItem?.viewUrl} target="_blank" rel="noopener noreferrer" class="text-indigo-400 hover:text-indigo-300 font-medium">
              Buka Resolusi Penuh ↗
            </a>
          </div>
        </div>
      </div>
    </div>
  {/if}
</div>
