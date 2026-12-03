package tn.pagepilot.gateway.auth;

public interface EmailDelivery {
    void sendVerification(String email, String link);

    void sendPasswordReset(String email, String link);
}
