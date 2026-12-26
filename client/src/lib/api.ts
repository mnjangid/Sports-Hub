import axios from "axios";
import { logout } from "../store/slices/authSlice";
import { store } from "../store/store";

const baseURL =
  import.meta.env.VITE_API_BASE_URL?.trim() || "http://localhost:3000/api";

export const api = axios.create({
  baseURL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 10000,
});

api.interceptors.request.use((config) => {
  const token = store.getState().auth.token;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      axios.isAxiosError(error) &&
      error.response?.status === 401 &&
      store.getState().auth.isAuthenticated &&
      !error.config?.url?.includes("/auth/login")
    ) {
      store.dispatch(logout());
    }
    return Promise.reject(error);
  },
);
