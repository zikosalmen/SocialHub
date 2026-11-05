package tn.pagepilot.gateway.tenant;

import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

/** Resolves tenant identity from a verified access token and rechecks live membership in storage. */
@Component
public final class TenantContextResolver {
    private final JdbcTemplate jdbc;

    public TenantContextResolver(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public TenantContext require(Jwt jwt) {
        UUID userId;
        UUID tenantId;
        try {
            userId = UUID.fromString(jwt.getSubject());
            tenantId = UUID.fromString(jwt.getClaimAsString("tenant_id"));
        } catch (RuntimeException invalidClaims) {
            throw new AccessDeniedException("The session has no valid workspace context");
        }
        List<TenantContext> contexts = jdbc.query("""
                SELECT tenant_id, user_id, role
                FROM tenant_memberships WHERE tenant_id = ? AND user_id = ?
                """, (rs, rowNum) -> new TenantContext(
                rs.getObject("tenant_id", UUID.class), rs.getObject("user_id", UUID.class),
                rs.getString("role")), tenantId, userId);
        if (contexts.isEmpty()) {
            throw new AccessDeniedException("The user is not a member of this workspace");
        }
        return contexts.getFirst();
    }

    public TenantContext requireManager(Jwt jwt) {
        TenantContext context = require(jwt);
        if (!context.role().equals("OWNER") && !context.role().equals("ADMIN")) {
            throw new AccessDeniedException("Workspace owner or admin role is required");
        }
        return context;
    }

    public record TenantContext(UUID tenantId, UUID userId, String role) {
    }
}
