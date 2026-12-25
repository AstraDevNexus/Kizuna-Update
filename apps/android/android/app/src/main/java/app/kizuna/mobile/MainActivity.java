package app.kizuna.mobile;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(KizunaKeyVaultPlugin.class);
        registerPlugin(KizunaCapturePlugin.class);
        registerPlugin(KizunaCallAudioPlugin.class); // must come before super.onCreate
        super.onCreate(savedInstanceState);
    }
}
