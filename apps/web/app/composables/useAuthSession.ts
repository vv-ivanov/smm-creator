export interface AuthSessionState {
  user: { id: string; name: string; email: string } | null;
  organization: { id: string; name: string; role: string } | null;
  organizations: Array<{ id: string; name: string; role: string }>;
}

export function useAuthSession() {
  return useState<AuthSessionState>("auth-session", () => ({ user: null, organization: null, organizations: [] }));
}

export async function loadAuthSession() {
  const session = useAuthSession();
  session.value = await useRequestFetch()<AuthSessionState>("/api/session");
  return session;
}
