export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.server && !to.path.startsWith("/app")) return;

  const session = useAuthSession();
  if (session.value.user === null && !session.value.organizations.length) {
    try {
      await loadAuthSession();
    } catch {
      session.value = { user: null, organization: null, organizations: [] };
    }
  }

  const authenticated = Boolean(session.value.user);
  if (to.path.startsWith("/app") && !authenticated) {
    return navigateTo({ path: "/login", query: { next: to.fullPath } });
  }
  if (authenticated && ["/login", "/register"].includes(to.path)) {
    return navigateTo("/app");
  }
  if (
    authenticated &&
    to.path.startsWith("/app") &&
    to.path !== "/app/onboarding" &&
    !session.value.organization
  ) {
    return navigateTo("/app/onboarding");
  }
});
