<script>
  import { apiFetch } from '$lib/api.js';
  import { invalidateAll } from '$app/navigation';

  export let data;

  let pmName = '';
  let pmIsDefault = false;
  let editingPmId = null;

  async function handleSave() {
    if (!pmName) return;
    try {
      if (editingPmId) {
        await apiFetch(`/api/payment-methods/${editingPmId}`, {
          method: 'PUT',
          body: JSON.stringify({ name: pmName, isDefault: pmIsDefault })
        });
        editingPmId = null;
      } else {
        await apiFetch('/api/payment-methods', {
          method: 'POST',
          body: JSON.stringify({ name: pmName, isDefault: pmIsDefault })
        });
      }
      pmName = '';
      pmIsDefault = false;
      await invalidateAll();
    } catch (e) {
      alert(e.message);
    }
  }

  async function handleDelete(id) {
    if (!confirm('Apakah anda yakin ingin menghapus metode pembayaran ini?')) return;
    try {
      await apiFetch(`/api/payment-methods/${id}`, { method: 'DELETE' });
      await invalidateAll();
    } catch (e) {
      alert(e.message);
    }
  }

  async function makeDefault(method) {
    try {
      await apiFetch(`/api/payment-methods/${method._id}`, {
        method: 'PUT',
        body: JSON.stringify({ ...method, isDefault: true })
      });
      await invalidateAll();
    } catch (e) {
      alert(e.message);
    }
  }

  function startEdit(pm) {
    editingPmId = pm._id;
    pmName = pm.name;
    pmIsDefault = pm.isDefault;
  }
</script>

<div class="max-w-xl mx-auto mt-8 space-y-6">
  <div class="flex items-center justify-between">
    <h1 class="text-2xl font-bold font-heading text-slate-100">💳 Metode Pembayaran</h1>
    <a href="/settings" class="text-xs text-slate-400 hover:text-slate-200">← Kembali ke Settings</a>
  </div>

  <div class="card-premium p-6 space-y-4">
    <h3 class="font-semibold text-slate-200">{editingPmId ? 'Edit Metode Pembayaran' : 'Tambah Metode Baru'}</h3>
    <form on:submit|preventDefault={handleSave} class="space-y-4">
      <div>
        <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="pm-name">Nama Metode</label>
        <input id="pm-name" type="text" required bind:value={pmName} placeholder="QRIS Mandiri" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 focus:outline-none focus:border-indigo-500 text-sm" />
      </div>
      <div class="flex items-center gap-2">
        <input id="pm-default" type="checkbox" bind:checked={pmIsDefault} class="w-4 h-4 accent-indigo-500 cursor-pointer" />
        <label for="pm-default" class="text-xs font-semibold text-slate-400 uppercase tracking-wider cursor-pointer">Set sebagai Default</label>
      </div>
      <div class="flex gap-2">
        <button type="submit" class="btn-premium px-6 py-2.5 text-sm">{editingPmId ? 'Simpan' : 'Tambah'}</button>
        {#if editingPmId}
          <button type="button" on:click={() => { editingPmId = null; pmName = ''; pmIsDefault = false; }} class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-6 py-2.5 rounded-xl text-sm">Batal</button>
        {/if}
      </div>
    </form>
  </div>

  <div class="bg-slate-900/40 border border-slate-800/80 rounded-2xl overflow-hidden divide-y divide-slate-800/80">
    {#each data.paymentMethods as pm}
      <div class="p-4 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <span class="font-medium text-slate-200">{pm.name}</span>
          {#if pm.isDefault}
            <span class="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">DEFAULT</span>
          {/if}
        </div>
        <div class="flex items-center gap-3">
          {#if !pm.isDefault}
            <button on:click={() => makeDefault(pm)} class="text-xs text-slate-400 hover:text-slate-250">Set Default</button>
          {/if}
          <button on:click={() => startEdit(pm)} class="text-xs text-indigo-400 hover:underline">Edit</button>
          <button on:click={() => handleDelete(pm._id)} class="text-xs text-rose-500 hover:underline">Hapus</button>
        </div>
      </div>
    {/each}
    {#if data.paymentMethods.length === 0}
      <div class="p-8 text-center text-slate-500">Belum ada metode pembayaran. Tambahkan yang baru di atas.</div>
    {/if}
  </div>
</div>
