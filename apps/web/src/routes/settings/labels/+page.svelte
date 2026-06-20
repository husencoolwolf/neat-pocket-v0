<script>
  import { apiFetch } from '$lib/api.js';
  import { invalidateAll } from '$app/navigation';

  export let data;

  let labelName = '';
  let labelColor = '#6366f1';
  let editingLabelId = null;

  async function handleSave() {
    if (!labelName) return;
    try {
      if (editingLabelId) {
        await apiFetch(`/api/labels/${editingLabelId}`, {
          method: 'PUT',
          body: JSON.stringify({ name: labelName, color: labelColor })
        });
        editingLabelId = null;
      } else {
        await apiFetch('/api/labels', {
          method: 'POST',
          body: JSON.stringify({ name: labelName, color: labelColor })
        });
      }
      labelName = '';
      labelColor = '#6366f1';
      await invalidateAll();
    } catch (e) {
      alert(e.message);
    }
  }

  async function handleDelete(id) {
    if (!confirm('Apakah anda yakin ingin menghapus label ini?')) return;
    try {
      await apiFetch(`/api/labels/${id}`, { method: 'DELETE' });
      await invalidateAll();
    } catch (e) {
      alert(e.message);
    }
  }

  function startEdit(label) {
    editingLabelId = label._id;
    labelName = label.name;
    labelColor = label.color;
  }
</script>

<div class="max-w-xl mx-auto mt-8 space-y-6">
  <div class="flex items-center justify-between">
    <h1 class="text-2xl font-bold font-heading text-slate-100">🏷️ Manajemen Label</h1>
    <a href="/settings" class="text-xs text-slate-400 hover:text-slate-200">← Kembali ke Settings</a>
  </div>

  <div class="card-premium p-6 space-y-4">
    <h3 class="font-semibold text-slate-200">{editingLabelId ? 'Edit Label' : 'Tambah Label Baru'}</h3>
    <form on:submit|preventDefault={handleSave} class="space-y-4">
      <div class="grid grid-cols-3 gap-4">
        <div class="col-span-2">
          <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="label-name">Nama Label</label>
          <input id="label-name" type="text" required bind:value={labelName} placeholder="Makanan Sehat" class="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-100 focus:outline-none focus:border-indigo-500 text-sm" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2" for="label-color">Warna</label>
          <input id="label-color" type="color" bind:value={labelColor} class="w-full bg-slate-950 border border-slate-800 h-11 rounded-xl cursor-pointer" />
        </div>
      </div>
      <div class="flex gap-2">
        <button type="submit" class="btn-premium px-6 py-2.5 text-sm">{editingLabelId ? 'Simpan Perubahan' : 'Tambah Label'}</button>
        {#if editingLabelId}
          <button type="button" on:click={() => { editingLabelId = null; labelName = ''; labelColor = '#6366f1'; }} class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-6 py-2.5 rounded-xl text-sm">Batal</button>
        {/if}
      </div>
    </form>
  </div>

  <div class="bg-slate-900/40 border border-slate-800/80 rounded-2xl overflow-hidden divide-y divide-slate-800/80">
    {#each data.labels as label}
      <div class="p-4 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <span class="w-4 h-4 rounded-full border border-slate-950" style="background-color: {label.color}"></span>
          <span class="font-medium text-slate-200">{label.name}</span>
        </div>
        <div class="flex items-center gap-2">
          <button on:click={() => startEdit(label)} class="text-xs text-indigo-400 hover:underline">Edit</button>
          <button on:click={() => handleDelete(label._id)} class="text-xs text-rose-500 hover:underline">Hapus</button>
        </div>
      </div>
    {/each}
    {#if data.labels.length === 0}
      <div class="p-8 text-center text-slate-500">Belum ada label. Tambahkan yang baru di atas.</div>
    {/if}
  </div>
</div>
