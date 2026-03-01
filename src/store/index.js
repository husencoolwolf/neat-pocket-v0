import { configureStore } from '@reduxjs/toolkit';
import authReducer from './slices/authSlice';
import transactionReducer from './slices/transactionSlice';
import budgetReducer from './slices/budgetSlice';
import savingReducer from './slices/savingSlice';
import categoryReducer from './slices/categorySlice';
import walletReducer from './slices/walletSlice';
import userSettingsReducer from './slices/userSettingsSlice';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    transactions: transactionReducer,
    budgets: budgetReducer,
    savings: savingReducer,
    categories: categoryReducer,
    wallets: walletReducer,
    userSettings: userSettingsReducer,
  },
});
