package tn.pagepilot.gateway.auth;

import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.net.InetAddress;
import org.springframework.context.annotation.Profile;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/dev/mailbox")
@Profile("local")
public final class LocalMailboxController {
    private final LocalEmailOutbox outbox;

    public LocalMailboxController(LocalEmailOutbox outbox) {
        this.outbox = outbox;
    }

    @GetMapping("/{email}")
    public AuthDtos.MailboxMessage find(@PathVariable String email, HttpServletRequest request,
            HttpServletResponse response) throws IOException {
        if (!InetAddress.getByName(request.getRemoteAddr()).isLoopbackAddress()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No local verification email is available");
        }
        response.setHeader("Cache-Control", CacheControl.noStore().getHeaderValue());
        AuthDtos.MailboxMessage message = outbox.find(email);
        if (message == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No local verification email is available");
        }
        return message;
    }
}
