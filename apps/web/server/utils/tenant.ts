import { and, eq } from "drizzle-orm";
import { createError, getRequestHeaders, type H3Event } from "h3";
import { createDatabase, member, organization, user } from "@ai-office/db";
import { getEnv } from "@ai-office/config";
import type { OrganizationRole } from "@ai-office/contracts";
import { getAuth } from "./auth";

export interface Tenant {
  userId: string;
  organizationId: string;
  role: OrganizationRole;
}

function authHeaders(event: H3Event): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries(getRequestHeaders(event))) {
    if (typeof value === "string") headers.set(name, value);
  }
  return headers;
}

export async function requireUser(event: H3Event) {
  const session = await getAuth().api.getSession({ headers: authHeaders(event) });
  if (!session?.user) {
    throw createError({ statusCode: 401, statusMessage: "Authentication required", data: { code: "UNAUTHENTICATED" } });
  }
  return session;
}

export async function requireTenant(event: H3Event, organizationId: string, roles: readonly OrganizationRole[] = ["owner", "admin", "member"]): Promise<Tenant> {
  const session = await requireUser(event);
  const { db } = createDatabase(getEnv().DATABASE_URL);
  const rows = await db
    .select({ role: member.role })
    .from(member)
    .where(and(eq(member.organizationId, organizationId), eq(member.userId, session.user.id)))
    .limit(1);
  const role = rows[0]?.role as OrganizationRole | undefined;
  if (!role) {
    throw createError({ statusCode: 404, statusMessage: "Resource not found", data: { code: "NOT_FOUND" } });
  }
  if (!roles.includes(role)) {
    throw createError({ statusCode: 403, statusMessage: "Insufficient permissions", data: { code: "FORBIDDEN" } });
  }
  return { userId: session.user.id, organizationId, role };
}

export async function sessionPayload(event: H3Event) {
  const session = await getAuth().api.getSession({ headers: authHeaders(event) });
  if (!session?.user) return { user: null, organization: null, organizations: [] };
  const { db } = createDatabase(getEnv().DATABASE_URL);
  const organizations = await db
    .select({ id: organization.id, name: organization.name, role: member.role })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(eq(member.userId, session.user.id))
    .orderBy(organization.createdAt);
  const active = organizations.find((item) => item.id === session.session.activeOrganizationId) ?? organizations[0] ?? null;
  return {
    user: { id: session.user.id, name: session.user.name, email: session.user.email },
    organization: active,
    organizations,
  };
}

export { organization, user };
