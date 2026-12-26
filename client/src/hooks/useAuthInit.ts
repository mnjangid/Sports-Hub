
import { useEffect } from "react";
import axios from "axios";
import { getMe } from "../services/authService";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import {
  finishAuthInitialization,
  logout,
  syncUser,
} from "../store/slices/authSlice";

export function useAuthInit() {
  const dispatch = useAppDispatch();
  const { token, isInitializing } = useAppSelector(
    (state) => state.auth,
  );

  useEffect(() => {
    if (!isInitializing) return;

    if (!token) {
      dispatch(finishAuthInitialization());
      return;
    }

    let cancelled = false;

    getMe()
      .then((user) => {
        if (!cancelled) {
          dispatch(syncUser(user));
        }
      })
      .catch((error: unknown) => {
        if (cancelled) return;

        const status = axios.isAxiosError(error)
          ? error.response?.status
          : undefined;

        if (status === 401) {
          // Invalid or expired token
          dispatch(logout());
        } else {
          // Network error, timeout, or server error.
          // Preserve the existing session.
          dispatch(finishAuthInitialization());
        }
      });

    return () => {
      cancelled = true;
    };
  }, [dispatch, isInitializing, token]);
}
