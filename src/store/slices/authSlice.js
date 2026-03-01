import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';

// Async thunk for user login
export const loginUser = createAsyncThunk(
  'auth/login',
  async (userData, { rejectWithValue, dispatch }) => {
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(userData),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || 'Login failed');
      }
      // Fetch user settings after successful login
      if (typeof dispatch === 'function') {
        import('@/store/slices/userSettingsSlice').then(({ fetchUserSettings }) => {
          dispatch(fetchUserSettings());
        });
      }
      return data.user;
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

// Async thunk for user registration
export const registerUser = createAsyncThunk(
  'auth/register',
  async (userData, { rejectWithValue }) => {
    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(userData),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || 'Registration failed');
      }
      return data.user;
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

// Async thunk to fetch user details
export const fetchUser = createAsyncThunk(
  'auth/fetchUser',
  async (_, { dispatch, rejectWithValue }) => {
    try {
      const response = await fetch('/api/auth/me');
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 401) {
          // Mark session as expired. Do NOT call logoutUser since user may not
          // have a session at all (e.g. first visit). Just clear state.
          dispatch(sessionExpired());
        }
        throw new Error(data.message || 'Failed to fetch user');
      }
      return data.user;
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

// Async thunk for user logout
export const logoutUser = createAsyncThunk(
  'auth/logout',
  async (_, { dispatch }) => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      dispatch(logout());
    }
  }
);

const initialState = {
  user: null,
  isAuthenticated: false,
  loading: false,
  error: null,
  success: false,
  authChecked: false, // true once the first fetchUser completes (success or fail)
  sessionExpired: false, // true when a 401 is received while having a session
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    logout: (state) => {
      state.isAuthenticated = false;
      state.user = null;
      state.error = null;
      state.success = false;
      state.authChecked = true;
      state.sessionExpired = false;
    },
    sessionExpired: (state) => {
      state.isAuthenticated = false;
      state.user = null;
      state.authChecked = true;
      state.sessionExpired = true;
    },
    setAuthenticated: (state, action) => {
      state.isAuthenticated = true;
      state.user = action.payload || null;
    },
    // Clear error and success messages when navigating or retrying
    clearAuthMessages: (state) => {
      state.error = null;
      state.success = false;
    },
  },
  extraReducers: (builder) => {
    builder
      // Login User
      .addCase(loginUser.pending, (state) => {
        state.loading = true;
        state.error = null;
        state.success = false;
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.loading = false;
        state.isAuthenticated = true;
        state.user = action.payload;
        state.success = true;
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.loading = false;
        state.isAuthenticated = false;
        state.user = null;
        state.error = action.payload;
        state.success = false;
      })
      // Fetch User
      .addCase(fetchUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchUser.fulfilled, (state, action) => {
        state.loading = false;
        state.isAuthenticated = true;
        state.user = action.payload;
        state.authChecked = true;
        state.sessionExpired = false;
      })
      .addCase(fetchUser.rejected, (state, action) => {
        state.loading = false;
        state.isAuthenticated = false;
        state.user = null;
        state.error = action.payload;
        state.authChecked = true;
      })
      // Register User
      .addCase(registerUser.pending, (state) => {
        state.loading = true;
        state.error = null;
        state.success = false;
      })
      .addCase(registerUser.fulfilled, (state, action) => {
        state.loading = false;
        state.isAuthenticated = false; // User is registered but not logged in automatically
        state.user = null; // Clear user info after registration
        state.success = true;
      })
      .addCase(registerUser.rejected, (state, action) => {
        state.loading = false;
        state.isAuthenticated = false;
        state.user = null;
        state.error = action.payload;
        state.success = false;
      });
  },
});

export const { logout, clearAuthMessages, setAuthenticated, sessionExpired } = authSlice.actions;

export default authSlice.reducer;
