<script>
  import { createEventDispatcher } from 'svelte';

  /** @type {string} */
  export let label = 'Pilih';
  /** @type {string} */
  export let placeholder = 'Semua';
  /** @type {Array<{ id: string, name: string, icon?: string, color?: string }>} */
  export let options = [];
  /** @type {Array<string>} */
  export let selected = [];

  const dispatch = createEventDispatcher();
  let isOpen = false;

  /**
   * Toggles selection of a specific item.
   * @param {string} id
   */
  function toggleItem(id) {
    if (selected.includes(id)) {
      selected = selected.filter(item => item !== id);
    } else {
      selected = [...selected, id];
    }
    dispatch('change', { selected });
  }

  /**
   * Selects all available options.
   */
  function selectAll() {
    selected = options.map(o => o.id);
    dispatch('change', { selected });
  }

  /**
   * Clears all selected options (reverts to 'Semua').
   */
  function clearAll() {
    selected = [];
    dispatch('change', { selected });
  }

  /**
   * Computes the display label on the dropdown trigger button.
   */
  $: triggerLabel = (() => {
    if (selected.length === 0 || selected.length === options.length) {
      return placeholder;
    }
    if (selected.length === 1) {
      const item = options.find(o => o.id === selected[0]);
      return item ? item.name : '1 Terpilih';
    }
    return `${selected.length} Terpilih`;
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
    class="w-full input-fintech text-xs flex items-center justify-between gap-2 text-left cursor-pointer transition-all {selected.length > 0 && selected.length < options.length ? 'border-emerald-500/40 text-emerald-300' : ''}"
    aria-haspopup="listbox"
    aria-expanded={isOpen}
  >
    <div class="flex items-center gap-1.5 truncate">
      <span class="truncate">{triggerLabel}</span>
      {#if selected.length > 0 && selected.length < options.length}
        <span class="px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-400 text-[10px] font-bold">
          {selected.length}
        </span>
      {/if}
    </div>
    <span class="text-zinc-500 text-[10px] transition-transform duration-200 {isOpen ? 'rotate-180' : ''}">▼</span>
  </button>

  <!-- Dropdown Menu Popover -->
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
      class="absolute left-0 mt-1.5 w-full min-w-[220px] max-w-sm z-50 bg-[#12161f] border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden p-2 space-y-1 text-xs animate-scale-in"
      role="listbox"
    >
      <!-- Quick Action Header -->
      <div class="flex items-center justify-between px-2 py-1.5 border-b border-zinc-800/80 text-[11px]">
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

      <!-- Options List -->
      <div class="max-h-52 overflow-y-auto space-y-0.5 pt-1">
        {#each options as opt}
          {@const isChecked = selected.includes(opt.id)}
          <label
            class="flex items-center gap-2.5 px-2.5 py-2 rounded-xl cursor-pointer hover:bg-zinc-800/60 transition-colors {isChecked ? 'bg-emerald-500/10 text-emerald-300 font-medium' : 'text-zinc-300'}"
          >
            <input
              type="checkbox"
              checked={isChecked}
              on:change={() => toggleItem(opt.id)}
              class="accent-emerald-500 rounded cursor-pointer w-3.5 h-3.5"
            />
            {#if opt.icon}
              <span class="text-sm">{opt.icon}</span>
            {/if}
            {#if opt.color}
              <span class="w-2.5 h-2.5 rounded-full flex-shrink-0" style="background-color: {opt.color}"></span>
            {/if}
            <span class="truncate text-xs">{opt.name}</span>
          </label>
        {/each}

        {#if options.length === 0}
          <div class="p-3 text-center text-zinc-500 text-xs">Tidak ada data.</div>
        {/if}
      </div>
    </div>
  {/if}
</div>
