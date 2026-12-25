export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

export interface HealthResponse {
  success: boolean;
  message: string;
  database: string;
}
