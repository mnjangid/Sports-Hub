import { api } from "../lib/api";
import type { ListUniversitiesResponse, University } from "../types/university";

export async function listUniversities(): Promise<University[]> {
  const response = await api.get<ListUniversitiesResponse>("/universities");
  return response.data.data;
}
