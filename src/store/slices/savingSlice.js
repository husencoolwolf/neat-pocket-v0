import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';

const api = (url, opts) =>
  fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opts })
    .then(async r => { const d = await r.json(); if (!r.ok) throw d; return d; });

export const fetchSavings = createAsyncThunk('savings/fetchAll', async (_, { rejectWithValue }) => {
  try { return await api('/api/savings'); } catch (e) { return rejectWithValue(e); }
});

export const createSaving = createAsyncThunk('savings/create', async (data, { rejectWithValue }) => {
  try { return await api('/api/savings', { method: 'POST', body: JSON.stringify(data) }); }
  catch (e) { return rejectWithValue(e); }
});

export const updateSaving = createAsyncThunk('savings/update', async ({ id, data }, { rejectWithValue }) => {
  try { return await api(`/api/savings/${id}`, { method: 'PUT', body: JSON.stringify(data) }); }
  catch (e) { return rejectWithValue(e); }
});

export const deleteSaving = createAsyncThunk('savings/delete', async (id, { rejectWithValue }) => {
  try { await api(`/api/savings/${id}`, { method: 'DELETE' }); return id; }
  catch (e) { return rejectWithValue(e); }
});

export const addDeposit = createAsyncThunk('savings/deposit', async ({ id, amount, note, date }, { rejectWithValue }) => {
  try { return await api(`/api/savings/${id}/deposit`, { method: 'POST', body: JSON.stringify({ amount, note, date }) }); }
  catch (e) { return rejectWithValue(e); }
});

const savingSlice = createSlice({
  name: 'savings',
  initialState: { savings: [], loading: false, error: null },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchSavings.pending, s => { s.loading = true; s.error = null; })
      .addCase(fetchSavings.fulfilled, (s, a) => { s.loading = false; s.savings = a.payload; })
      .addCase(fetchSavings.rejected, (s, a) => { s.loading = false; s.error = a.payload; });

    builder.addCase(createSaving.fulfilled, (s, a) => { s.savings.push(a.payload); });

    builder.addCase(updateSaving.fulfilled, (s, a) => {
      const idx = s.savings.findIndex(x => x._id === a.payload._id);
      if (idx !== -1) s.savings[idx] = a.payload;
    });

    builder.addCase(deleteSaving.fulfilled, (s, a) => {
      s.savings = s.savings.filter(x => x._id !== a.payload);
    });

    // deposit returns the updated saving document
    builder.addCase(addDeposit.fulfilled, (s, a) => {
      const idx = s.savings.findIndex(x => x._id === a.payload._id);
      if (idx !== -1) s.savings[idx] = a.payload;
      else s.savings.push(a.payload);
    });
  },
});

export default savingSlice.reducer;
