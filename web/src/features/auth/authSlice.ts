import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import type { AuthResponse, Role, User } from '../../services/types';

export type SessionStatus = 'restoring' | 'authenticated' | 'anonymous';

export interface AuthState {
  /** Kept in memory only (never localStorage), so injected scripts cannot read it from storage. */
  accessToken: string | null;
  expiresAt: number | null;
  user: User | null;
  status: SessionStatus;
}

const initialState: AuthState = {
  accessToken: null,
  expiresAt: null,
  user: null,
  status: 'restoring',
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    sessionStarted(state, action: PayloadAction<AuthResponse>) {
      state.accessToken = action.payload.accessToken;
      state.expiresAt = Date.now() + action.payload.expiresIn * 1000;
      state.user = action.payload.user;
      state.status = 'authenticated';
    },
    sessionEnded(state) {
      state.accessToken = null;
      state.expiresAt = null;
      state.user = null;
      state.status = 'anonymous';
    },
  },
});

export const { sessionStarted, sessionEnded } = authSlice.actions;
export default authSlice.reducer;

export const selectUser = (s: { auth: AuthState }) => s.auth.user;
export const selectRole = (s: { auth: AuthState }): Role | undefined => s.auth.user?.role;
export const selectStatus = (s: { auth: AuthState }) => s.auth.status;
