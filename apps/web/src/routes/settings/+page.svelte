<script>
  import { enhance } from '$app/forms';
  import { onMount, onDestroy } from 'svelte';
  import { invalidateAll } from '$app/navigation';
  
  export let form;
  export let data;

  let forceChange = false;
  let phone = form?.phone || data.user?.phone || '';
  let pollInterval;
  let originalPhone = data.user?.phone || '';

  // Accordion collapsed state - default is closed (false) to prevent accidental clicks
  let isWaExpanded = false;

  $: step = data.user?.waVerified && !forceChange ? 'complete' : (form?.step || 'link');

  $: if (form?.verified) {
    forceChange = false;
  }

  $: if (data.user?.waVerified && data.user?.phone !== originalPhone) {
    forceChange = false;
  }

  // Auto-expand accordion when user is in the middle of linking/verifying or when an error occurs
  $: if (form?.error || form?.step === 'verify' || forceChange) {
    isWaExpanded = true;
  }

  function handleUbahNomor() {
    originalPhone = data.user?.phone || '';
    forceChange = true;
    form = null;
    phone = '';
    isWaExpanded = true;
  }

  onMount(() => {
    // Poll profile details to auto-transition the UI once user completes WhatsApp 1-click verification
    pollInterval = setInterval(() => {
      if (step === 'verify') {
        invalidateAll();
      }
    }, 3000);
  });

  onDestroy(() => {
    if (pollInterval) clearInterval(pollInterval);
  });
</script>

<div class="max-w-md mx-auto mt-8 space-y-6">
  <!-- Settings Quick Navigation Links -->
  <div class="card-premium p-4 flex justify-around text-xs font-semibold">
    <a href="/settings/labels" class="text-emerald-400 hover:text-emerald-300 transition-colors flex items-center gap-1">🏷️ Kelola Label</a>
    <span class="text-zinc-700">|</span>
    <a href="/settings/payment-methods" class="text-teal-400 hover:text-teal-300 transition-colors flex items-center gap-1">💳 Kelola Payment Methods</a>
  </div>

  <!-- Expandable WhatsApp Integration Card -->
  <div class="card-premium transition-all duration-200">
    <!-- Accordion Trigger Header -->
    <button
      type="button"
      on:click={() => (isWaExpanded = !isWaExpanded)}
      class="w-full flex items-center justify-between text-left cursor-pointer group"
      aria-expanded={isWaExpanded}
    >
      <div class="space-y-1">
        <h2 class="text-lg font-bold font-heading text-zinc-100 flex items-center gap-2">
          <span class="text-emerald-400">💬</span> WhatsApp Integration
          {#if data.user?.waVerified}
            <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
              ● Terhubung
            </span>
          {:else}
            <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 border border-zinc-700">
              ○ Belum Terhubung
            </span>
          {/if}
        </h2>
        <p class="text-zinc-400 text-xs">
          {#if data.user?.waVerified}
            {data.user?.phone || 'Nomor terhubung'} • Klik untuk kelola
          {:else}
            Hubungkan akun untuk pencatatan instan via WhatsApp
          {/if}
        </p>
      </div>

      <div class="p-2 rounded-xl text-zinc-400 group-hover:text-zinc-200 group-hover:bg-zinc-800/60 transition-all text-xs flex items-center gap-1.5 flex-shrink-0">
        <span class="text-[11px] font-medium text-zinc-500">{isWaExpanded ? 'Tutup' : 'Buka'}</span>
        <span class="text-xs transition-transform duration-200 {isWaExpanded ? 'rotate-180' : ''}">▼</span>
      </div>
    </button>

    <!-- Accordion Expandable Content -->
    {#if isWaExpanded}
      <div class="pt-6 mt-4 border-t border-zinc-800/80 space-y-6 animate-scale-in">
        {#if step === 'link'}
          <form method="POST" action="?/link" use:enhance class="space-y-4">
            <div class="space-y-2">
              <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider" for="phone">
                Nomor WhatsApp
              </label>
              <div class="relative">
                <span class="absolute left-4 top-3 text-zinc-500 text-sm font-medium">🇮🇩</span>
                <input 
                  id="phone" 
                  name="phone" 
                  type="text" 
                  placeholder="08123456789" 
                  bind:value={phone} 
                  required 
                  class="input-fintech w-full pl-12" 
                />
              </div>
              <p class="text-xs text-zinc-500">
                Gunakan format lokal (contoh: 08123456789) atau format internasional (+628123456789).
              </p>
            </div>

            {#if form?.error}
              <div class="bg-rose-500/10 border border-rose-500/20 text-rose-400 px-4 py-2 rounded-xl text-xs">
                ⚠️ {form.error}
              </div>
            {/if}

            <button type="submit" class="w-full btn-premium py-3 font-semibold tracking-wide">
              Kirim Kode OTP
            </button>
            {#if data.user?.waVerified}
              <button 
                type="button" 
                on:click={() => { forceChange = false; form = null; }} 
                class="w-full text-center py-2 text-xs text-zinc-500 hover:text-rose-400 transition-colors font-medium mt-1"
              >
                Batal & Kembali
              </button>
            {/if}
          </form>
        {:else if step === 'verify'}
          <div class="space-y-6 text-center py-2">
            <div class="w-14 h-14 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl flex items-center justify-center mx-auto text-2xl shadow-inner shadow-emerald-500/20">
              🔑
            </div>

            <div class="space-y-2">
              <h4 class="font-bold text-base text-zinc-100 font-heading">Verifikasi WhatsApp Anda</h4>
              <p class="text-xs text-zinc-400 leading-relaxed max-w-sm mx-auto">
                Kami telah membuat kode verifikasi khusus untuk nomor Anda <span class="font-semibold text-emerald-400">{form?.phone || phone}</span>. Silakan klik tombol di bawah ini untuk mengirim pesan verifikasi otomatis via WhatsApp.
              </p>
            </div>

            <!-- Prefilled 1-Click Verification Button -->
            {#if data.user?.botPhone}
              <a 
                href="https://wa.me/{data.user.botPhone}?text=.verify%20{form?.otp || ''}" 
                target="_blank" 
                class="w-full text-center py-3 rounded-xl font-bold bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-zinc-950 transition-all shadow-lg shadow-emerald-950/20 text-xs block tracking-wide"
              >
                🚀 Kirim Verifikasi via WhatsApp
              </a>
            {/if}

            <!-- Manual text instruction fallback -->
            <div class="bg-zinc-950/80 border border-zinc-800 rounded-xl p-4 text-xs text-left space-y-1.5 text-zinc-400">
              <span class="font-semibold text-zinc-300">Atau kirim pesan manual ke Bot:</span>
              <p class="font-mono text-emerald-400 bg-zinc-900 p-2.5 rounded-lg text-center font-bold text-sm tracking-wide border border-zinc-800">
                .verify {form?.otp || ''}
              </p>
              <p class="text-[10px] text-zinc-500 mt-1 text-center">
                *Langkah ini wajib dilakukan agar bot dapat mendeteksi ID perangkat Anda dengan benar.
              </p>
            </div>

            <div class="flex justify-between items-center pt-2 border-t border-zinc-800/80">
              <button 
                type="button" 
                on:click={() => { form = null; }} 
                class="text-xs text-emerald-400 hover:text-emerald-300 font-medium"
              >
                ← Ubah Nomor
              </button>

              {#if data.user?.waVerified}
                <button 
                  type="button" 
                  on:click={() => { forceChange = false; form = null; }} 
                  class="text-xs text-zinc-500 hover:text-rose-400 font-medium transition-colors"
                >
                  Batal & Kembali
                </button>
              {/if}
            </div>
          </div>
        {:else if step === 'complete'}
          <div class="text-center py-2 space-y-6">
            <div class="w-16 h-16 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl flex items-center justify-center mx-auto shadow-inner shadow-emerald-500/20">
              <span class="text-emerald-400 text-3xl">✓</span>
            </div>
            
            <div class="space-y-1">
              <h4 class="font-bold text-lg text-zinc-100">WhatsApp Terhubung!</h4>
              <p class="text-zinc-400 text-xs">
                Nomor Anda: <span class="font-semibold text-emerald-400">{data.user?.phone || phone}</span>
              </p>
            </div>

            <div class="bg-amber-500/10 border border-amber-500/20 text-amber-300 p-4 rounded-xl text-xs space-y-2 text-left">
              <p class="font-semibold flex items-center gap-1.5 text-amber-200">
                <span>⚠️</span> Bot WhatsApp tidak merespon Anda?
              </p>
              <p class="text-zinc-400 leading-relaxed text-[11px]">
                WhatsApp sedang memigrasikan akun ke format ID baru (LID). Jika bot tidak membalas pesan Anda, silakan lakukan sinkronisasi ulang menggunakan tombol di bawah ini.
              </p>
              <form 
                method="POST" 
                action="?/resync" 
                use:enhance={() => {
                  return async ({ result, update }) => {
                    if (result.type === 'success') {
                      forceChange = true;
                      originalPhone = data.user?.phone || '';
                      isWaExpanded = true;
                    }
                    await update();
                  };
                }}
              >
                <button type="submit" class="w-full text-center py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold transition-colors text-xs mt-1 shadow-md">
                  🔄 Sinkronisasi Cepat via WA (1-Click)
                </button>
              </form>
            </div>

            <div class="bg-zinc-950/80 border border-zinc-800 rounded-xl p-4 text-left space-y-2.5">
              <h5 class="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">Cara Menggunakan:</h5>
              <ul class="text-xs text-zinc-400 space-y-2 list-disc list-inside">
                <li>Ketik <code class="text-emerald-400 font-mono">catat 50000 makan siang</code> untuk mencatat pengeluaran.</li>
                <li>Ketik <code class="text-emerald-400 font-mono">masuk 1000000 bonus project</code> untuk mencatat pemasukan.</li>
                <li>Ketik <code class="text-emerald-400 font-mono">tabung 250000 Darurat</code> untuk mengisi pocket.</li>
                <li>Kirim <span class="font-medium text-zinc-200">foto nota/struk belanja</span> untuk pencatatan otomatis via AI.</li>
                <li>Ketik <code class="text-emerald-400 font-mono">.help</code> untuk melihat daftar perintah lengkap.</li>
              </ul>
            </div>

            <div class="pt-3 border-t border-zinc-800/80">
              <button 
                type="button" 
                on:click={handleUbahNomor} 
                class="text-xs font-medium text-zinc-500 hover:text-rose-400 transition-colors"
              >
                Hubungkan Nomor Lain
              </button>
            </div>
          </div>
        {/if}
      </div>
    {/if}
  </div>
</div>
