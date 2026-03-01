import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';

const initialState = {
  defaultCurrency: 'USD',
  email: null,
  loading: false,
  error: null,
};

export const fetchUserSettings = createAsyncThunk(
  'userSettings/fetch',
  async (_, { rejectWithValue }) => {
    try {
      const response = await fetch('/api/user/settings');
      if (!response.ok) {
        const err = await response.json();
        return rejectWithValue(err);
      }
      return await response.json();
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

export const updateUserSettings = createAsyncThunk(
  'userSettings/update',
  async (settings, { rejectWithValue }) => {
    try {
      const response = await fetch('/api/user/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      if (!response.ok) {
        const err = await response.json();
        return rejectWithValue(err);
      }
      return await response.json();
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

const userSettingsSlice = createSlice({
  name: 'userSettings',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchUserSettings.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(fetchUserSettings.fulfilled, (state, action) => {
        state.loading = false;
        state.defaultCurrency = action.payload.defaultCurrency || 'USD';
        state.email = action.payload.email;
      })
      .addCase(fetchUserSettings.rejected, (state, action) => { state.loading = false; state.error = action.payload; })
      .addCase(updateUserSettings.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(updateUserSettings.fulfilled, (state, action) => {
        state.loading = false;
        state.defaultCurrency = action.payload.defaultCurrency || 'USD';
      })
      .addCase(updateUserSettings.rejected, (state, action) => { state.loading = false; state.error = action.payload; });
  },
});

export default userSettingsSlice.reducer;
