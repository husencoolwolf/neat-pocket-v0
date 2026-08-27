<script>
  import { createEventDispatcher, onMount } from 'svelte';

  /** @type {string|null} ISO date string or YYYY-MM-DD */
  export let startDate = null;
  /** @type {string|null} ISO date string or YYYY-MM-DD */
  export let endDate = null;

  const dispatch = createEventDispatcher();

  const MONTH_NAMES = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  const MONTH_SHORT = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'
  ];

  const DAY_HEADERS = ['Sn', 'Sl', 'Rb', 'Km', 'Jm', 'Sb', 'Mg'];

  let isOpen = false;
  /** @type {'custom'|'week'|'month'|'year'} */
  let activeTab = 'month';

  // Calendar viewing state
  let viewYear = new Date().getFullYear();
  let viewMonth = new Date().getMonth(); // 0 - 11
  let decadeStart = Math.floor(new Date().getFullYear() / 10) * 10;

  // Custom range selection state
  let customRangeStart = null;
  let customRangeEnd = null;

  /**
   * Formats a Date object to YYYY-MM-DD in local time.
   * @param {Date} date
   * @returns {string}
   */
  function formatDateToYMD(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  /**
   * Initializes timeframe state from existing props or defaults to current month.
   */
  function initializeState() {
    const now = new Date();
    viewYear = now.getFullYear();
    viewMonth = now.getMonth();
    decadeStart = Math.floor(viewYear / 10) * 10;

    if (startDate && endDate) {
      const s = new Date(startDate);
      const e = new Date(endDate);
      if (!isNaN(s.getTime()) && !isNaN(e.getTime())) {
        customRangeStart = s;
        customRangeEnd = e;
        viewYear = s.getFullYear();
        viewMonth = s.getMonth();
        decadeStart = Math.floor(viewYear / 10) * 10;
      }
    } else {
      // Default: current month
      setMonthTimeframe(viewYear, viewMonth, false);
    }
  }

  onMount(() => {
    initializeState();
  });

  /**
   * Emits the selected date range to the parent component.
   * @param {Date|null} start - Range start date
   * @param {Date|null} end - Range end date
   * @param {string} label - Human-readable label
   */
  function emitChange(start, end, label) {
    let startIso = null;
    let endIso = null;

    if (start && end) {
      const s = new Date(start.getFullYear(), start.getMonth(), start.getDate(), 0, 0, 0, 0);
      const e = new Date(end.getFullYear(), end.getMonth(), end.getDate(), 23, 59, 59, 999);
      startIso = s.toISOString();
      endIso = e.toISOString();
    }

    startDate = startIso;
    endDate = endIso;

    dispatch('change', {
      startDate: startIso,
      endDate: endIso,
      label,
      activeTab
    });
  }

  /**
   * Sets timeframe to a specific month.
   * @param {number} year
   * @param {number} monthIndex (0-11)
   * @param {boolean} [shouldClose=true]
   */
  function setMonthTimeframe(year, monthIndex, shouldClose = true) {
    viewYear = year;
    viewMonth = monthIndex;
    const start = new Date(year, monthIndex, 1);
    const end = new Date(year, monthIndex + 1, 0);
    const label = `${MONTH_NAMES[monthIndex]} ${year}`;
    emitChange(start, end, label);
    if (shouldClose) isOpen = false;
  }

  /**
   * Sets timeframe to a specific full year.
   * @param {number} year
   */
  function setYearTimeframe(year) {
    viewYear = year;
    const start = new Date(year, 0, 1);
    const end = new Date(year, 11, 31);
    const label = `Tahun ${year}`;
    emitChange(start, end, label);
    isOpen = false;
  }

  /**
   * Sets timeframe to a specific week containing the clicked date.
   * Week starts on Monday and ends on Sunday.
   * @param {Date} dateInWeek
   */
  function setWeekTimeframe(dateInWeek) {
    const day = dateInWeek.getDay(); // 0 is Sunday, 1 is Monday...
    const diffToMonday = (day === 0 ? -6 : 1) - day;
    const start = new Date(dateInWeek);
    start.setDate(dateInWeek.getDate() + diffToMonday);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);

    const startStr = `${start.getDate()} ${MONTH_SHORT[start.getMonth()]}`;
    const endStr = `${end.getDate()} ${MONTH_SHORT[end.getMonth()]} ${end.getFullYear()}`;
    const label = `${startStr} – ${endStr}`;
    emitChange(start, end, label);
    isOpen = false;
  }

  /**
   * Handles clicking on a calendar day in custom range mode.
   * @param {Date} clickedDate
   */
  function handleCustomDateClick(clickedDate) {
    if (!customRangeStart || (customRangeStart && customRangeEnd)) {
      customRangeStart = clickedDate;
      customRangeEnd = null;
    } else if (customRangeStart && !customRangeEnd) {
      if (clickedDate < customRangeStart) {
        customRangeEnd = customRangeStart;
        customRangeStart = clickedDate;
      } else {
        customRangeEnd = clickedDate;
      }
      const label = `${customRangeStart.getDate()} ${MONTH_SHORT[customRangeStart.getMonth()]} – ${customRangeEnd.getDate()} ${MONTH_SHORT[customRangeEnd.getMonth()]} ${customRangeEnd.getFullYear()}`;
      emitChange(customRangeStart, customRangeEnd, label);
      isOpen = false;
    }
  }

  /**
   * Applies shortcut presets.
   * @param {string} type
   */
  function applyShortcut(type) {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    if (type === 'today') {
      const label = `Hari ini (${today.getDate()} ${MONTH_SHORT[today.getMonth()]})`;
      emitChange(today, today, label);
    } else if (type === 'this_week') {
      setWeekTimeframe(today);
      return;
    } else if (type === 'this_month') {
      setMonthTimeframe(today.getFullYear(), today.getMonth(), true);
      return;
    } else if (type === 'this_year') {
      setYearTimeframe(today.getFullYear());
      return;
    } else if (type === '7_days') {
      const start = new Date(today);
      start.setDate(today.getDate() - 6);
      const label = `7 Hari Terakhir`;
      emitChange(start, today, label);
    } else if (type === '30_days') {
      const start = new Date(today);
      start.setDate(today.getDate() - 29);
      const label = `30 Hari Terakhir`;
      emitChange(start, today, label);
    } else if (type === '90_days') {
      const start = new Date(today);
      start.setDate(today.getDate() - 89);
      const label = `90 Hari Terakhir`;
      emitChange(start, today, label);
    } else if (type === '12_months') {
      const start = new Date(today);
      start.setFullYear(today.getFullYear() - 1);
      const label = `12 Bulan Terakhir`;
      emitChange(start, today, label);
    } else if (type === 'all') {
      startDate = null;
      endDate = null;
      emitChange(null, null, 'Semua Waktu');
    }
    isOpen = false;
  }

  /**
   * Steps timeframe backward based on current active tab or month.
   */
  function stepPrevious() {
    if (activeTab === 'year') {
      viewYear -= 1;
      setYearTimeframe(viewYear);
    } else if (activeTab === 'month' || activeTab === 'custom' || activeTab === 'week') {
      if (viewMonth === 0) {
        viewMonth = 11;
        viewYear -= 1;
      } else {
        viewMonth -= 1;
      }
      setMonthTimeframe(viewYear, viewMonth, false);
    }
  }

  /**
   * Steps timeframe forward based on current active tab or month.
   */
  function stepNext() {
    if (activeTab === 'year') {
      viewYear += 1;
      setYearTimeframe(viewYear);
    } else if (activeTab === 'month' || activeTab === 'custom' || activeTab === 'week') {
      if (viewMonth === 11) {
        viewMonth = 0;
        viewYear += 1;
      } else {
        viewMonth += 1;
      }
      setMonthTimeframe(viewYear, viewMonth, false);
    }
  }

  /**
   * Generates calendar day matrix for viewYear and viewMonth.
   * @param {number} year
   * @param {number} month
   * @returns {Array<{ date: Date, isCurrentMonth: boolean, isToday: boolean, isSelected: boolean, isInRange: boolean, isRangeStart: boolean, isRangeEnd: boolean }>}
   */
  function generateCalendarDays(year, month) {
    const firstDayOfMonth = new Date(year, month, 1);
    const lastDayOfMonth = new Date(year, month + 1, 0);

    // Monday is 0, Sunday is 6
    let startDayOfWeek = firstDayOfMonth.getDay() - 1;
    if (startDayOfWeek === -1) startDayOfWeek = 6;

    const days = [];
    const today = new Date();
    const todayYMD = formatDateToYMD(today);

    // Previous month filler days
    const prevMonthLastDay = new Date(year, month, 0).getDate();
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const d = new Date(year, month - 1, prevMonthLastDay - i);
      days.push(createDayObject(d, false, todayYMD));
    }

    // Current month days
    for (let i = 1; i <= lastDayOfMonth.getDate(); i++) {
      const d = new Date(year, month, i);
      days.push(createDayObject(d, true, todayYMD));
    }

    // Next month filler days to complete 42 grid cells (6 rows * 7 columns)
    const remaining = 42 - days.length;
    for (let i = 1; i <= remaining; i++) {
      const d = new Date(year, month + 1, i);
      days.push(createDayObject(d, false, todayYMD));
    }

    return days;
  }

  /**
   * Helper to construct enriched calendar day object with range flags.
   * @param {Date} d
   * @param {boolean} isCurrentMonth
   * @param {string} todayYMD
   */
  function createDayObject(d, isCurrentMonth, todayYMD) {
    const dYMD = formatDateToYMD(d);
    let isSelected = false;
    let isInRange = false;
    let isRangeStart = false;
    let isRangeEnd = false;

    if (customRangeStart && customRangeEnd) {
      const sYMD = formatDateToYMD(customRangeStart);
      const eYMD = formatDateToYMD(customRangeEnd);
      isRangeStart = dYMD === sYMD;
      isRangeEnd = dYMD === eYMD;
      isInRange = dYMD >= sYMD && dYMD <= eYMD;
      isSelected = isRangeStart || isRangeEnd;
    } else if (customRangeStart) {
      isRangeStart = dYMD === formatDateToYMD(customRangeStart);
      isSelected = isRangeStart;
    }

    return {
      date: d,
      dayNum: d.getDate(),
      isCurrentMonth,
      isToday: dYMD === todayYMD,
      isSelected,
      isInRange,
      isRangeStart,
      isRangeEnd
    };
  }

  $: calendarDays = generateCalendarDays(viewYear, viewMonth);

  /**
   * Computes the display label for the main header trigger pill.
   */
  $: displayLabel = (() => {
    if (!startDate && !endDate) return 'Semua Waktu';
    if (startDate && endDate) {
      const s = new Date(startDate);
      const e = new Date(endDate);
      if (isNaN(s.getTime()) || isNaN(e.getTime())) return 'Rentang Waktu';

      // Check full month
      const isStartOfMonth = s.getDate() === 1;
      const isEndOfMonth = new Date(s.getFullYear(), s.getMonth() + 1, 0).getDate() === e.getDate();
      if (isStartOfMonth && isEndOfMonth && s.getFullYear() === e.getFullYear() && s.getMonth() === e.getMonth()) {
        return `${MONTH_NAMES[s.getMonth()]} ${s.getFullYear()}`;
      }

      // Check full year
      if (s.getMonth() === 0 && s.getDate() === 1 && e.getMonth() === 11 && e.getDate() === 31 && s.getFullYear() === e.getFullYear()) {
        return `Tahun ${s.getFullYear()}`;
      }

      return `${s.getDate()} ${MONTH_SHORT[s.getMonth()]} ${s.getFullYear() === e.getFullYear() ? '' : s.getFullYear()} – ${e.getDate()} ${MONTH_SHORT[e.getMonth()]} ${e.getFullYear()}`;
    }
    return 'Rentang Waktu';
  })();

  /**
   * Handles keyboard escape key.
   */
  function handleWindowKeydown(e) {
    if (isOpen && e.key === 'Escape') {
      isOpen = false;
    }
  }
</script>

<svelte:window on:keydown={handleWindowKeydown} />

<div class="relative inline-block text-zinc-200 select-none">
  <!-- Timeframe Control Bar -->
  <div class="flex items-center gap-1.5 bg-[#12161f] border border-zinc-800 rounded-2xl p-1 shadow-sm">
    <button
      type="button"
      on:click={stepPrevious}
      class="w-8 h-8 flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/80 transition-colors"
      title="Periode Sebelumnya"
      aria-label="Periode Sebelumnya"
    >
      ‹
    </button>

    <button
      type="button"
      on:click={() => (isOpen = !isOpen)}
      class="px-3.5 py-1.5 flex items-center gap-2 rounded-xl text-xs font-semibold text-zinc-100 bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-750/70 transition-all font-heading"
    >
      <span>{displayLabel}</span>
      <span class="text-zinc-500 text-[10px]">↕</span>
    </button>

    <button
      type="button"
      on:click={stepNext}
      class="w-8 h-8 flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/80 transition-colors"
      title="Periode Berikutnya"
      aria-label="Periode Berikutnya"
    >
      ›
    </button>
  </div>

  <!-- Popover Dialog Dropdown -->
  {#if isOpen}
    <!-- Click-outside backdrop -->
    <div
      class="fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px]"
      on:click={() => (isOpen = false)}
      role="button"
      tabindex="-1"
      aria-label="Tutup dialog"
      on:keydown={(e) => { if (e.key === 'Enter' || e.key === ' ') isOpen = false; }}
    ></div>

    <!-- Popover Card -->
    <div
      class="absolute left-0 sm:left-auto sm:right-0 mt-2 z-50 w-[340px] sm:w-[370px] bg-[#12161f] border border-zinc-800 rounded-3xl p-4 sm:p-5 shadow-2xl space-y-4 animate-scale-in text-xs"
    >
      <!-- Mode Tabs -->
      <div class="grid grid-cols-4 gap-1 bg-zinc-950 p-1 rounded-2xl border border-zinc-800 text-[11px] font-semibold text-center">
        <button
          type="button"
          on:click={() => (activeTab = 'custom')}
          class="py-1.5 rounded-xl transition-all {activeTab === 'custom' ? 'bg-emerald-600 text-zinc-950 font-bold shadow' : 'text-zinc-400 hover:text-zinc-200'}"
        >
          Kustom
        </button>
        <button
          type="button"
          on:click={() => (activeTab = 'week')}
          class="py-1.5 rounded-xl transition-all {activeTab === 'week' ? 'bg-emerald-600 text-zinc-950 font-bold shadow' : 'text-zinc-400 hover:text-zinc-200'}"
        >
          Minggu
        </button>
        <button
          type="button"
          on:click={() => (activeTab = 'month')}
          class="py-1.5 rounded-xl transition-all {activeTab === 'month' ? 'bg-emerald-600 text-zinc-950 font-bold shadow' : 'text-zinc-400 hover:text-zinc-200'}"
        >
          Bulan
        </button>
        <button
          type="button"
          on:click={() => (activeTab = 'year')}
          class="py-1.5 rounded-xl transition-all {activeTab === 'year' ? 'bg-emerald-600 text-zinc-950 font-bold shadow' : 'text-zinc-400 hover:text-zinc-200'}"
        >
          Tahun
        </button>
      </div>

      <!-- TAB 1 & 2: Custom Range / Week (Calendar Mode) -->
      {#if activeTab === 'custom' || activeTab === 'week'}
        <div class="space-y-3">
          <!-- Calendar Month/Year Stepper Header -->
          <div class="flex items-center justify-between px-1">
            <button
              type="button"
              on:click={() => {
                if (viewMonth === 0) { viewMonth = 11; viewYear -= 1; }
                else { viewMonth -= 1; }
              }}
              class="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100 transition-colors"
            >
              ‹
            </button>
            <span class="font-bold text-sm text-zinc-100 font-heading">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              on:click={() => {
                if (viewMonth === 11) { viewMonth = 0; viewYear += 1; }
                else { viewMonth += 1; }
              }}
              class="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100 transition-colors"
            >
              ›
            </button>
          </div>

          <!-- Day Headers -->
          <div class="grid grid-cols-7 gap-1 text-center font-semibold text-[10px] text-zinc-500">
            {#each DAY_HEADERS as dh, i}
              <span class="{i >= 5 ? 'text-rose-400/80' : ''}">{dh}</span>
            {/each}
          </div>

          <!-- Calendar Days Grid -->
          <div class="grid grid-cols-7 gap-1 text-center text-xs">
            {#each calendarDays as d}
              {@const isSunday = d.date.getDay() === 0}
              {@const isSaturday = d.date.getDay() === 6}
              <button
                type="button"
                on:click={() => {
                  if (activeTab === 'week') {
                    setWeekTimeframe(d.date);
                  } else {
                    handleCustomDateClick(d.date);
                  }
                }}
                class="h-8 rounded-lg flex items-center justify-center transition-all relative
                  {d.isSelected ? 'bg-emerald-600 text-zinc-950 font-extrabold shadow-md z-10' : ''}
                  {d.isInRange && !d.isSelected ? 'bg-emerald-500/20 text-emerald-300 rounded-none' : ''}
                  {!d.isSelected && !d.isInRange ? (d.isCurrentMonth ? (isSunday || isSaturday ? 'text-rose-400 hover:bg-zinc-800' : 'text-zinc-200 hover:bg-zinc-800') : 'text-zinc-600') : ''}
                  {d.isRangeStart ? 'rounded-l-lg' : ''}
                  {d.isRangeEnd ? 'rounded-r-lg' : ''}
                "
              >
                {d.dayNum}
              </button>
            {/each}
          </div>

          <!-- Quick Chips (Custom Mode Shortcuts) -->
          {#if activeTab === 'custom'}
            <div class="pt-2 border-t border-zinc-800/80 space-y-1.5">
              <div class="flex flex-wrap gap-1.5 justify-center">
                <button type="button" on:click={() => applyShortcut('this_week')} class="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-[10px] font-medium text-zinc-300 border border-zinc-800">Minggu ini</button>
                <button type="button" on:click={() => applyShortcut('this_month')} class="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-[10px] font-medium text-zinc-300 border border-zinc-800">Bulan ini</button>
                <button type="button" on:click={() => applyShortcut('this_year')} class="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-[10px] font-medium text-zinc-300 border border-zinc-800">Tahun ini</button>
                <button type="button" on:click={() => applyShortcut('today')} class="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-[10px] font-medium text-zinc-300 border border-zinc-800">Hari ini</button>
              </div>
              <div class="flex flex-wrap gap-1.5 justify-center">
                <button type="button" on:click={() => applyShortcut('7_days')} class="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-[10px] font-medium text-zinc-300 border border-zinc-800">7 hari</button>
                <button type="button" on:click={() => applyShortcut('30_days')} class="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-[10px] font-medium text-zinc-300 border border-zinc-800">30 hari</button>
                <button type="button" on:click={() => applyShortcut('90_days')} class="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-[10px] font-medium text-zinc-300 border border-zinc-800">90 hari</button>
                <button type="button" on:click={() => applyShortcut('12_months')} class="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-[10px] font-medium text-zinc-300 border border-zinc-800">12 bulan</button>
                <button type="button" on:click={() => applyShortcut('all')} class="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-[10px] font-medium text-emerald-400 border border-zinc-800">Semua</button>
              </div>
            </div>
          {/if}
        </div>
      {/if}

      <!-- TAB 3: Month Selector (12 Months Grid) -->
      {#if activeTab === 'month'}
        <div class="space-y-4 py-1">
          <div class="flex items-center justify-between px-2">
            <button
              type="button"
              on:click={() => (viewYear -= 1)}
              class="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100 transition-colors text-base"
            >
              ‹
            </button>
            <span class="font-bold text-base text-zinc-100 font-heading">{viewYear}</span>
            <button
              type="button"
              on:click={() => (viewYear += 1)}
              class="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100 transition-colors text-base"
            >
              ›
            </button>
          </div>

          <div class="grid grid-cols-3 gap-2.5">
            {#each MONTH_SHORT as ms, idx}
              {@const isSelected = viewMonth === idx && viewYear === new Date(startDate || '').getFullYear()}
              <button
                type="button"
                on:click={() => setMonthTimeframe(viewYear, idx, true)}
                class="py-3 rounded-xl font-semibold text-xs transition-all {isSelected ? 'bg-emerald-600 text-zinc-950 font-bold shadow-md' : 'bg-zinc-900/60 hover:bg-zinc-800 text-zinc-200'}"
              >
                {ms}
              </button>
            {/each}
          </div>
        </div>
      {/if}

      <!-- TAB 4: Year Selector (10-Year Decade Grid) -->
      {#if activeTab === 'year'}
        <div class="space-y-4 py-1">
          <div class="flex items-center justify-between px-2">
            <button
              type="button"
              on:click={() => (decadeStart -= 10)}
              class="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100 transition-colors text-base"
            >
              ‹
            </button>
            <span class="font-bold text-base text-zinc-100 font-heading">
              {decadeStart} – {decadeStart + 9}
            </span>
            <button
              type="button"
              on:click={() => (decadeStart += 10)}
              class="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100 transition-colors text-base"
            >
              ›
            </button>
          </div>

          <div class="grid grid-cols-3 gap-2.5">
            {#each Array.from({ length: 10 }, (_, i) => decadeStart + i) as yr}
              {@const isSelected = viewYear === yr}
              <button
                type="button"
                on:click={() => setYearTimeframe(yr)}
                class="py-3 rounded-xl font-semibold text-xs transition-all {isSelected ? 'bg-emerald-600 text-zinc-950 font-bold shadow-md' : 'bg-zinc-900/60 hover:bg-zinc-800 text-zinc-200'}"
              >
                {yr}
              </button>
            {/each}
          </div>
        </div>
      {/if}
    </div>
  {/if}
</div>
