package tn.pagepilot.gateway.auth;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

@Component
@Profile("postgres")
public final class SmtpEmailDelivery implements EmailDelivery {
    private final JavaMailSender mailSender;
    private final String from;

    public SmtpEmailDelivery(
            JavaMailSender mailSender,
            @Value("${pagepilot.mail.from:no-reply@pagepilot.invalid}") String from) {
        this.mailSender = mailSender;
        this.from = from;
    }

    @Override
    public void sendVerification(String email, String link) {
        send(email, "Verify your PagePilot email", "Open this link to verify your email address: " + link);
    }

    @Override
    public void sendPasswordReset(String email, String link) {
        send(email, "Reset your PagePilot password", "Open this link to reset your password: " + link);
    }

    private void send(String email, String subject, String body) {
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(email);
        message.setSubject(subject);
        message.setText(body);
        mailSender.send(message);
    }
}
