import { api } from "../lib/api";
import type { HealthResponse } from "../types/api";

export async function fetchApiHealth(): Promise<HealthResponse> {
  const response = await api.get<HealthResponse>("/health");
  return response.data;
}
