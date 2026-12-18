import { describe, expect, it } from "vitest";
import { ForbiddenError, NotFoundError } from "./errors";
import { assertTenantOwnership, assertTenantRole, resolveTenantScope } from "./tenant";

const owner = { userId: "user-a", organizationId: "org-a", role: "owner" } as const;
const member = { ...owner, role: "member" } as const;

describe("tenant guards", () => {
  it("allows a member to read their own organization", () => {
    expect(() => assertTenantRole(member)).not.toThrow();
    expect(resolveTenantScope(member, "org-a")).toEqual(member);
  });

  it("rejects member admin operations with 403", () => {
    expect(() => assertTenantRole(member, ["owner", "admin"])).toThrow(ForbiddenError);
  });

  it("hides another tenant with a uniform 404", () => {
    expect(() => resolveTenantScope(owner, "org-b")).toThrow(NotFoundError);
    expect(() => assertTenantOwnership("org-b", owner)).toThrow(NotFoundError);
  });
});
