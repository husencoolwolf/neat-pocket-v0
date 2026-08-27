<script>
  import { createEventDispatcher } from 'svelte';
  import { formatCurrency } from '$lib/format.js';

  /** @type {string|number} */
  export let minAmount = '';
  /** @type {string|number} */
  export let maxAmount = '';
  /** @type {string} */
  export let currency = 'IDR';
  /** @type {number} */
  export let sliderCeiling = 20000000; // 20 Juta default max ceiling
  /** @type {number} */
  export let step = 50000;

  const dispatch = createEventDispatcher();

  // Internal numeric representations
  $: numMin = minAmount !== '' && !isNaN(Number(minAmount)) ? Math.max(0, Math.min(Number(minAmount), sliderCeiling)) : 0;
  $: numMax = maxAmount !== '' && !isNaN(Number(maxAmount)) ? Math.max(numMin, Math.min(Number(maxAmount), sliderCeiling)) : sliderCeiling;

  // Percentage calculations for track highlight
  $: minPercent = Math.min(100, Math.max(0, (numMin / sliderCeiling) * 100));
  $: maxPercent = Math.min(100, Math.max(0, (numMax / sliderCeiling) * 100));

  /**
   * Handles minimum slider range change.
   * @param {Event} e
   */
  function handleMinSlider(e) {
    const val = Number(e.target.value);
    if (val > numMax) {
      minAmount = String(numMax);
    } else {
      minAmount = String(val);
    }
    dispatch('change', { minAmount, maxAmount });
  }

  /**
   * Handles maximum slider range change.
   * @param {Event} e
   */
  function handleMaxSlider(e) {
    const val = Number(e.target.value);
    if (val < numMin) {
      maxAmount = String(numMin);
    } else {
      maxAmount = String(val);
    }
    dispatch('change', { minAmount, maxAmount });
  }

  /**
   * Quick preset buttons for common nominal amounts.
   * @param {number|null} min
   * @param {number|null} max
   */
  function applyPreset(min, max) {
    minAmount = min !== null ? String(min) : '';
    maxAmount = max !== null ? String(max) : '';
    dispatch('change', { minAmount, maxAmount });
  }
</script>

<div class="space-y-3 select-none">
  <div class="flex items-center justify-between">
    <span class="block text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
      Rentang Jumlah ({currency})
    </span>
    {#if minAmount !== '' || maxAmount !== ''}
      <button
        type="button"
        on:click={() => applyPreset(null, null)}
        class="text-[10px] text-zinc-500 hover:text-rose-400 transition-colors"
      >
        Reset Rentang
      </button>
    {/if}
  </div>

  <!-- Dual Input Fields -->
  <div class="grid grid-cols-2 gap-3">
    <div>
      <label class="block text-[10px] text-zinc-500 mb-1" for="min-amt-input">Minimum</label>
      <div class="relative">
        <input
          id="min-amt-input"
          type="number"
          min="0"
          max={sliderCeiling}
          bind:value={minAmount}
          placeholder="0"
          class="input-fintech w-full text-xs font-mono"
        />
      </div>
    </div>

    <div>
      <label class="block text-[10px] text-zinc-500 mb-1" for="max-amt-input">Maksimum</label>
      <div class="relative">
        <input
          id="max-amt-input"
          type="number"
          min="0"
          bind:value={maxAmount}
          placeholder="Maks (Rp ∞)"
          class="input-fintech w-full text-xs font-mono"
        />
      </div>
    </div>
  </div>

  <!-- Dual Range Slider Track -->
  <div class="relative h-6 flex items-center pt-1 px-1">
    <!-- Background Track -->
    <div class="absolute w-full h-1.5 bg-zinc-800 rounded-full"></div>

    <!-- Active Range Colored Track -->
    <div
      class="absolute h-1.5 bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full"
      style="left: {minPercent}%; width: {Math.max(0, maxPercent - minPercent)}%;"
    ></div>

    <!-- Lower Slider Thumb -->
    <input
      type="range"
      min="0"
      max={sliderCeiling}
      {step}
      value={numMin}
      on:input={handleMinSlider}
      class="range-slider-thumb absolute w-full pointer-events-none appearance-none bg-transparent"
    />

    <!-- Upper Slider Thumb -->
    <input
      type="range"
      min="0"
      max={sliderCeiling}
      {step}
      value={numMax}
      on:input={handleMaxSlider}
      class="range-slider-thumb absolute w-full pointer-events-none appearance-none bg-transparent"
    />
  </div>

  <!-- Quick Shortcut Preset Chips -->
  <div class="flex flex-wrap gap-1.5 pt-1">
    <button type="button" on:click={() => applyPreset(0, 100000)} class="px-2 py-0.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-[10px] text-zinc-400 border border-zinc-800">
      &lt; 100 rb
    </button>
    <button type="button" on:click={() => applyPreset(100000, 500000)} class="px-2 py-0.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-[10px] text-zinc-400 border border-zinc-800">
      100 rb – 500 rb
    </button>
    <button type="button" on:click={() => applyPreset(500000, 2000000)} class="px-2 py-0.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-[10px] text-zinc-400 border border-zinc-800">
      500 rb – 2 jt
    </button>
    <button type="button" on:click={() => applyPreset(2000000, 10000000)} class="px-2 py-0.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-[10px] text-zinc-400 border border-zinc-800">
      2 jt – 10 jt
    </button>
    <button type="button" on:click={() => applyPreset(10000000, null)} class="px-2 py-0.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-[10px] text-zinc-400 border border-zinc-800">
      &gt; 10 jt
    </button>
  </div>
</div>

<style>
  /* Custom Dual Slider Thumb CSS */
  .range-slider-thumb::-webkit-slider-thumb {
    pointer-events: auto;
    appearance: none;
    width: 16px;
    height: 16px;
    border-radius: 9999px;
    background-color: #10b981;
    border: 2px solid #12161f;
    box-shadow: 0 0 8px rgba(16, 185, 129, 0.5);
    cursor: pointer;
    transition: transform 0.15s ease;
  }
  .range-slider-thumb::-webkit-slider-thumb:hover {
    transform: scale(1.2);
  }
  .range-slider-thumb::-moz-range-thumb {
    pointer-events: auto;
    width: 16px;
    height: 16px;
    border-radius: 9999px;
    background-color: #10b981;
    border: 2px solid #12161f;
    box-shadow: 0 0 8px rgba(16, 185, 129, 0.5);
    cursor: pointer;
    transition: transform 0.15s ease;
  }
</style>
