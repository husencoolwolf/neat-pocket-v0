<script>
  import { createEventDispatcher } from 'svelte';

  /** @type {string} */
  export let label = 'Kategori & Subkategori';
  /** @type {string} */
  export let placeholder = 'Semua Kategori';
  /** @type {Array<any>} */
  export let categories = [];
  /** @type {Array<string>} */
  export let selectedCategoryIds = [];
  /** @type {Array<string>} */
  export let selectedSubcategoryIds = [];

  const dispatch = createEventDispatcher();
  let isOpen = false;
  let searchTerm = '';

  /** @type {Set<string>} */
  let expandedCategoryIds = new Set();

  /**
   * Toggles accordion expansion of a category to show/hide subcategories.
   * @param {string} catId
   */
  function toggleExpand(catId) {
    if (expandedCategoryIds.has(catId)) {
      expandedCategoryIds.delete(catId);
    } else {
      expandedCategoryIds.add(catId);
    }
    expandedCategoryIds = new Set(expandedCategoryIds);
  }

  /**
   * Toggles selection of an entire parent category and all its children.
   * @param {object} cat
   */
  function toggleCategory(cat) {
    const isSelected = selectedCategoryIds.includes(cat._id);
    const subIds = (cat.subcategories || []).map(s => s._id);

    if (isSelected) {
      // Uncheck parent and all children
      selectedCategoryIds = selectedCategoryIds.filter(id => id !== cat._id);
      selectedSubcategoryIds = selectedSubcategoryIds.filter(id => !subIds.includes(id));
    } else {
      // Check parent and all children
      selectedCategoryIds = [...selectedCategoryIds, cat._id];
      const newSubIds = subIds.filter(id => !selectedSubcategoryIds.includes(id));
      selectedSubcategoryIds = [...selectedSubcategoryIds, ...newSubIds];
    }
    dispatchChange();
  }

  /**
   * Toggles selection of a specific subcategory.
   * @param {object} cat - Parent category
   * @param {object} sub - Child subcategory
   */
  function toggleSubcategory(cat, sub) {
    const isSubSelected = selectedSubcategoryIds.includes(sub._id);
    const subIds = (cat.subcategories || []).map(s => s._id);

    if (isSubSelected) {
      selectedSubcategoryIds = selectedSubcategoryIds.filter(id => id !== sub._id);
      // Parent can no longer be fully checked
      selectedCategoryIds = selectedCategoryIds.filter(id => id !== cat._id);
    } else {
      selectedSubcategoryIds = [...selectedSubcategoryIds, sub._id];
      // If all children of this parent are now selected, mark parent as selected too
      const allSelected = subIds.every(id => id === sub._id || selectedSubcategoryIds.includes(id));
      if (allSelected && !selectedCategoryIds.includes(cat._id)) {
        selectedCategoryIds = [...selectedCategoryIds, cat._id];
      }
    }
    dispatchChange();
  }

  /**
   * Selects all categories and subcategories.
   */
  function selectAll() {
    selectedCategoryIds = categories.map(c => c._id);
    selectedSubcategoryIds = categories.flatMap(c => (c.subcategories || []).map(s => s._id));
    dispatchChange();
  }

  /**
   * Clears all selections (reverting to 'Semua Kategori').
   */
  function clearAll() {
    selectedCategoryIds = [];
    selectedSubcategoryIds = [];
    dispatchChange();
  }

  function dispatchChange() {
    dispatch('change', {
      categoryIds: selectedCategoryIds,
      subcategoryIds: selectedSubcategoryIds
    });
  }

  /**
   * Computes filtered categories based on search input.
   */
  $: filteredCategories = categories.filter(c => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    const matchesCat = c.name.toLowerCase().includes(term);
    const matchesSub = (c.subcategories || []).some(s => s.name.toLowerCase().includes(term));
    return matchesCat || matchesSub;
  });

  /**
   * Auto-expand categories that match search term.
   */
  $: if (searchTerm.trim()) {
    const term = searchTerm.toLowerCase();
    for (const c of categories) {
      if ((c.subcategories || []).some(s => s.name.toLowerCase().includes(term))) {
        expandedCategoryIds.add(c._id);
      }
    }
    expandedCategoryIds = new Set(expandedCategoryIds);
  }

  /**
   * Computes the label on the dropdown trigger button.
   */
  $: triggerLabel = (() => {
    const totalSelected = selectedCategoryIds.length + selectedSubcategoryIds.length;
    if (totalSelected === 0) return placeholder;

    if (selectedCategoryIds.length === 1 && selectedSubcategoryIds.length === 0) {
      const cat = categories.find(c => c._id === selectedCategoryIds[0]);
      return cat ? `${cat.icon || '🏷️'} ${cat.name}` : '1 Kategori';
    }

    if (selectedCategoryIds.length === 0 && selectedSubcategoryIds.length === 1) {
      for (const c of categories) {
        const sub = (c.subcategories || []).find(s => s._id === selectedSubcategoryIds[0]);
        if (sub) return `${c.icon || '🏷️'} ${sub.name}`;
      }
    }

    return `${selectedCategoryIds.length > 0 ? selectedCategoryIds.length + ' Kategori' : ''}${selectedCategoryIds.length > 0 && selectedSubcategoryIds.length > 0 ? ', ' : ''}${selectedSubcategoryIds.length > 0 ? selectedSubcategoryIds.length + ' Sub' : ''}`;
  })();

  function handleKeydown(e) {
    if (isOpen && e.key === 'Escape') {
      isOpen = false;
    }
  }
</script>

<svelte:window on:keydown={handleKeydown} />

<div class="relative inline-block w-full select-none">
  {#if label}
    <span class="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-1.5">{label}</span>
  {/if}

  <!-- Dropdown Trigger Button -->
  <button
    type="button"
    on:click={() => (isOpen = !isOpen)}
    class="w-full input-fintech text-xs flex items-center justify-between gap-2 text-left cursor-pointer transition-all {selectedCategoryIds.length > 0 || selectedSubcategoryIds.length > 0 ? 'border-emerald-500/40 text-emerald-300' : ''}"
    aria-haspopup="listbox"
    aria-expanded={isOpen}
  >
    <div class="flex items-center gap-1.5 truncate">
      <span class="truncate">{triggerLabel}</span>
      {#if selectedCategoryIds.length > 0 || selectedSubcategoryIds.length > 0}
        <span class="px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-400 text-[10px] font-bold">
          {selectedCategoryIds.length + selectedSubcategoryIds.length}
        </span>
      {/if}
    </div>
    <span class="text-zinc-500 text-[10px] transition-transform duration-200 {isOpen ? 'rotate-180' : ''}">▼</span>
  </button>

  <!-- Dropdown Popover Menu -->
  {#if isOpen}
    <!-- Click-outside backdrop -->
    <div
      class="fixed inset-0 z-40 bg-black/20"
      on:click={() => (isOpen = false)}
      role="button"
      tabindex="-1"
      aria-label="Tutup dropdown"
      on:keydown={(e) => { if (e.key === 'Enter' || e.key === ' ') isOpen = false; }}
    ></div>

    <div
      class="absolute left-0 mt-1.5 w-full min-w-[280px] max-w-md z-50 bg-[#12161f] border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden p-2.5 space-y-2 text-xs animate-scale-in"
      role="listbox"
    >
      <!-- Search Input inside Popover -->
      <div class="relative">
        <span class="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500 text-xs pointer-events-none select-none">🔍</span>
        <input
          type="text"
          bind:value={searchTerm}
          placeholder="Cari kategori atau sub..."
          class="input-fintech w-full !pl-8 pr-3 py-1.5 text-xs"
        />
      </div>

      <!-- Quick Action Header -->
      <div class="flex items-center justify-between px-1 py-1 border-b border-zinc-800/80 text-[11px]">
        <button
          type="button"
          on:click={selectAll}
          class="text-emerald-400 hover:text-emerald-300 font-semibold transition-colors"
        >
          Pilih Semua
        </button>
        <button
          type="button"
          on:click={clearAll}
          class="text-zinc-500 hover:text-rose-400 transition-colors"
        >
          Reset (Semua)
        </button>
      </div>

      <!-- Category & Subcategory Tree List -->
      <div class="max-h-60 overflow-y-auto space-y-1 pr-1">
        {#each filteredCategories as cat (cat._id)}
          {@const hasSubs = cat.subcategories && cat.subcategories.length > 0}
          {@const isExpanded = expandedCategoryIds.has(cat._id)}
          {@const isCatSelected = selectedCategoryIds.includes(cat._id)}
          {@const selectedSubsCount = (cat.subcategories || []).filter(s => selectedSubcategoryIds.includes(s._id)).length}
          {@const isPartial = !isCatSelected && selectedSubsCount > 0}

          <div class="rounded-xl border border-zinc-800/60 overflow-hidden bg-zinc-950/40">
            <!-- Parent Category Header Row -->
            <div class="flex items-center justify-between p-2 hover:bg-zinc-800/40 transition-colors">
              <label class="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                <input
                  type="checkbox"
                  checked={isCatSelected}
                  indeterminate={isPartial}
                  on:change={() => toggleCategory(cat)}
                  class="accent-emerald-500 rounded cursor-pointer w-3.5 h-3.5"
                />
                <span class="text-sm">{cat.icon || '🏷️'}</span>
                <span class="font-semibold text-xs text-zinc-200 truncate">{cat.name}</span>
                {#if isPartial}
                  <span class="text-[9px] px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-400 font-semibold">
                    {selectedSubsCount} sub
                  </span>
                {/if}
              </label>

              {#if hasSubs}
                <button
                  type="button"
                  on:click|stopPropagation={() => toggleExpand(cat._id)}
                  class="p-1 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 rounded-lg text-[10px] transition-colors"
                  title={isExpanded ? 'Tutup Subkategori' : 'Buka Subkategori'}
                >
                  <span class="inline-block transition-transform duration-200 {isExpanded ? 'rotate-90' : ''}">▶</span>
                </button>
              {/if}
            </div>

            <!-- Subcategories Indented List -->
            {#if hasSubs && isExpanded}
              <div class="pl-7 pr-2 py-1.5 space-y-1 bg-zinc-900/40 border-t border-zinc-800/50">
                {#each cat.subcategories as sub (sub._id)}
                  {@const isSubChecked = selectedSubcategoryIds.includes(sub._id)}
                  <label class="flex items-center gap-2 py-1 px-1 rounded-lg cursor-pointer hover:bg-zinc-800/60 transition-colors {isSubChecked ? 'text-emerald-300 font-medium' : 'text-zinc-400'}">
                    <input
                      type="checkbox"
                      checked={isSubChecked}
                      on:change={() => toggleSubcategory(cat, sub)}
                      class="accent-emerald-500 rounded cursor-pointer w-3 h-3"
                    />
                    <span class="text-xs truncate">{sub.name}</span>
                  </label>
                {/each}
              </div>
            {/if}
          </div>
        {/each}

        {#if filteredCategories.length === 0}
          <div class="p-3 text-center text-zinc-500 text-xs">
            Kategori tidak ditemukan.
          </div>
        {/if}
      </div>
    </div>
  {/if}
</div>
