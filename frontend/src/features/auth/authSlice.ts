import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { LoginResponse, User } from '../../shared/types';

const STORAGE_KEY = 'fedhub_auth';

export interface AuthState {
  token: string | null;
  user: User | null;
}

const loadStored = (): LoginResponse | null => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const stored = loadStored();

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    token: stored?.token || null,
    user: stored?.user || null,
  } as AuthState,
  reducers: {
    setCredentials: (state, { payload }: PayloadAction<LoginResponse>) => {
      state.token = payload.token;
      state.user = payload.user;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    },
    clearCredentials: (state) => {
      state.token = null;
      state.user = null;
      localStorage.removeItem(STORAGE_KEY);
    },
  },
});

export const { setCredentials, clearCredentials } = authSlice.actions;
export const selectCurrentUser = (state: { auth: AuthState }) => state.auth.user;
export const selectIsAuthenticated = (state: { auth: AuthState }) => Boolean(state.auth.token);
export default authSlice.reducer;
