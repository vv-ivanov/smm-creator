import {
  ADMIN_ROLES,
  ORGANIZATION_ROLES,
  type OrganizationRole,
} from "@ai-office/contracts";
import { ForbiddenError, NotFoundError } from "./errors";

export interface TenantContext {
  userId: string;
  organizationId: string;
  role: OrganizationRole;
}

export function assertTenantRole(
  context: TenantContext,
  allowedRoles: readonly OrganizationRole[] = ORGANIZATION_ROLES,
): void {
  if (!allowedRoles.includes(context.role)) {
    throw new ForbiddenError();
  }
}

export function requireAdmin(context: TenantContext): void {
  assertTenantRole(context, ADMIN_ROLES);
}

export function resolveTenantScope(
  context: TenantContext,
  requestedOrganizationId?: string,
): TenantContext {
  if (requestedOrganizationId !== undefined && requestedOrganizationId !== context.organizationId) {
    throw new NotFoundError();
  }
  return context;
}

export function assertTenantOwnership(resourceOrganizationId: string, context: TenantContext): void {
  if (resourceOrganizationId !== context.organizationId) {
    throw new NotFoundError();
  }
}
