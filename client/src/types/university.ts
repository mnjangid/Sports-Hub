export interface University {
  id: string;
  name: string;
  logoUrl: string | null;
  description: string | null;
  status: "ACTIVE" | "INACTIVE";
  createdAt: string;
  updatedAt: string;
}

export interface ListUniversitiesResponse {
  success: boolean;
  data: University[];
}
