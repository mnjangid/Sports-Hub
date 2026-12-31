import { api } from "../lib/api";

export interface ContactPayload {
  name: string;
  email: string;
  topic: string;
  message: string;
}

export async function sendContactMessage(payload: ContactPayload) {
  const { data } = await api.post("/contact", payload);
  return data;
}