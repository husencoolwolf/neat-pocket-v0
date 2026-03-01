import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';

// ── Async Thunks ─────────────────────────────────────────────────────────────

export const fetchBudgets = createAsyncThunk('budgets/fetchAll', async (_, { rejectWithValue }) => {
  try {
    const res = await fetch('/api/budgets');
    if (!res.ok) return rejectWithValue(await res.json());
    return res.json();
  } catch (e) { return rejectWithValue(e.message); }
});

export const createBudget = createAsyncThunk('budgets/create', async (data, { rejectWithValue }) => {
  try {
    const res = await fetch('/api/budgets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) return rejectWithValue(await res.json());
    return res.json();
  } catch (e) { return rejectWithValue(e.message); }
});

export const updateBudget = createAsyncThunk('budgets/update', async ({ id, data }, { rejectWithValue }) => {
  try {
    const res = await fetch(`/api/budgets/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) return rejectWithValue(await res.json());
    return res.json();
  } catch (e) { return rejectWithValue(e.message); }
});

export const deleteBudget = createAsyncThunk('budgets/delete', async (id, { rejectWithValue }) => {
  try {
    const res = await fetch(`/api/budgets/${id}`, { method: 'DELETE' });
    if (!res.ok) return rejectWithValue(await res.json());
    return id;
  } catch (e) { return rejectWithValue(e.message); }
});

export const renewBudget = createAsyncThunk('budgets/renew', async (id, { rejectWithValue }) => {
  try {
    const res = await fetch(`/api/budgets/${id}/renew`, { method: 'POST' });
    if (!res.ok) return rejectWithValue(await res.json());
    return res.json(); // new budget
  } catch (e) { return rejectWithValue(e.message); }
});

export const transferBudget = createAsyncThunk('budgets/transfer', async ({ fromId, toId, amount }, { rejectWithValue }) => {
  try {
    const res = await fetch('/api/budgets/transfer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fromId, toId, amount }),
    });
    if (!res.ok) return rejectWithValue(await res.json());
    return res.json(); // { from, to }
  } catch (e) { return rejectWithValue(e.message); }
});

export const fetchNotifications = createAsyncThunk('budgets/fetchNotifications', async (_, { rejectWithValue }) => {
  try {
    const res = await fetch('/api/notifications');
    if (!res.ok) return rejectWithValue(await res.json());
    return res.json();
  } catch (e) { return rejectWithValue(e.message); }
});

// ── Slice ─────────────────────────────────────────────────────────────────────

const budgetSlice = createSlice({
  name: 'budgets',
  initialState: {
    budgets: [],
    notifications: [],
    loading: false,
    error: null,
  },
  reducers: {},
  extraReducers: (builder) => {
    // fetchBudgets
    builder
      .addCase(fetchBudgets.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(fetchBudgets.fulfilled, (state, action) => { state.loading = false; state.budgets = action.payload; })
      .addCase(fetchBudgets.rejected, (state, action) => { state.loading = false; state.error = action.payload; });

    // createBudget
    builder.addCase(createBudget.fulfilled, (state, action) => {
      state.budgets.push(action.payload);
    });

    // updateBudget
    builder.addCase(updateBudget.fulfilled, (state, action) => {
      const idx = state.budgets.findIndex(b => b._id === action.payload._id);
      if (idx !== -1) state.budgets[idx] = { ...state.budgets[idx], ...action.payload };
    });

    // deleteBudget
    builder.addCase(deleteBudget.fulfilled, (state, action) => {
      state.budgets = state.budgets.filter(b => b._id !== action.payload);
    });

    // renewBudget — add new budget, keep expired one in list (it will not appear in active view)
    builder.addCase(renewBudget.fulfilled, (state, action) => {
      state.budgets.push(action.payload);
      // Remove the notification for the renewed budget
      state.notifications = state.notifications.filter(n => String(n.budgetId) !== String(action.payload._id));
    });

    // transferBudget — update both budgets in state
    builder.addCase(transferBudget.fulfilled, (state, action) => {
      const { from, to } = action.payload;
      [from, to].forEach(updated => {
        const idx = state.budgets.findIndex(b => b._id === updated._id);
        if (idx !== -1) state.budgets[idx] = { ...state.budgets[idx], ...updated };
      });
    });

    // notifications
    builder.addCase(fetchNotifications.fulfilled, (state, action) => {
      state.notifications = action.payload;
    });
  },
});

export default budgetSlice.reducer;
