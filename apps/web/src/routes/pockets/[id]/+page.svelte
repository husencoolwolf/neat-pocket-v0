<script>
  import { apiFetch } from '$lib/api.js';
  import { invalidateAll, goto } from '$app/navigation';
  import TransactionDetailModal from '$lib/components/TransactionDetailModal.svelte';
  export let data;

  let showModal = false;
  let topupMode = 'units'; // 'units' (gram/unit) or 'amount' (rupiah)
  let topupUnits = '1';
  let topupPricePerUnit = '';
  let topupAmount = '';
  let topupDate = formatDateTimeLocal(new Date());
  let topupNote = '';
  let topupPaymentMethodId = '';

  import { formatCurrency, formatCompactNumber, formatDateTimeLocal } from '$lib/format.js';

  let isSyncingPrice = false;
  let selectedDetailTx = null;
  let showDetailModal = false;

  let hoveredPoint = null;
  let chartSvgElement = null;

  let showEditModal = false;
  let editData = {
    name: '',
    kind: 'cash',
    targetAmount: '',
    description: '',
    icon: '',
    color: '',
    isDefault: false
  };

  $: pocket = data.pocket;
  $: entries = data.entries || [];
  $: paymentMethods = data.paymentMethods || [];

  $: isAssetPocket = pocket && pocket.kind !== 'cash' && pocket.kind !== 'rekening';
  $: defaultPaymentMethodId = (paymentMethods.find(pm => pm.slug === 'cash')?._id || paymentMethods[0]?._id) || '';

  function openTopupModal() {
    topupDate = formatDateTimeLocal(new Date());
    topupPaymentMethodId = defaultPaymentMethodId;
    topupNote = pocket?.kind === 'gold' ? `Beli Emas ${pocket?.name || ''}` : `Top-up ${pocket?.name || ''}`;
    
    if (isAssetPocket) {
      topupMode = 'units';
      topupUnits = '1';
      topupPricePerUnit = pocket?.lastPricePerUnit ? String(pocket.lastPricePerUnit) : '2725000';
      topupAmount = String(Math.round(parseFloat(topupUnits) * parseFloat(topupPricePerUnit)));
    } else {
      topupMode = 'amount';
      topupUnits = '';
      topupPricePerUnit = '';
      topupAmount = '';
    }
    showModal = true;
  }

  function handleUnitsChange() {
    const u = parseFloat(topupUnits) || 0;
    const p = parseFloat(topupPricePerUnit) || 0;
    if (p > 0) {
      topupAmount = String(Math.round(u * p));
    }
  }

  function handlePriceChange() {
    const u = parseFloat(topupUnits) || 0;
    const p = parseFloat(topupPricePerUnit) || 0;
    if (u > 0) {
      topupAmount = String(Math.round(u * p));
    }
  }

  function handleAmountChange() {
    const a = parseFloat(topupAmount) || 0;
    const p = parseFloat(topupPricePerUnit) || 0;
    if (p > 0) {
      topupUnits = (a / p).toFixed(4);
    }
  }

  async function handleSyncPrice() {
    if (!isAssetPocket) return;
    isSyncingPrice = true;
    try {
      await apiFetch(`/api/pockets/${pocket._id}/sync-price`, { method: 'POST' });
      await invalidateAll();
    } catch (e) {
      alert('Gagal menyinkronkan harga aset: ' + e.message);
    } finally {
      isSyncingPrice = false;
    }
  }

  function startEdit() {
    editData = {
      name: pocket.name,
      kind: pocket.kind,
      targetAmount: pocket.targetAmount || '',
      description: pocket.description || '',
      icon: pocket.icon || '💼',
      color: pocket.color || '#10b981',
      isDefault: !!pocket.isDefault
    };
    showEditModal = true;
  }

  async function handleUpdate() {
    try {
      await apiFetch(`/api/pockets/${pocket._id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: editData.name,
          kind: editData.kind,
          targetAmount: editData.targetAmount ? parseFloat(editData.targetAmount) : null,
          description: editData.description || null,
          icon: editData.icon,
          color: editData.color,
          isDefault: editData.isDefault
        })
      });
      showEditModal = false;
      await invalidateAll();
    } catch (e) {
      alert(e.message);
    }
  }

  async function handleDeletePocket() {
    if (!confirm('Apakah anda yakin ingin menghapus pocket ini? Seluruh transaksi yang terhubung dengan pocket ini akan tetap tercatat namun pocketnya terhapus.')) return;
    try {
      await apiFetch(`/api/pockets/${pocket._id}`, { method: 'DELETE' });
      await goto('/pockets');
    } catch (e) {
      alert(e.message);
    }
  }

  // Cost basis and valuation calculations
  $: totalInvested = (entries || [])
    .filter(e => e.type === 'saving' || e.type === 'income')
    .reduce((acc, curr) => acc + (curr.amount || 0), 0);

  $: currentMarketValuation = (pocket?.kind !== 'cash' && pocket?.totalUnits && pocket?.lastPricePerUnit)
    ? (pocket.totalUnits * pocket.lastPricePerUnit)
    : (pocket?.currentBalance || 0);

  $: unrealizedGain = currentMarketValuation - totalInvested;
  $: unrealizedGainPercent = totalInvested > 0 ? ((unrealizedGain / totalInvested) * 100) : 0;

  // Compute SVG chart coordinates with Y-axis and X-axis ticks matching clean finance chart UI
  // Fixed window: Exactly 14 Days
  // Dimensions: 700 width, 240 height
  $: chartData = (() => {
    const SVG_W = 700;
    const SVG_H = 240;
    const ML = 55; // Left margin for Y labels
    const MR = 25; // Right margin
    const MT = 20; // Top margin
    const MB = 35; // Bottom margin for X dates
    const PW = SVG_W - ML - MR; // 620
    const PH = SVG_H - MT - MB; // 185

    const DAYS_WINDOW = 14;
    const now = new Date();
    const maxTime = now.getTime();
    const minTime = maxTime - (DAYS_WINDOW * 24 * 60 * 60 * 1000);
    const timeRange = maxTime - minTime;

    // Filter transactions occurring in the 14-day window
    const windowEntries = (entries || [])
      .filter(e => new Date(e.date).getTime() >= minTime && new Date(e.date).getTime() <= maxTime)
      .sort((a, b) => new Date(a.date) - new Date(b.date));

    // Calculate sum of transaction deltas inside the 14-day window
    const windowDelta = windowEntries.reduce((acc, curr) => acc + (curr.amountIdr ?? (curr.type === 'expense' ? -curr.amount : curr.amount)), 0);

    // Starting balance 14 days ago = current balance - deltas in window
    let runningBalance = (pocket?.currentBalance || 0) - windowDelta;
    let history = [];

    // Base point at 14 days ago (start of window)
    history.push({ time: minTime, balance: Math.max(0, runningBalance) });

    // Step through each transaction in the 14 days
    windowEntries.forEach(entry => {
      const delta = entry.amountIdr ?? (entry.type === 'expense' ? -entry.amount : entry.amount);
      runningBalance += delta;
      history.push({ time: new Date(entry.date).getTime(), balance: Math.max(0, runningBalance) });
    });

    // End point at today / current time (end of window)
    history.push({ time: maxTime, balance: Math.max(0, pocket?.currentBalance || 0) });

    const maxVal = Math.max(...history.map(h => h.balance), (pocket?.currentBalance || 0), 1000);
    const minVal = 0;
    const valDiff = maxVal - minVal || 1;

    // Y Axis Ticks (5 levels: 0%, 25%, 50%, 75%, 100%)
    const yTicks = [0, 0.25, 0.5, 0.75, 1.0].map(pct => {
      const val = minVal + pct * valDiff;
      const y = (MT + PH) - (pct * PH);
      return {
        val,
        label: formatCompactNumber(val),
        y
      };
    });

    // X Axis Ticks (7 evenly spaced date ticks across the 14-day window)
    const xTicks = [0, 1/6, 2/6, 3/6, 4/6, 5/6, 1.0].map(pct => {
      const t = minTime + pct * timeRange;
      const d = new Date(t);
      const dateLabel = `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
      const x = ML + pct * PW;
      return { x, dateLabel };
    });

    // Data points mapped to coordinates
    const points = history.map(item => {
      const timePct = Math.max(0, Math.min(1, (item.time - minTime) / timeRange));
      const balPct = Math.max(0, Math.min(1, (item.balance - minVal) / valDiff));
      const x = ML + timePct * PW;
      const y = (MT + PH) - (balPct * PH);
      return { x, y, balance: item.balance, date: new Date(item.time) };
    });

    const pathString = points.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' L ');
    const areaPathString = `M ${points[0].x.toFixed(1)},${(MT + PH).toFixed(1)} L ${pathString} L ${points[points.length - 1].x.toFixed(1)},${(MT + PH).toFixed(1)} Z`;

    return {
      hasData: true,
      yTicks,
      xTicks,
      points,
      pathString,
      areaPathString,
      plotLeft: ML,
      plotRight: ML + PW,
      plotTop: MT,
      plotBottom: MT + PH
    };
  })();

  function handleChartMouseMove(e) {
    if (!chartData.hasData || !chartData.points || chartData.points.length === 0 || !chartSvgElement) return;
    const rect = chartSvgElement.getBoundingClientRect();
    const svgX = ((e.clientX - rect.left) / rect.width) * 700;
    
    let closest = chartData.points[0];
    let minDist = Math.abs(svgX - closest.x);
    for (let i = 1; i < chartData.points.length; i++) {
      const dist = Math.abs(svgX - chartData.points[i].x);
      if (dist < minDist) {
        minDist = dist;
        closest = chartData.points[i];
      }
    }
    hoveredPoint = closest;
  }

  function handleChartMouseLeave() {
    hoveredPoint = null;
  }

  async function handleTopup() {
    if (!topupAmount && !topupUnits) return;
    try {
      await apiFetch(`/api/pockets/${pocket._id}/topup`, {
        method: 'POST',
        body: JSON.stringify({
          units: topupUnits ? parseFloat(topupUnits) : null,
          pricePerUnit: topupPricePerUnit ? parseFloat(topupPricePerUnit) : null,
          amountIdr: topupAmount ? parseFloat(topupAmount) : null,
          paymentMethodId: topupPaymentMethodId || defaultPaymentMethodId,
          date: topupDate ? new Date(topupDate).toISOString() : new Date().toISOString(),
          note: topupNote || (pocket.kind === 'gold' ? 'Beli Emas' : 'Pocket Topup')
        })
      });
      showModal = false;
      await invalidateAll();
    } catch (e) {
      alert('Gagal melakukan top-up: ' + e.message);
    }
  }

  function formatIdr(amount) {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(amount || 0);
  }
</script>

{#if !pocket}
  <div class="card-premium p-12 text-center text-rose-400">
    Pocket tidak ditemukan.
  </div>
{:else}
  <div class="space-y-8">
    <!-- Header -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div class="flex items-center gap-3.5">
        <span class="text-4xl">{pocket.icon || '💼'}</span>
        <div>
          <h1 class="text-3xl font-bold font-heading flex items-center gap-2 text-zinc-100">
            {pocket.name}
            {#if pocket.isDefault}
              <span class="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">DEFAULT</span>
            {/if}
          </h1>
          <p class="text-zinc-400 text-sm mt-0.5">{pocket.description || 'Tanpa deskripsi'}</p>
        </div>
      </div>
      <div class="flex items-center gap-2.5">
        <button on:click={openTopupModal} class="btn-premium">
          {pocket.kind === 'gold' ? '+ Beli / Tambah Emas' : '+ Top-up Pocket'}
        </button>
        <button on:click={startEdit} class="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-semibold py-2.5 px-4 rounded-xl hover:bg-emerald-500/20 transition-all text-xs">Edit</button>
        <button on:click={handleDeletePocket} class="bg-rose-500/10 border border-rose-500/20 text-rose-400 font-semibold py-2.5 px-4 rounded-xl hover:bg-rose-500/20 transition-all text-xs">Hapus</button>
        <a href="/pockets" class="btn-secondary py-2.5 px-4">Kembali</a>
      </div>
    </div>

    <!-- Overview Cards -->
    <div class="grid grid-cols-1 sm:grid-cols-2 {isAssetPocket ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-5">
      <!-- Valuation -->
      <div class="card-premium">
        <span class="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
          {isAssetPocket ? 'Valuasi Pasar Saat Ini' : (pocket.kind === 'rekening' ? 'Saldo Rekening Pocket' : 'Saldo Kas Pocket')}
        </span>
        <h3 class="text-2xl font-extrabold font-heading mt-2 text-teal-400">{formatIdr(currentMarketValuation)}</h3>
      </div>

      <!-- Units / Asset Type -->
      {#if isAssetPocket}
        <div class="card-premium">
          <span class="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
            {pocket.kind === 'gold' ? 'Kuantitas Emas Dimiliki' : 'Unit Dimiliki'}
          </span>
          <h3 class="text-2xl font-extrabold font-heading mt-2 text-emerald-400">
            {pocket.totalUnits ? pocket.totalUnits.toFixed(4) : '0.0000'}
            <span class="text-xs font-medium text-zinc-500">{pocket.kind === 'gold' ? 'gr' : pocket.kind === 'stock' ? 'shares' : 'coins'}</span>
          </h3>
        </div>

        <div class="card-premium">
          <span class="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Total Modal Pembelian</span>
          <h3 class="text-2xl font-extrabold font-heading mt-2 text-zinc-200">{formatIdr(totalInvested)}</h3>
        </div>

        <div class="card-premium">
          <span class="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Keuntungan / Return</span>
          <h3 class="text-2xl font-extrabold font-heading mt-2 {unrealizedGain >= 0 ? 'text-emerald-400' : 'text-rose-400'}">
            {unrealizedGain >= 0 ? '+' : ''}{formatIdr(unrealizedGain)}
            <span class="text-xs font-semibold block sm:inline sm:ml-1">
              ({unrealizedGainPercent >= 0 ? '+' : ''}{unrealizedGainPercent.toFixed(2)}%)
            </span>
          </h3>
        </div>
      {:else}
        <div class="card-premium">
          <span class="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Jenis Pocket</span>
          <h3 class="text-2xl font-extrabold font-heading mt-2 text-zinc-200 capitalize">
            {pocket.kind === 'rekening' ? 'Rekening Bank' : 'Cash (Tunai)'}
          </h3>
        </div>

        <div class="card-premium">
          <span class="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Target Saldo</span>
          <h3 class="text-2xl font-extrabold font-heading mt-2 text-zinc-200">
            {pocket.targetAmount ? formatIdr(pocket.targetAmount) : 'Tanpa Target'}
          </h3>
        </div>
      {/if}
    </div>

    <!-- Chart & Details Grid -->
    <div class="grid grid-cols-1 {isAssetPocket ? 'lg:grid-cols-3' : ''} gap-6">
      <!-- SVG Area Chart -->
      <div class="{isAssetPocket ? 'lg:col-span-2' : ''} card-premium flex flex-col justify-between">
        <div class="flex items-center justify-between mb-3">
          <h3 class="text-base font-bold font-heading text-zinc-100">Grafik Saldo (14 Hari Terakhir)</h3>
          <!-- Top Right Legend -->
          <div class="flex items-center gap-2 text-xs text-zinc-300 font-medium">
            <span class="w-2.5 h-2.5 rounded-full bg-[#1e88e5] inline-block shadow-sm"></span>
            <span>Saldo</span>
          </div>
        </div>

        <div class="relative w-full bg-[#0d1117] rounded-2xl overflow-hidden border border-zinc-800/80 p-3 sm:p-4">
          {#if chartData.hasData}
            <div class="relative w-full">
              <svg
                bind:this={chartSvgElement}
                viewBox="0 0 700 240"
                role="img"
                aria-label="Grafik Pertumbuhan Saldo"
                class="w-full h-auto overflow-visible cursor-crosshair select-none"
                on:mousemove={handleChartMouseMove}
                on:mouseleave={handleChartMouseLeave}
              >
                <defs>
                  <linearGradient id="chartSkyGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.22" />
                    <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.01" />
                  </linearGradient>
                </defs>

                <!-- Horizontal Dashed Grid Lines & Y-Axis Labels -->
                {#each chartData.yTicks as yTick}
                  <line
                    x1={chartData.plotLeft}
                    y1={yTick.y}
                    x2={chartData.plotRight}
                    y2={yTick.y}
                    stroke="#27272a"
                    stroke-dasharray="4 4"
                    stroke-width="1"
                  />
                  <text
                    x={chartData.plotLeft - 10}
                    y={yTick.y + 4}
                    text-anchor="end"
                    class="fill-zinc-400 font-sans text-[11px]"
                  >
                    {yTick.label}
                  </text>
                {/each}

                <!-- X-Axis Bottom Date Labels -->
                {#each chartData.xTicks as xTick}
                  <text
                    x={xTick.x}
                    y={chartData.plotBottom + 22}
                    text-anchor="middle"
                    class="fill-zinc-400 font-sans text-[11px]"
                  >
                    {xTick.dateLabel}
                  </text>
                {/each}

                <!-- Area Fill -->
                <path d={chartData.areaPathString} fill="url(#chartSkyGrad)" />

                <!-- Top Stroke Line -->
                <path
                  d={`M ${chartData.pathString}`}
                  fill="none"
                  stroke="#38bdf8"
                  stroke-width="2.5"
                  stroke-linejoin="round"
                  stroke-linecap="round"
                />

                <!-- Hover vertical dashed indicator line -->
                {#if hoveredPoint}
                  <line
                    x1={hoveredPoint.x}
                    y1={chartData.plotTop}
                    x2={hoveredPoint.x}
                    y2={chartData.plotBottom}
                    stroke="#94a3b8"
                    stroke-dasharray="3 3"
                    stroke-width="1.2"
                    opacity="0.85"
                  />
                  <circle
                    cx={hoveredPoint.x}
                    cy={hoveredPoint.y}
                    r="4.5"
                    fill="#1e88e5"
                    stroke="#ffffff"
                    stroke-width="2"
                  />
                {/if}
              </svg>

              <!-- Hover Tooltip matching reference screenshot -->
              {#if hoveredPoint}
                <div
                  class="absolute pointer-events-none top-2 transform -translate-x-1/2 bg-white text-zinc-900 shadow-2xl border border-zinc-200/90 rounded-xl px-4 py-2.5 min-w-[170px] transition-all duration-75 flex flex-col gap-1.5 z-30"
                  style="left: {Math.max(14, Math.min(86, (hoveredPoint.x / 700) * 100))}%;"
                >
                  <p class="font-bold text-xs text-zinc-900 leading-none">
                    {hoveredPoint.date.getDate()}/{hoveredPoint.date.getMonth() + 1}/{hoveredPoint.date.getFullYear()}
                  </p>
                  <div class="flex items-center justify-between gap-4 text-xs">
                    <div class="flex items-center gap-1.5">
                      <span class="w-2.5 h-2.5 rounded-full bg-[#1e88e5] inline-block flex-shrink-0"></span>
                      <span class="text-zinc-600 font-medium text-[11px]">Saldo</span>
                    </div>
                    <span class="font-bold text-xs text-zinc-900">
                      {formatCurrency(hoveredPoint.balance)}
                    </span>
                  </div>
                </div>
              {/if}
            </div>
          {:else}
            <div class="w-full h-56 flex flex-col items-center justify-center text-center p-4 space-y-2.5">
              <div class="w-10 h-10 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400 text-lg">
                📈
              </div>
              <div class="space-y-0.5">
                <p class="text-zinc-300 font-semibold text-xs">Belum Ada Riwayat Pertumbuhan</p>
                <p class="text-zinc-500 text-[11px] max-w-xs leading-relaxed">
                  Lakukan top-up atau catat transaksi pertama kali pada pocket ini.
                </p>
              </div>
              <button
                type="button"
                on:click={openTopupModal}
                class="btn-premium py-1.5 px-3.5 text-xs font-medium"
              >
                + Top-up Sekarang
              </button>
            </div>
          {/if}
        </div>
      </div>

      <!-- Details Card for non-cash pocket -->
      {#if isAssetPocket}
        <div class="card-premium h-fit space-y-4">
          <div class="flex items-center justify-between">
            <h3 class="text-base font-bold font-heading text-zinc-100">
              {pocket.kind === 'gold' ? 'Harga Emas Antam' : 'Detail Harga Aset'}
            </h3>
            <button
              type="button"
              on:click={handleSyncPrice}
              disabled={isSyncingPrice}
              class="text-xs text-teal-400 hover:text-teal-300 flex items-center gap-1.5 font-medium disabled:opacity-50 transition-colors"
            >
              {#if isSyncingPrice}
                <span class="inline-block animate-spin">⏳</span> Sinkronkan...
              {:else}
                🔄 Refresh Harga
              {/if}
            </button>
          </div>
          
          <div class="space-y-3 divide-y divide-zinc-800/80">
            <div class="pt-2 flex justify-between text-xs">
              <span class="text-zinc-400">Sumber / Ticker</span>
              <span class="font-medium text-zinc-200">{pocket.assetTicker || (pocket.kind === 'gold' ? 'Aneka Logam' : '-')}</span>
            </div>
            <div class="pt-3 flex justify-between text-xs">
              <span class="text-zinc-400">Harga per {pocket.kind === 'gold' ? 'Gram' : 'Unit'}</span>
              <span class="font-bold text-emerald-400 text-sm">{pocket.lastPricePerUnit ? formatIdr(pocket.lastPricePerUnit) : 'Belum Tersinkron'}</span>
            </div>
            <div class="pt-3 flex justify-between text-xs">
              <span class="text-zinc-400">Terakhir Disinkron</span>
              <span class="font-medium text-zinc-300">{pocket.lastPriceUpdatedAt ? new Date(pocket.lastPriceUpdatedAt).toLocaleString('id-ID') : 'Belum Pernah'}</span>
            </div>
          </div>
        </div>
      {/if}
    </div>

    <!-- Historical Logs Table -->
    <div class="space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-bold font-heading text-zinc-100">Riwayat Transaksi Pocket</h3>
        <span class="text-xs text-zinc-400 font-medium">{entries.length} catatan</span>
      </div>
      <div class="bg-[#12161f]/80 border border-zinc-800/80 rounded-2xl overflow-hidden divide-y divide-zinc-800/70 shadow-sm">
        {#each entries as entry}
          {@const isPositive = (entry.amountIdr ?? (entry.type === 'expense' ? -entry.amount : entry.amount)) >= 0}
          <div
            class="p-4 flex flex-col md:flex-row md:items-center justify-between hover:bg-zinc-800/40 cursor-pointer transition-all duration-200 gap-2"
            on:click={() => { selectedDetailTx = entry; showDetailModal = true; }}
            role="button"
            tabindex="0"
            on:keydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { selectedDetailTx = entry; showDetailModal = true; } }}
          >
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl flex items-center justify-center text-lg border {isPositive ? 'bg-teal-500/10 border-teal-500/20 text-teal-400' : 'bg-rose-500/10 border-rose-500/20 text-rose-400'}">
                {#if entry.type === 'income'}
                  💰
                {:else if entry.type === 'saving'}
                  {pocket.kind === 'gold' ? '🪙' : '🏦'}
                {:else}
                  🛒
                {/if}
              </div>
              <div>
                <p class="font-semibold text-zinc-200 text-sm">{entry.note || (entry.type === 'saving' ? (pocket.kind === 'gold' ? 'Beli Emas' : 'Topup Pocket') : entry.category || 'Transaksi')}</p>
                <div class="flex items-center gap-2 mt-0.5 text-xs text-zinc-500">
                  <span>{new Date(entry.date).toLocaleString('id-ID')}</span>
                  {#if entry.category}
                    <span>•</span>
                    <span class="text-emerald-400/90 font-medium">{entry.category}</span>
                  {/if}
                  {#if entry.paymentMethod?.name}
                    <span>•</span>
                    <span class="text-zinc-400">{entry.paymentMethod.icon || '💳'} {entry.paymentMethod.name}</span>
                  {/if}
                </div>
              </div>
            </div>
            <div class="flex items-center justify-between md:justify-end gap-8 text-right">
              {#if pocket.kind !== 'cash' && entry.units}
                <div>
                  <span class="text-[11px] text-zinc-400 block">Unit {pocket.kind === 'gold' ? '(Gram)' : ''}</span>
                  <span class="font-medium text-zinc-300 text-sm">+{entry.units.toFixed(4)} {pocket.kind === 'gold' ? 'gr' : ''}</span>
                </div>
              {/if}
              <div>
                <span class="text-[11px] text-zinc-400 block capitalize">{entry.type === 'expense' ? 'Pengeluaran' : entry.type === 'income' ? 'Pemasukan' : 'Tabungan/Beli'}</span>
                <span class="font-bold text-sm {isPositive ? 'text-teal-400' : 'text-rose-400'}">
                  {isPositive ? '+' : ''}{formatIdr(entry.amountIdr ?? (entry.type === 'expense' ? -entry.amount : entry.amount))}
                </span>
              </div>
            </div>
          </div>
        {/each}
        {#if entries.length === 0}
          <div class="p-10 text-center text-zinc-500 text-sm">Belum ada riwayat transaksi pada pocket ini.</div>
        {/if}
      </div>
    </div>
  </div>

  <!-- Transaction Detail & Edit Modal -->
  <TransactionDetailModal
    tx={selectedDetailTx}
    isOpen={showDetailModal}
    categories={data.categories || []}
    pockets={data.pockets || []}
    labels={data.labels || []}
    paymentMethods={data.paymentMethods || []}
    on:close={() => { showDetailModal = false; selectedDetailTx = null; }}
    on:updated={async () => { showDetailModal = false; await invalidateAll(); }}
    on:deleted={async () => { showDetailModal = false; await invalidateAll(); }}
  />

  <!-- Top-up / Buy Asset Modal overlay -->
  {#if showModal}
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/85 backdrop-blur-md p-4">
      <div class="bg-[#12161f] border border-zinc-800 w-full max-w-lg rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
        <div class="flex items-center justify-between">
          <h3 class="text-xl font-bold font-heading text-zinc-100 flex items-center gap-2">
            <span>{pocket.kind === 'gold' ? '🪙' : (pocket.kind === 'rekening' ? '🏦' : '💵')}</span>
            <span>{pocket.kind === 'gold' ? 'Beli / Tambah Emas' : (pocket.kind === 'rekening' ? 'Top-up Rekening Bank' : (pocket.kind === 'cash' ? 'Top-up Tabungan Tunai' : 'Beli / Tambah Aset'))}</span>
          </h3>
          <button type="button" on:click={() => showModal = false} class="text-zinc-500 hover:text-zinc-300 text-lg">✕</button>
        </div>

        <form on:submit|preventDefault={handleTopup} class="space-y-4">
          <!-- Tanggal & Jam Transaksi -->
          <div>
            <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="topup-date">Tanggal & Jam Transaksi</label>
            <input
              id="topup-date"
              type="datetime-local"
              required
              bind:value={topupDate}
              on:click={(e) => { const el = /** @type {HTMLInputElement} */ (e.currentTarget); if (el.showPicker) el.showPicker(); }}
              class="input-fintech w-full cursor-pointer text-sm font-medium"
            />
            <span class="text-[10px] text-zinc-500 mt-1 block">Bisa pilih tanggal dan jam pembelian lampau dari kalender jika membeli di masa lalu</span>
          </div>

          {#if isAssetPocket}
            <!-- Mode Toggle -->
            <div class="flex items-center gap-2 bg-zinc-900/90 p-1.5 rounded-xl border border-zinc-800">
              <button
                type="button"
                on:click={() => { topupMode = 'units'; handleUnitsChange(); }}
                class="flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-all {topupMode === 'units' ? 'bg-emerald-500 text-zinc-950 shadow-md' : 'text-zinc-400 hover:text-zinc-200'}"
              >
                Input dalam {pocket.kind === 'gold' ? 'Gram (gr)' : 'Unit'}
              </button>
              <button
                type="button"
                on:click={() => { topupMode = 'amount'; handleAmountChange(); }}
                class="flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-all {topupMode === 'amount' ? 'bg-emerald-500 text-zinc-950 shadow-md' : 'text-zinc-400 hover:text-zinc-200'}"
              >
                Input dalam Rupiah (Rp)
              </button>
            </div>

            <!-- Gram & Price grid -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="topup-units">
                  Jumlah {pocket.kind === 'gold' ? 'Gram (gr)' : 'Unit'}
                </label>
                <input
                  id="topup-units"
                  type="number"
                  step="0.0001"
                  required
                  bind:value={topupUnits}
                  on:input={handleUnitsChange}
                  placeholder="1.0"
                  class="input-fintech w-full"
                />
              </div>

              <div>
                <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="topup-price">
                  Harga Beli per {pocket.kind === 'gold' ? 'Gram' : 'Unit'} (Rp)
                </label>
                <input
                  id="topup-price"
                  type="number"
                  required
                  bind:value={topupPricePerUnit}
                  on:input={handlePriceChange}
                  placeholder={String(pocket.lastPricePerUnit || 2725000)}
                  class="input-fintech w-full"
                />
                <span class="text-[10px] text-zinc-500 mt-1 block">
                  Harga pasar: {pocket.lastPricePerUnit ? formatIdr(pocket.lastPricePerUnit) : 'Rp 2.725.000'} (dapat diedit)
                </span>
              </div>
            </div>

            <!-- Total Amount Calculation -->
            <div>
              <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="topup-amount">
                Total Pembayaran / Modal Keluar (IDR)
              </label>
              <input
                id="topup-amount"
                type="number"
                required
                bind:value={topupAmount}
                on:input={handleAmountChange}
                placeholder="2725000"
                class="input-fintech w-full font-bold text-teal-400"
              />
            </div>
          {:else}
            <div>
              <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="topup-amount">Jumlah Top-up (IDR)</label>
              <input id="topup-amount" type="number" required bind:value={topupAmount} placeholder="500000" class="input-fintech w-full" />
            </div>
          {/if}

          <!-- Metode Pembayaran -->
          <div>
            <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="topup-pm">Metode Pembayaran</label>
            <select id="topup-pm" bind:value={topupPaymentMethodId} required class="input-fintech w-full">
              {#each paymentMethods as pm}
                <option value={pm._id}>{pm.icon || '💳'} {pm.name}</option>
              {/each}
            </select>
          </div>

          <!-- Catatan -->
          <div>
            <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="topup-note">Catatan</label>
            <input id="topup-note" type="text" bind:value={topupNote} placeholder={pocket.kind === 'gold' ? 'Beli emas di Antam / Pegadaian' : 'Topup tabungan'} class="input-fintech w-full" />
          </div>

          <div class="flex items-center gap-4 pt-4">
            <button type="submit" class="flex-1 btn-premium">Simpan Pembelian</button>
            <button type="button" on:click={() => showModal = false} class="btn-secondary flex-1">Batal</button>
          </div>
        </form>
      </div>
    </div>
  {/if}

  {#if showEditModal}
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/85 backdrop-blur-md p-4">
      <div class="bg-[#12161f] border border-zinc-800 w-full max-w-lg rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
        <h3 class="text-xl font-bold font-heading text-zinc-100">Edit Pocket</h3>
        <form on:submit|preventDefault={handleUpdate} class="space-y-4">
          <div>
            <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="edit-name">Nama Pocket</label>
            <input id="edit-name" type="text" required bind:value={editData.name} class="input-fintech w-full" />
          </div>

          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="edit-kind">Kind (Aset)</label>
              <select id="edit-kind" bind:value={editData.kind} class="input-fintech w-full">
                <option value="cash">Cash / Tunai (IDR)</option>
                <option value="rekening">Rekening Bank (IDR)</option>
                <option value="gold">Gold (Emas)</option>
                <option value="stock">Stock (Saham)</option>
                <option value="crypto">Crypto</option>
              </select>
            </div>

            <div>
              <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="edit-target">Target Saldo (Optional)</label>
              <input id="edit-target" type="number" bind:value={editData.targetAmount} class="input-fintech w-full" />
            </div>
          </div>

          <div class="grid grid-cols-3 gap-4">
            <div>
              <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="edit-icon">Icon (Emoji)</label>
              <input id="edit-icon" type="text" bind:value={editData.icon} class="input-fintech w-full text-center" />
            </div>
            <div class="col-span-2">
              <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="edit-color">Color Hex</label>
              <input id="edit-color" type="color" bind:value={editData.color} class="w-full bg-zinc-950 border border-zinc-800 h-11 rounded-xl cursor-pointer p-1" />
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="edit-desc">Deskripsi</label>
            <textarea id="edit-desc" bind:value={editData.description} class="input-fintech w-full h-20"></textarea>
          </div>

          <div class="flex items-center gap-2">
            <input id="edit-default" type="checkbox" bind:checked={editData.isDefault} class="w-4 h-4 accent-emerald-500 cursor-pointer" />
            <label for="edit-default" class="text-xs font-semibold text-zinc-400 uppercase tracking-wider cursor-pointer">Set sebagai Pocket Default</label>
          </div>

          <div class="flex items-center gap-4 pt-4">
            <button type="submit" class="flex-1 btn-premium">Simpan</button>
            <button type="button" on:click={() => showEditModal = false} class="btn-secondary flex-1">Batal</button>
          </div>
        </form>
      </div>
    </div>
  {/if}
{/if}
