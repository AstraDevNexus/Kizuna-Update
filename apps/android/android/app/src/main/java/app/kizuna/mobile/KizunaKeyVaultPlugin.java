package app.kizuna.mobile;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.security.KeyStore;
import java.security.SecureRandom;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Holds the key that seals Kizuna's encryption keys on this phone.
 *
 * An AES-256 key lives inside the Android Keystore (hardware-backed where the phone supports it) and can't be exported.
 * It encrypts a random 32-byte data key; only that encrypted copy is stored in app-private preferences.
 * The data key is handed to the web layer so it can seal the Signal key store; it is never sent anywhere else.
 */
@CapacitorPlugin(name = "KizunaKeyVault")
public class KizunaKeyVaultPlugin extends Plugin {
    private static final String ALIAS = "kizuna_e2ee_wrap_v1";
    private static final String PREFS = "kizuna_key_vault";
    private static final String ENTRY = "data_key_v1";
    private static final Object LOCK = new Object();

    private SecretKey wrappingKey() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (!ks.containsAlias(ALIAS)) {
            KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            kg.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(256)
                    .build());
            kg.generateKey();
        }
        return (SecretKey) ks.getKey(ALIAS, null);
    }

    @PluginMethod
    public void getKey(PluginCall call) {
        synchronized (LOCK) {
        try {
            SharedPreferences sp = getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            String stored = sp.getString(ENTRY, null);
            byte[] data;
            if (stored == null) {
                data = new byte[32];
                new SecureRandom().nextBytes(data);
                Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
                c.init(Cipher.ENCRYPT_MODE, wrappingKey());
                byte[] iv = c.getIV();
                byte[] ct = c.doFinal(data);
                byte[] blob = new byte[iv.length + ct.length];
                System.arraycopy(iv, 0, blob, 0, iv.length);
                System.arraycopy(ct, 0, blob, iv.length, ct.length);
                // commit() (not apply()) so the key is on disk before it is handed out; a crash can't leave a used key that was never stored.
                if (!sp.edit().putString(ENTRY, Base64.encodeToString(blob, Base64.NO_WRAP)).commit()) throw new IllegalStateException("not stored");
            } else {
                byte[] blob = Base64.decode(stored, Base64.NO_WRAP);
                Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
                c.init(Cipher.DECRYPT_MODE, wrappingKey(), new GCMParameterSpec(128, blob, 0, 12));
                data = c.doFinal(blob, 12, blob.length - 12);
            }
            JSObject r = new JSObject();
            r.put("key", Base64.encodeToString(data, Base64.NO_WRAP));
            call.resolve(r);
        } catch (Exception e) {
            // Deliberately no key material or stack trace in the message.
            call.reject("The secure key store couldn't be opened on this phone.");
        }
        }
    }

    /** Forget the stored key (used only by "reset encryption on this device"). */
    @PluginMethod
    public void reset(PluginCall call) {
        try {
            getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove(ENTRY).apply();
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            if (ks.containsAlias(ALIAS)) ks.deleteEntry(ALIAS);
            call.resolve();
        } catch (Exception e) {
            call.reject("Couldn't reset the secure key store.");
        }
    }
}
