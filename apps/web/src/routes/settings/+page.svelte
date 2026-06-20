<script>
  import { enhance } from '$app/forms';
  import { onMount, onDestroy } from 'svelte';
  import { invalidateAll } from '$app/navigation';
  
  export let form;
  export let data;

  let forceChange = false;
  let phone = form?.phone || data.user?.phone || '';
  let otp = '';
  let pollInterval;
  let originalPhone = data.user?.phone || '';

  $: step = data.user?.waVerified && !forceChange ? 'complete' : (form?.step || 'link');

  $: if (form?.verified) {
    forceChange = false;
  }

  $: if (data.user?.waVerified && data.user?.phone !== originalPhone) {
    forceChange = false;
  }

  function handleUbahNomor() {
    originalPhone = data.user?.phone || '';
    forceChange = true;
    form = null;
    phone = '';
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

<div class="max-w-md mx-auto mt-12 space-y-6">
  <div class="card-premium p-6 bg-gradient-to-br from-indigo-950/10 to-slate-900/40 border border-slate-900 rounded-2xl shadow-xl backdrop-blur-sm flex justify-around text-sm font-semibold">
    <a href="/settings/labels" class="text-indigo-400 hover:underline">🏷️ Kelola Label</a>
    <a href="/settings/payment-methods" class="text-indigo-400 hover:underline">💳 Kelola Payment Methods</a>
  </div>

  <div class="card-premium space-y-6 bg-gradient-to-br from-indigo-950/10 to-slate-900/40 border border-slate-900 p-8 rounded-2xl shadow-xl backdrop-blur-sm">
    <div class="space-y-2">
      <h2 class="text-2xl font-bold font-heading text-indigo-400 flex items-center gap-2">
        <span>💬</span> WhatsApp Integration
      </h2>
      <p class="text-slate-400 text-sm">
        Hubungkan akun Neat Pocket dengan WhatsApp Bot untuk kemudahan mencatat keuangan secara instan.
      </p>
    </div>

    {#if step === 'link'}
      <form method="POST" action="?/link" use:enhance class="space-y-4">
        <div class="space-y-2">
          <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider" for="phone">
            Nomor WhatsApp
          </label>
          <div class="relative">
            <span class="absolute left-4 top-3 text-slate-500 text-sm font-medium">🇮🇩</span>
            <input 
              id="phone" 
              name="phone" 
              type="text" 
              placeholder="08123456789" 
              bind:value={phone} 
              required 
              class="w-full bg-slate-950 border border-slate-800 rounded-xl pl-12 pr-4 py-3 text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-all text-sm" 
            />
          </div>
          <p class="text-xs text-slate-500">
            Gunakan format lokal (contoh: 08123456789) or format internasional (+628123456789).
          </p>
        </div>

        {#if form?.error}
          <div class="bg-rose-500/10 border border-rose-500/20 text-rose-400 px-4 py-2 rounded-xl text-xs">
            ⚠️ {form.error}
          </div>
        {/if}

        <button type="submit" class="w-full btn-premium py-3 rounded-xl font-medium tracking-wide">
          Kirim Kode OTP
        </button>
        {#if data.user?.waVerified}
          <button 
            type="button" 
            on:click={() => { forceChange = false; form = null; }} 
            class="w-full text-center py-2 text-xs text-slate-500 hover:text-rose-400 transition-colors font-medium mt-1"
          >
            Batal & Kembali
          </button>
        {/if}
      </form>
    {:else if step === 'verify'}
      <div class="space-y-6 text-center py-4">
        <div class="w-16 h-16 bg-indigo-500/10 border border-indigo-500/30 rounded-full flex items-center justify-center mx-auto shadow-inner text-2xl animate-pulse">
          🔑
        </div>

        <div class="space-y-2">
          <h4 class="font-bold text-lg text-slate-200 font-heading">Verifikasi WhatsApp Anda</h4>
          <p class="text-xs text-slate-400 leading-relaxed max-w-sm mx-auto">
            Kami telah membuat kode verifikasi khusus untuk nomor Anda <span class="font-semibold text-indigo-400">{form?.phone || phone}</span>. Silakan klik tombol di bawah ini untuk mengirim pesan verifikasi otomatis via WhatsApp.
          </p>
        </div>

        <!-- Prefilled 1-Click Verification Button -->
        {#if data.user?.botPhone}
          <a 
            href="https://wa.me/{data.user.botPhone}?text=.verify%20{form?.otp || ''}" 
            target="_blank" 
            class="w-full text-center py-3 rounded-xl font-bold bg-emerald-600 hover:bg-emerald-500 text-slate-950 transition-colors shadow-lg shadow-emerald-950/20 text-sm block tracking-wide"
          >
            🚀 Kirim Verifikasi via WhatsApp
          </a>
        {/if}

        <!-- Manual text instruction fallback -->
        <div class="bg-slate-950/60 border border-slate-900 rounded-xl p-4 text-xs text-left space-y-1.5 text-slate-400">
          <span class="font-semibold text-slate-300">Atau kirim pesan manual ke Bot:</span>
          <p class="font-mono text-indigo-400 bg-slate-950 p-2.5 rounded-lg text-center font-bold text-sm tracking-wide border border-slate-900">
            .verify {form?.otp || ''}
          </p>
          <p class="text-[10px] text-slate-500 mt-1 text-center">
            *Langkah ini wajib dilakukan agar bot dapat mendeteksi ID perangkat Anda dengan benar.
          </p>
        </div>

        <div class="flex justify-between items-center pt-2 border-t border-slate-900/60">
          <button 
            type="button" 
            on:click={() => { form = null; }} 
            class="text-xs text-indigo-400 hover:text-indigo-300 font-medium"
          >
            ← Ubah Nomor
          </button>

          {#if data.user?.waVerified}
            <button 
              type="button" 
              on:click={() => { forceChange = false; form = null; }} 
              class="text-xs text-slate-500 hover:text-rose-400 font-medium transition-colors"
            >
              Batal & Kembali
            </button>
          {/if}
        </div>
      </div>
    {:else if step === 'complete'}
      <div class="text-center py-4 space-y-6">
        <div class="w-20 h-20 bg-emerald-500/10 border border-emerald-500/30 rounded-full flex items-center justify-center mx-auto shadow-inner shadow-emerald-500/20 animate-pulse">
          <span class="text-emerald-400 text-4xl">✓</span>
        </div>
        
        <div class="space-y-2">
          <h4 class="font-bold text-xl text-slate-200">WhatsApp Terhubung!</h4>
          <p class="text-slate-400 text-sm">
            Nomor Anda: <span class="font-semibold text-indigo-400">{data.user?.phone || phone}</span>
          </p>
        </div>

        <div class="bg-amber-500/10 border border-amber-500/20 text-amber-400 p-4 rounded-xl text-xs space-y-2 text-left">
          <p class="font-semibold flex items-center gap-1.5">
            <span>⚠️</span> Bot WhatsApp tidak merespon Anda?
          </p>
          <p class="text-slate-400 leading-relaxed">
            WhatsApp sedang memigrasikan akun ke format ID baru (LID). Jika bot tidak membalas pesan Anda, silakan lakukan sinkronisasi ulang menggunakan tombol di bawah ini.
          </p>
          <form 
            method="POST" 
            action="?/resync" 
            use:enhance={() => {
              console.log('=== SVELTEKIT FORM SUBMITTING: resync ===');
              return async ({ result, update }) => {
                console.log('=== SVELTEKIT FORM RESPONSE RECEIVED: resync ===', result);
                if (result.type === 'success') {
                  console.log('[Resync] Success! Transitioning state.');
                  forceChange = true;
                  originalPhone = data.user?.phone || '';
                } else {
                  console.warn('[Resync] Non-success form response:', result.type);
                }
                await update();
              };
            }}
          >
            <button type="submit" class="w-full text-center py-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold transition-colors text-xs mt-1 shadow-md shadow-amber-950/20">
              🔄 Sinkronisasi Cepat via WA (1-Click)
            </button>
          </form>
        </div>

        <div class="bg-slate-900/60 border border-slate-800 rounded-xl p-4 text-left space-y-3">
          <h5 class="text-xs font-semibold text-indigo-300 uppercase tracking-wide">Cara Menggunakan:</h5>
          <ul class="text-xs text-slate-400 space-y-2 list-disc list-inside">
            <li>Ketik <code class="text-indigo-400 font-mono">catat 50000 makan siang</code> untuk mencatat pengeluaran.</li>
            <li>Ketik <code class="text-indigo-400 font-mono">masuk 1000000 bonus project</code> untuk mencatat pemasukan.</li>
            <li>Ketik <code class="text-indigo-400 font-mono">tabung 250000 Darurat</code> untuk mengisi pocket.</li>
            <li>Kirim <span class="font-medium text-slate-300">foto nota/struk belanja</span> untuk pencatatan otomatis via AI.</li>
            <li>Ketik <code class="text-indigo-400 font-mono">.help</code> untuk melihat daftar perintah lengkap.</li>
          </ul>
        </div>

        <div class="pt-4 border-t border-slate-900">
          <button 
            type="button" 
            on:click={handleUbahNomor} 
            class="text-xs font-medium text-slate-500 hover:text-rose-400 transition-colors"
          >
            Hubungkan Nomor Lain
          </button>
        </div>
      </div>
    {/if}
  </div>
</div>
