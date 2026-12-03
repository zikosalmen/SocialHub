package tn.pagepilot.gateway.meta;

import java.time.Instant;
import java.util.List;

/** Narrow Graph API surface used by the application; tokens never cross into controllers. */
public interface MetaGraphPort {
    AccessGrant exchangeAuthorizationCode(String code);

    AccessGrant exchangeForLongLivedUserToken(String shortLivedUserToken);

    List<PageAccess> listPages(String userAccessToken);

    String publishPost(String pageId, String pageAccessToken, String message);

    String sendMessage(String pageId, String pageAccessToken, String recipientId, String message);

    String replyToComment(String commentId, String pageAccessToken, String message);

    record AccessGrant(String accessToken, Instant expiresAt) { }
    record PageAccess(String pageId, String name, String accessToken, Instant expiresAt) { }
}
