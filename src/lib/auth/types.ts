export type AppRole = "ADMIN" | "EXECUTIVE";

export type AppUser = {
  id: string;
  name: string;
  email: string;
  role: AppRole;
  mustChangePassword: boolean;
  sessionId: string;
};
