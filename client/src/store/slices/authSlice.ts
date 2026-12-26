import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { getValidRoles, isValidRole } from "../../lib/roles";
import type { AuthUser, UserRoleName } from "../../types/auth";

const AUTH_STORAGE_KEY = "sportshub_auth";

interface StoredAuth {
  token: string;
  user: AuthUser;
  activeRole?: UserRoleName | null;
}

function loadStoredAuth(): StoredAuth | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAuth>;
    if (
      typeof parsed?.token === "string" &&
      parsed.token.length > 0 &&
      parsed.user &&
      typeof parsed.user.id === "string"
    ) {
      const validRoles = getValidRoles(parsed.user.roles);
      let activeRole: UserRoleName | null = null;
      if (
        typeof parsed.activeRole === "string" &&
        isValidRole(parsed.activeRole) &&
        validRoles.includes(parsed.activeRole)
      ) {
        activeRole = parsed.activeRole;
      } else if (validRoles.length === 1) {
        activeRole = validRoles[0];
      }
      return { token: parsed.token, user: parsed.user, activeRole };
    }
    return null;
  } catch {
    return null;
  }
}

function persistAuth(data: StoredAuth) {
  try {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage errors (e.g. private browsing quota)
  }
}

function resolveActiveRole(
  user: AuthUser,
  currentActiveRole: UserRoleName | null,
): UserRoleName | null {
  const validRoles = getValidRoles(user.roles);
  if (validRoles.length === 1) {
    return validRoles[0];
  }
  if (currentActiveRole && validRoles.includes(currentActiveRole)) {
    return currentActiveRole;
  }
  return null;
}

export interface AuthState {
  user: AuthUser | null;
  token: string | null;
  activeRole: UserRoleName | null;
  isAuthenticated: boolean;
  isInitializing: boolean;
}

const persisted = loadStoredAuth();

const initialState: AuthState = {
  user: persisted?.user ?? null,
  token: persisted?.token ?? null,
  activeRole: persisted?.activeRole ?? null,
  isAuthenticated: Boolean(persisted?.token && persisted?.user),
  isInitializing: Boolean(persisted?.token),
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    setCredentials(
      state,
      action: PayloadAction<{ user: AuthUser; token: string }>,
    ) {
      const nextActiveRole = resolveActiveRole(action.payload.user, null);
      state.user = action.payload.user;
      state.token = action.payload.token;
      state.activeRole = nextActiveRole;
      state.isAuthenticated = true;
      state.isInitializing = false;
      persistAuth({
        token: action.payload.token,
        user: action.payload.user,
        activeRole: nextActiveRole,
      });
    },
    syncUser(state, action: PayloadAction<AuthUser>) {
      const nextActiveRole = resolveActiveRole(
        action.payload,
        state.activeRole,
      );
      state.user = action.payload;
      state.activeRole = nextActiveRole;
      state.isAuthenticated = Boolean(state.token);
      state.isInitializing = false;
      if (state.token) {
        persistAuth({
          token: state.token,
          user: action.payload,
          activeRole: nextActiveRole,
        });
      }
    },
    setActiveRole(state, action: PayloadAction<UserRoleName>) {
      const validRoles = getValidRoles(state.user?.roles);
      if (!validRoles.includes(action.payload)) {
        return;
      }
      state.activeRole = action.payload;
      if (state.token && state.user) {
        persistAuth({
          token: state.token,
          user: state.user,
          activeRole: action.payload,
        });
      }
    },
    finishAuthInitialization(state) {
      state.isInitializing = false;
    },
    logout(state) {
      state.user = null;
      state.token = null;
      state.activeRole = null;
      state.isAuthenticated = false;
      state.isInitializing = false;
      try {
        localStorage.removeItem(AUTH_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
    },
  },
});

export const {
  setCredentials,
  syncUser,
  setActiveRole,
  finishAuthInitialization,
  logout,
} = authSlice.actions;
export default authSlice.reducer;
