import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';

const initialState = {
  wallets: [],
  loading: false,
  error: null,
};

export const fetchWallets = createAsyncThunk(
  'wallets/fetchWallets',
  async (_, { rejectWithValue, getState }) => {
    try {
      const state = getState();
      const userId = state.auth.user?._id;
      if (!userId) return rejectWithValue('User not authenticated');
      
      const response = await fetch('/api/wallets', {
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': userId,
        },
      });
      console.log("🚀 ~ response:", response)
      if (!response.ok) {
        const errorData = await response.json();
        return rejectWithValue(errorData);
      }
      const data = await response.json();
      return data;
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

const walletSlice = createSlice({
  name: 'wallets',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchWallets.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchWallets.fulfilled, (state, action) => {
        state.loading = false;
        state.wallets = action.payload;
      })
      .addCase(fetchWallets.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      });
  },
});

export default walletSlice.reducer;
