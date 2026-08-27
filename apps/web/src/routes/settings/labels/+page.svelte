<script>
  import { apiFetch } from '$lib/api.js';
  import { invalidateAll } from '$app/navigation';

  export let data;

  let labelName = '';
  let labelColor = '#10b981';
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
      labelColor = '#10b981';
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
    <h1 class="text-2xl font-bold font-heading text-zinc-100">🏷️ Manajemen Label</h1>
    <a href="/settings" class="text-xs text-zinc-400 hover:text-zinc-200">← Kembali ke Settings</a>
  </div>

  <div class="card-premium p-6 space-y-4">
    <h3 class="font-semibold text-zinc-200 text-sm">{editingLabelId ? 'Edit Label' : 'Tambah Label Baru'}</h3>
    <form on:submit|preventDefault={handleSave} class="space-y-4">
      <div class="grid grid-cols-3 gap-4">
        <div class="col-span-2">
          <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="label-name">Nama Label</label>
          <input id="label-name" type="text" required bind:value={labelName} placeholder="Makanan Sehat" class="input-fintech w-full" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2" for="label-color">Warna</label>
          <input id="label-color" type="color" bind:value={labelColor} class="w-full bg-zinc-950 border border-zinc-800 h-11 rounded-xl cursor-pointer p-1" />
        </div>
      </div>
      <div class="flex gap-2">
        <button type="submit" class="btn-premium px-6 py-2.5 text-sm">{editingLabelId ? 'Simpan Perubahan' : 'Tambah Label'}</button>
        {#if editingLabelId}
          <button type="button" on:click={() => { editingLabelId = null; labelName = ''; labelColor = '#10b981'; }} class="btn-secondary px-6 py-2.5 text-sm">Batal</button>
        {/if}
      </div>
    </form>
  </div>

  <div class="bg-[#12161f]/80 border border-zinc-800/80 rounded-2xl overflow-hidden divide-y divide-zinc-800/70">
    {#each data.labels as label}
      <div class="p-4 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <span class="w-4 h-4 rounded-full border border-zinc-950" style="background-color: {label.color}"></span>
          <span class="font-medium text-zinc-200 text-sm">{label.name}</span>
        </div>
        <div class="flex items-center gap-2">
          <button on:click={() => startEdit(label)} class="text-xs text-emerald-400 hover:text-emerald-300 font-medium">Edit</button>
          <span class="text-zinc-700">|</span>
          <button on:click={() => handleDelete(label._id)} class="text-xs text-rose-400 hover:text-rose-300 font-medium">Hapus</button>
        </div>
      </div>
    {/each}
    {#if data.labels.length === 0}
      <div class="p-8 text-center text-zinc-500 text-sm">Belum ada label. Tambahkan yang baru di atas.</div>
    {/if}
  </div>
</div>
