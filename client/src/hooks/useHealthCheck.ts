import { useQuery } from "@tanstack/react-query";
import { fetchApiHealth } from "../services/healthService";

export function useHealthCheck() {
  return useQuery({
    queryKey: ["health"],
    queryFn: fetchApiHealth,
    enabled: false,
  });
}
