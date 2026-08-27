<script>
  import { createEventDispatcher } from 'svelte';
  import { formatCurrency } from '$lib/format.js';
  import { apiFetch } from '$lib/api.js';
  import { invalidateAll } from '$app/navigation';

  /** @type {Object|null} */
  export let tx = null;
  /** @type {string} */
  export let currency = 'IDR';
  /** @type {boolean} */
  export let isOpen = false;
  /** @type {Array<any>} */
  export let categories = [];
  /** @type {Array<any>} */
  export let pockets = [];
  /** @type {Array<any>} */
  export let labels = [];
  /** @type {Array<any>} */
  export let paymentMethods = [];

  const dispatch = createEventDispatcher();

  let isEditMode = false;
  let isSaving = false;
  let isUploading = false;
  let selectedFile = null;

  let editType = 'expense';
  let editAmount = 0;
  let editDate = '';
  let editPocketId = '';
  let editCompositeKey = '';
  let editCounterparty = '';
  let editPaymentMethodId = '';
  let editLocation = '';
  let editLabels = [];
  let editNote = '';

  /**
   * Initializes edit form state when switching into edit mode.
   */
  function startEditMode() {
    if (!tx) return;
    const catId = tx.categoryId?._id || tx.categoryId || '';
    const subId = tx.subcategoryId?._id || tx.subcategoryId || '';
    
    let dateStr = '';
    if (tx.date) {
      const d = new Date(tx.date);
      if (!isNaN(d.getTime())) {
        dateStr = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().split('T')[0];
      }
    }

    editType = tx.type || 'expense';
    editAmount = tx.amount || 0;
    editDate = dateStr;
    editPocketId = (typeof tx.pocketId === 'object' ? tx.pocketId?._id : tx.pocketId) || (pockets.find(p => p.isDefault)?._id || pockets[0]?._id || '');
    editCompositeKey = `${catId}:${subId}`;
    editCounterparty = tx.counterparty || '';
    editPaymentMethodId = (typeof tx.paymentMethodId === 'object' ? tx.paymentMethodId?._id : tx.paymentMethodId) || (paymentMethods[0]?._id || '');
    editLocation = tx.location || '';
    editLabels = (tx.labels || []).map(l => (typeof l === 'object' ? l._id : l));
    editNote = tx.note || '';

    selectedFile = null;
    isEditMode = true;
  }

  /**
   * Cancels edit mode and reverts back to viewing mode.
   */
  function cancelEditMode() {
    isEditMode = false;
    selectedFile = null;
  }

  /**
   * Filtered categories reactive computation based on editType.
   */
  $: filteredCategories = (categories || []).filter(c => (editType === 'saving' ? true : c.type === editType));

  $: if (isEditMode && filteredCategories.length > 0) {
    const [currentCatId] = (editCompositeKey || '').split(':');
    if (!filteredCategories.some(c => c._id === currentCatId)) {
      editCompositeKey = `${filteredCategories[0]._id}:`;
    }
  }

  /**
   * Closes the transaction detail modal and resets edit mode.
   */
  function handleClose() {
    isEditMode = false;
    selectedFile = null;
    dispatch('close');
  }

  /**
   * Dispatches delete event with transaction ID.
   */
  function handleDelete() {
    if (tx && tx._id) {
      dispatch('delete', { id: tx._id });
    }
  }

  /**
   * Saves updated transaction data via PUT /api/transactions/:id.
   */
  async function handleSaveEdit() {
    if (!tx || !tx._id) return;
    if (editAmount === undefined || editAmount === null || editAmount < 0) {
      alert('Mohon masukkan nominal transaksi yang valid.');
      return;
    }

    const [catId, subId] = (editCompositeKey || '').split(':');
    const matchedCategory = (categories || []).find(c => c._id === catId);
    if (!catId || !matchedCategory) {
      alert('Mohon pilih kategori transaksi.');
      return;
    }

    try {
      isSaving = true;

      let newAttachmentId = null;
      if (selectedFile) {
        isUploading = true;
        const formData = new FormData();
        formData.append('file', selectedFile);
        const uploadRes = await apiFetch('/api/upload', {
          method: 'POST',
          body: formData
        });
        if (uploadRes?.attachment?._id) {
          newAttachmentId = uploadRes.attachment._id;
        }
        isUploading = false;
      }

      const existingAttachmentIds = (tx.attachments || []).map(a => (typeof a === 'object' ? a._id : a));
      const finalAttachments = newAttachmentId
        ? [...existingAttachmentIds, newAttachmentId]
        : existingAttachmentIds;

      const payload = {
        type: editType,
        amount: Number(editAmount),
        date: editDate ? new Date(editDate) : new Date(),
        pocketId: editPocketId || null,
        categoryId: catId,
        subcategoryId: subId || null,
        category: matchedCategory.name,
        counterparty: editCounterparty || '',
        paymentMethodId: editPaymentMethodId || null,
        location: editLocation || null,
        labels: editLabels || [],
        note: editNote || '',
        attachments: finalAttachments
      };

      const result = await apiFetch(`/api/transactions/${tx._id}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });

      if (result?.transaction) {
        tx = result.transaction;
      }

      await invalidateAll();
      isEditMode = false;
      dispatch('updated', { transaction: tx });
    } catch (err) {
      alert(err.message || 'Gagal menyimpan perubahan transaksi');
    } finally {
      isSaving = false;
      isUploading = false;
    }
  }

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
        filename: att.filename || 'Struk'
      };
    }
    if (typeof att === 'string') {
      if (att.startsWith('/') || att.startsWith('http')) {
        return {
          viewUrl: att,
          downloadUrl: att,
          filename: 'Struk'
        };
      }
      return {
        viewUrl: `/api/attachments/${att}/view`,
        downloadUrl: `/api/attachments/${att}/download`,
        filename: 'Struk'
      };
    }
    return null;
  }

  /**
   * Formats date string into Indonesian readable format with full day and time.
   * @param {string|Date} dateStr - Date string or instance.
   * @returns {string} Formatted localized date and time string.
   */
  function formatDateTime(dateStr) {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '-';
    return d.toLocaleDateString('id-ID', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  /**
   * Handles keyboard escape key to close modal.
   * @param {KeyboardEvent} event - Keyboard event.
   */
  function handleKeydown(event) {
    if (isOpen && event.key === 'Escape') {
      if (isEditMode) {
        cancelEditMode();
      } else {
        handleClose();
      }
    }
  }

  $: currentPocket = (() => {
    if (tx?.pocketId && typeof tx.pocketId === 'object' && tx.pocketId.name) {
      return tx.pocketId;
    }
    const pId = typeof tx?.pocketId === 'object' ? tx?.pocketId?._id : tx?.pocketId;
    if (pId) {
      return (pockets || []).find(p => p._id === pId) || null;
    }
    return null;
  })();

  $: attachmentList = tx
    ? (tx.attachments && tx.attachments.length > 0 ? tx.attachments : (tx.receiptImageUrl ? [tx.receiptImageUrl] : []))
    : [];

  $: formattedAttachments = attachmentList.map(formatAttachment).filter(Boolean);
</script>

<svelte:window on:keydown={handleKeydown} />

{#if isOpen && tx}
  <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/85 backdrop-blur-md animate-fade-in" role="dialog" aria-modal="true" aria-labelledby="tx-detail-title">
    <div class="bg-[#12161f] border border-zinc-800 w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden rounded-3xl shadow-2xl animate-scale-in">
      
      <!-- Modal Header -->
      <div class="flex items-center justify-between p-5 border-b border-zinc-800/80 bg-zinc-900/40">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-xl flex-shrink-0">
            {tx.categoryId?.icon || '🏷️'}
          </div>
          <div>
            <h3 id="tx-detail-title" class="text-base font-bold text-zinc-100 font-heading">
              {isEditMode ? 'Edit Transaksi' : (tx.categoryId?.name || tx.category)}
            </h3>
            {#if !isEditMode && tx.subcategoryId?.name}
              <p class="text-xs text-zinc-400 flex items-center gap-1">
                Subkategori: <span class="text-teal-400 font-medium">{tx.subcategoryId.name}</span>
              </p>
            {:else if isEditMode}
              <p class="text-xs text-zinc-400">Ubah rincian transaksi</p>
            {/if}
          </div>
        </div>

        <button 
          type="button" 
          on:click={handleClose} 
          aria-label="Tutup modal" 
          class="w-8 h-8 rounded-lg bg-zinc-800/80 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 flex items-center justify-center transition-colors text-sm"
        >
          ✕
        </button>
      </div>

      <!-- Modal Body (Scrollable) -->
      <div class="p-6 overflow-y-auto space-y-6 text-sm">
        
        {#if isEditMode}
          <!-- EDIT FORM -->
          <form on:submit|preventDefault={handleSaveEdit} class="space-y-4">
            
            <!-- Type Selector -->
            <div>
              <span class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">Tipe Transaksi</span>
              <div class="grid grid-cols-3 gap-2 bg-zinc-950 p-1.5 rounded-xl border border-zinc-800">
                <button type="button" class="py-2 text-xs font-semibold rounded-lg transition-all {editType === 'expense' ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30' : 'text-zinc-400 hover:text-zinc-200'}" on:click={() => { editType = 'expense'; }}>Pengeluaran</button>
                <button type="button" class="py-2 text-xs font-semibold rounded-lg transition-all {editType === 'income' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'text-zinc-400 hover:text-zinc-200'}" on:click={() => { editType = 'income'; }}>Pemasukan</button>
                <button type="button" class="py-2 text-xs font-semibold rounded-lg transition-all {editType === 'saving' ? 'bg-teal-500/20 text-teal-400 border border-teal-500/30' : 'text-zinc-400 hover:text-zinc-200'}" on:click={() => { editType = 'saving'; }}>Tabungan</button>
              </div>
            </div>

            <!-- Amount & Date -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="edit-amount">Jumlah ({currency}) *</label>
                <input id="edit-amount" type="number" required bind:value={editAmount} placeholder="50000" class="input-fintech w-full" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="edit-date">Tanggal</label>
                <input
                  id="edit-date"
                  type="date"
                  bind:value={editDate}
                  on:click={(e) => { const el = /** @type {HTMLInputElement} */ (e.currentTarget); if (el.showPicker) el.showPicker(); }}
                  class="input-fintech w-full text-xs cursor-pointer"
                />
              </div>
            </div>

            <!-- Pocket & Category -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="edit-pocket">Pocket (Wadah Uang) *</label>
                <select id="edit-pocket" required bind:value={editPocketId} class="input-fintech w-full">
                  {#each pockets as pocket}
                    <option value={pocket._id}>{pocket.name} ({pocket.kind}){pocket.isDefault ? ' - Default' : ''}</option>
                  {/each}
                </select>
              </div>

              <div>
                <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="edit-category">Kategori & Subkategori *</label>
                <select id="edit-category" required bind:value={editCompositeKey} class="input-fintech w-full">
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

            <!-- Counterparty & Payment Method -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="edit-counterparty">{editType === 'income' ? 'Payer (Sumber)' : 'Penerima (Payee)'}</label>
                <input id="edit-counterparty" type="text" bind:value={editCounterparty} placeholder={editType === 'income' ? 'Perusahaan' : 'Indomaret'} class="input-fintech w-full" />
              </div>

              <div>
                <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="edit-pm">Metode Pembayaran *</label>
                <select id="edit-pm" required bind:value={editPaymentMethodId} class="input-fintech w-full">
                  {#each paymentMethods as pm}
                    <option value={pm._id}>{pm.icon || '💳'} {pm.name}</option>
                  {/each}
                </select>
              </div>
            </div>

            <!-- Location -->
            <div>
              <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="edit-location">Lokasi</label>
              <input id="edit-location" type="text" bind:value={editLocation} placeholder="Jakarta Selatan" class="input-fintech w-full" />
            </div>

            <!-- Upload New Attachment -->
            <div>
              <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="edit-file">Tambah Lampiran (Upload File/Struk)</label>
              <input id="edit-file" type="file" accept="image/*,.pdf" on:change={(e) => selectedFile = e.target.files[0]} class="input-fintech w-full text-xs file:mr-3 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-emerald-500/10 file:text-emerald-400 hover:file:bg-emerald-500/20 cursor-pointer" />
            </div>

            <!-- Labels -->
            <div>
              <span class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">Labels</span>
              <div class="flex flex-wrap gap-2 max-h-24 overflow-y-auto bg-zinc-950 p-2.5 rounded-xl border border-zinc-800">
                {#each labels as label}
                  <label class="flex items-center gap-1.5 text-xs text-zinc-300 cursor-pointer bg-zinc-900 border border-zinc-800 px-2 py-1 rounded-lg">
                    <input type="checkbox" value={label._id} bind:group={editLabels} class="accent-emerald-500 cursor-pointer" />
                    <span class="w-2.5 h-2.5 rounded-full" style="background-color: {label.color}"></span>
                    {label.name}
                  </label>
                {/each}
                {#if labels.length === 0}
                  <span class="text-xs text-zinc-500">Belum ada label. Kelola di Settings.</span>
                {/if}
              </div>
            </div>

            <!-- Note -->
            <div>
              <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="edit-note">Catatan</label>
              <textarea id="edit-note" rows="3" bind:value={editNote} placeholder="Catatan transaksi..." class="input-fintech w-full font-mono"></textarea>
            </div>

          </form>
        {:else}
          <!-- VIEW DETAIL MODE -->
          
          <!-- Big Amount Card -->
          <div class="p-4 rounded-2xl bg-zinc-950/80 border border-zinc-800/80 flex items-center justify-between">
            <div>
              <span class="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider block mb-1">Nominal Transaksi</span>
              <div class="text-2xl font-extrabold font-heading {tx.type === 'income' ? 'text-emerald-400' : tx.type === 'expense' ? 'text-rose-400' : 'text-teal-400'}">
                {tx.type === 'income' || tx.type === 'saving' ? '+' : '-'}{formatCurrency(tx.amount, currency)}
              </div>
            </div>
            <span class="text-xs font-semibold px-3 py-1.5 rounded-xl uppercase tracking-wider {tx.type === 'income' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : tx.type === 'expense' ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' : 'bg-teal-500/10 text-teal-400 border border-teal-500/20'}">
              {tx.type === 'income' ? 'Pemasukan' : tx.type === 'expense' ? 'Pengeluaran' : 'Tabungan'}
            </span>
          </div>

          <!-- Detailed Metadata Grid -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-zinc-900/30 p-4 rounded-2xl border border-zinc-800/60">
            <div>
              <span class="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider block mb-0.5">📅 Tanggal & Jam</span>
              <p class="text-zinc-200 text-xs font-medium">{formatDateTime(tx.date)}</p>
            </div>

            <div>
              <span class="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider block mb-0.5">👛 Pocket (Wadah)</span>
              <p class="text-teal-400 text-xs font-medium">{currentPocket?.name || (pockets.find(p => p.isDefault)?.name || 'Pocket Default')} <span class="text-zinc-500 text-[10px]">({currentPocket?.kind || 'cash'})</span></p>
            </div>

            {#if tx.counterparty}
              <div>
                <span class="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider block mb-0.5">👤 {tx.type === 'income' ? 'Sumber / Payer' : 'Penerima / Payee'}</span>
                <p class="text-zinc-200 text-xs font-medium">{tx.counterparty}</p>
              </div>
            {/if}

            {#if tx.paymentMethodId}
              <div>
                <span class="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider block mb-0.5">💳 Metode Pembayaran</span>
                <p class="text-zinc-200 text-xs font-medium">{tx.paymentMethodId?.icon || '💳'} {tx.paymentMethodId?.name || '-'}</p>
              </div>
            {/if}

            {#if tx.location}
              <div>
                <span class="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider block mb-0.5">📍 Lokasi</span>
                <p class="text-zinc-200 text-xs font-medium">{tx.location}</p>
              </div>
            {/if}

            <div>
              <span class="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider block mb-0.5">🌐 Sumber Pencatatan</span>
              <p class="text-zinc-300 text-xs font-medium">
                {#if tx.source === 'whatsapp'}
                  <span class="inline-flex items-center gap-1 text-emerald-400">📱 WhatsApp Bot</span>
                {:else if tx.source === 'receipt'}
                  <span class="inline-flex items-center gap-1 text-amber-400">🧾 Scan Struk AI</span>
                {:else}
                  <span class="inline-flex items-center gap-1 text-teal-400">💻 Web Dashboard</span>
                {/if}
              </p>
            </div>
          </div>

          <!-- Labels / Tags -->
          {#if tx.labels && tx.labels.length > 0}
            <div>
              <span class="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider block mb-2">🏷️ Label & Tag</span>
              <div class="flex flex-wrap gap-1.5">
                {#each tx.labels as label}
                  <span class="text-xs font-medium px-2.5 py-0.5 rounded-lg border border-zinc-900 text-white" style="background-color: {label.color || '#10b981'}">
                    {label.name}
                  </span>
                {/each}
              </div>
            </div>
          {/if}

          <!-- Notes / Rincian -->
          <div>
            <span class="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider block mb-2">📝 Catatan / Rincian</span>
            <div class="p-3.5 rounded-xl bg-zinc-950/70 border border-zinc-800 text-zinc-300 text-xs whitespace-pre-line leading-relaxed font-mono">
              {tx.note || 'Tidak ada catatan untuk transaksi ini.'}
            </div>
          </div>

          <!-- Attachments Preview & Actions -->
          {#if formattedAttachments.length > 0}
            <div>
              <span class="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider block mb-2">📎 Bukti Struk / Lampiran ({formattedAttachments.length})</span>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {#each formattedAttachments as att, i}
                  <div class="p-3 rounded-xl bg-zinc-950/80 border border-zinc-800 flex items-center justify-between gap-3">
                    <div class="flex items-center gap-2.5 overflow-hidden">
                      <img src={att.viewUrl} alt="Struk {i + 1}" class="w-10 h-10 object-cover rounded-lg border border-zinc-800 bg-zinc-900 flex-shrink-0" />
                      <span class="text-xs text-zinc-300 font-medium truncate">{att.filename || `Lampiran ${i + 1}`}</span>
                    </div>
                    <div class="flex items-center gap-1.5 flex-shrink-0">
                      <a href={att.viewUrl} target="_blank" rel="noreferrer" class="px-2.5 py-1 rounded-md bg-zinc-800 hover:bg-zinc-750 text-zinc-300 text-[11px] font-medium transition-colors">
                        👁️ Lihat
                      </a>
                      <a href={att.downloadUrl} download={att.filename || 'struk'} class="px-2.5 py-1 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 hover:text-emerald-200 text-[11px] font-medium transition-colors">
                        ⬇️ Unduh
                      </a>
                    </div>
                  </div>
                {/each}
              </div>
            </div>
          {/if}
        {/if}

      </div>

      <!-- Modal Footer Actions -->
      <div class="p-4 border-t border-zinc-800 bg-zinc-900/60 flex items-center justify-between">
        {#if isEditMode}
          <button 
            type="button" 
            on:click={cancelEditMode} 
            disabled={isSaving || isUploading}
            class="btn-secondary px-4 py-2"
          >
            Batal
          </button>

          <button 
            type="button" 
            on:click={handleSaveEdit} 
            disabled={isSaving || isUploading}
            class="btn-premium px-5 py-2 uppercase flex items-center gap-1.5"
          >
            {isUploading ? 'Uploading File...' : isSaving ? 'Menyimpan...' : '💾 Simpan Perubahan'}
          </button>
        {:else}
          <div class="flex items-center gap-2">
            <button 
              type="button" 
              on:click={handleDelete} 
              class="px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 text-xs font-semibold transition-colors flex items-center gap-1.5"
            >
              🗑️ Hapus
            </button>

            <button 
              type="button" 
              on:click={startEditMode} 
              class="px-3.5 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20 text-xs font-semibold transition-colors flex items-center gap-1.5"
            >
              ✏️ Edit Transaksi
            </button>
          </div>

          <button 
            type="button" 
            on:click={handleClose} 
            class="btn-secondary px-5 py-2"
          >
            Tutup
          </button>
        {/if}
      </div>

    </div>
  </div>
{/if}
