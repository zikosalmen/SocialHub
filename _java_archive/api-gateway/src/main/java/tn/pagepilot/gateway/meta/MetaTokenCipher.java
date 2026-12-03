package tn.pagepilot.gateway.meta;

import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Base64;
import javax.crypto.AEADBadTagException;
import javax.crypto.Cipher;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.EnvironmentAware;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;
import org.springframework.beans.factory.InitializingBean;

/** AES-GCM envelope encryption for Meta tokens persisted by the gateway. */
@Component
public final class MetaTokenCipher implements EnvironmentAware, InitializingBean {
    private static final int NONCE_BYTES = 12;
    private static final int TAG_BITS = 128;
    private final String encodedKey;
    private Environment environment;
    private SecretKey key;

    public MetaTokenCipher(@Value("${pagepilot.meta.token-encryption-key-base64:}") String encodedKey) {
        this.encodedKey = encodedKey;
    }

    @Override
    public void setEnvironment(Environment environment) {
        this.environment = environment;
    }

    @Override
    public void afterPropertiesSet() {
        if (encodedKey == null || encodedKey.isBlank()) {
            if (environment == null || !environment.matchesProfiles("local")) {
                throw new IllegalStateException("META_TOKEN_ENCRYPTION_KEY_BASE64 must be set outside the local profile");
            }
            byte[] ephemeral = new byte[32];
            new SecureRandom().nextBytes(ephemeral);
            key = new SecretKeySpec(ephemeral, "AES");
            Arrays.fill(ephemeral, (byte) 0);
            return;
        }
        try {
            byte[] raw = Base64.getDecoder().decode(encodedKey);
            if (raw.length != 32) {
                throw new IllegalArgumentException("AES-256 key must contain 32 bytes");
            }
            key = new SecretKeySpec(raw, "AES");
            Arrays.fill(raw, (byte) 0);
        } catch (IllegalArgumentException invalid) {
            throw new IllegalStateException("META_TOKEN_ENCRYPTION_KEY_BASE64 must encode exactly 32 bytes", invalid);
        }
    }

    public String encrypt(String plaintext) {
        try {
            byte[] nonce = new byte[NONCE_BYTES];
            new SecureRandom().nextBytes(nonce);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, nonce));
            byte[] encrypted = cipher.doFinal(plaintext.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            byte[] envelope = new byte[nonce.length + encrypted.length];
            System.arraycopy(nonce, 0, envelope, 0, nonce.length);
            System.arraycopy(encrypted, 0, envelope, nonce.length, encrypted.length);
            return Base64.getUrlEncoder().withoutPadding().encodeToString(envelope);
        } catch (java.security.GeneralSecurityException failure) {
            throw new IllegalStateException("Meta token encryption failed", failure);
        }
    }

    public String decrypt(String encoded) {
        try {
            byte[] envelope = Base64.getUrlDecoder().decode(encoded);
            if (envelope.length < NONCE_BYTES + 16) {
                throw new IllegalArgumentException("encrypted token envelope is too short");
            }
            byte[] nonce = Arrays.copyOfRange(envelope, 0, NONCE_BYTES);
            byte[] ciphertext = Arrays.copyOfRange(envelope, NONCE_BYTES, envelope.length);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, nonce));
            return new String(cipher.doFinal(ciphertext), java.nio.charset.StandardCharsets.UTF_8);
        } catch (AEADBadTagException tampered) {
            throw new IllegalStateException("Stored Meta token failed authentication", tampered);
        } catch (java.security.GeneralSecurityException | IllegalArgumentException invalid) {
            throw new IllegalStateException("Stored Meta token could not be decrypted", invalid);
        }
    }
}
