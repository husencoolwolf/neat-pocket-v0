<script>
  import { enhance } from '$app/forms';
  export let form;
  export let data;

  let selectedCurrency = form?.defaultCurrency || data?.user?.defaultCurrency || 'IDR';
  let initialBalance = form?.initialBalance ?? 0;
  let isSubmitting = false;

  const currencyOptions = [
    { code: 'IDR', label: 'IDR - Indonesian Rupiah (Rp)', symbol: 'Rp' },
    { code: 'USD', label: 'USD - US Dollar ($)', symbol: '$' },
    { code: 'EUR', label: 'EUR - Euro (€)', symbol: '€' },
    { code: 'SGD', label: 'SGD - Singapore Dollar (S$)', symbol: 'S$' },
    { code: 'MYR', label: 'MYR - Malaysian Ringgit (RM)', symbol: 'RM' },
    { code: 'JPY', label: 'JPY - Japanese Yen (¥)', symbol: '¥' },
    { code: 'AUD', label: 'AUD - Australian Dollar (A$)', symbol: 'A$' },
    { code: 'GBP', label: 'GBP - British Pound (£)', symbol: '£' }
  ];
</script>

<div class="max-w-xl mx-auto mt-8 md:mt-16 px-4">
  <div class="card-premium space-y-6">
    <div class="text-center space-y-2">
      <div class="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-2xl mb-2">
        💼
      </div>
      <h1 class="text-2xl md:text-3xl font-bold font-heading text-zinc-100">Selamat Datang di NeatPocket</h1>
      <p class="text-zinc-400 text-xs md:text-sm max-w-md mx-auto">
        Mari siapkan preferensi mata uang dan saldo awal pocket tunai Anda untuk memulai pencatatan keuangan.
      </p>
    </div>

    {#if form?.error}
      <div class="bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs p-4 rounded-xl">
        {form.error}
      </div>
    {/if}

    <form method="POST" use:enhance={() => {
      isSubmitting = true;
      return async ({ update }) => {
        isSubmitting = false;
        await update();
      };
    }} class="space-y-6">
      
      <!-- Currency Selection -->
      <div class="space-y-2">
        <label for="currency-select" class="block text-xs font-semibold text-zinc-300 uppercase tracking-wider">
          1. Pilih Mata Uang Utama (Default Currency)
        </label>
        <p class="text-xs text-zinc-400">
          Mata uang ini akan digunakan sebagai standar perhitungan dan konsolidasi saldo di dashboard.
        </p>
        <select
          id="currency-select"
          name="defaultCurrency"
          bind:value={selectedCurrency}
          class="input-fintech w-full"
        >
          {#each currencyOptions as opt}
            <option value={opt.code}>{opt.label}</option>
          {/each}
        </select>
      </div>

      <!-- Initial Cash Balance -->
      <div class="space-y-2">
        <label for="initial-balance" class="block text-xs font-semibold text-zinc-300 uppercase tracking-wider">
          2. Saldo Awal Pocket "Uang Tunai"
        </label>
        <p class="text-xs text-zinc-400">
          Masukkan nominal uang tunai / kas fisik yang Anda miliki saat ini (dapat diisi 0 jika belum ada).
        </p>
        <div class="relative">
          <input
            id="initial-balance"
            name="initialBalance"
            type="number"
            min="0"
            step="any"
            required
            bind:value={initialBalance}
            class="input-fintech w-full"
            placeholder="0"
          />
        </div>
      </div>

      <!-- Pocket Info Note -->
      <div class="bg-teal-950/20 border border-teal-500/20 rounded-xl p-4 text-xs text-zinc-300 space-y-1">
        <div class="font-semibold text-teal-400 flex items-center gap-1.5">
          <span>ℹ️</span> Konsep Pocket
        </div>
        <p class="text-zinc-400 text-[11px] leading-relaxed">
          Pocket berfungsi sebagai wadah uang (seperti Uang Tunai, Bank BCA, Mandiri, dll). Anda dapat menambahkan pocket bank atau e-wallet lainnya kapan saja di halaman Pockets.
        </p>
      </div>

      <!-- Submit Button -->
      <button
        type="submit"
        disabled={isSubmitting}
        class="w-full btn-premium py-3.5 flex items-center justify-center gap-2 text-sm font-semibold disabled:opacity-50"
      >
        {#if isSubmitting}
          <span class="animate-spin text-lg">🔄</span> Menyimpan...
        {:else}
          <span>Mulai Menggunakan NeatPocket ➔</span>
        {/if}
      </button>
    </form>
  </div>
</div>
