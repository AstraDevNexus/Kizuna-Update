package app.kizuna.mobile;

import android.app.Activity;
import android.os.Build;
import android.view.WindowManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.function.Consumer;

/**
 * Tells the web layer when the person using this phone takes a screenshot (Android 14+) or starts a screen
 * recording that shows Kizuna (Android 15+). Older versions have no such signal, so nothing is reported there.
 * Android reports the event only after it has happened; it cannot be blocked or undone from here.
 */
@CapacitorPlugin(name = "KizunaCapture")
public class KizunaCapturePlugin extends Plugin {
    private Activity.ScreenCaptureCallback shotCb;
    private Consumer<Integer> recCb;
    private boolean recording = false;

    @PluginMethod
    public void start(PluginCall call) {
        stopInternal();
        JSObject out = new JSObject();
        out.put("screenshots", Build.VERSION.SDK_INT >= 34);
        out.put("recordings", Build.VERSION.SDK_INT >= 35);
        final Activity a = getActivity();
        if (a == null) { call.resolve(out); return; }
        a.runOnUiThread(() -> {
            try {
                if (Build.VERSION.SDK_INT >= 34) {
                    shotCb = () -> { JSObject e = new JSObject(); e.put("kind", "screenshot"); notifyListeners("capture", e); };
                    a.registerScreenCaptureCallback(a.getMainExecutor(), shotCb);
                }
                if (Build.VERSION.SDK_INT >= 35) {
                    WindowManager wm = a.getSystemService(WindowManager.class);
                    recCb = (state) -> {
                        boolean on = state != null && state == WindowManager.SCREEN_RECORDING_STATE_VISIBLE;
                        if (on && !recording) { JSObject e = new JSObject(); e.put("kind", "recording"); notifyListeners("capture", e); }
                        recording = on;
                    };
                    recording = wm.addScreenRecordingCallback(a.getMainExecutor(), recCb) == WindowManager.SCREEN_RECORDING_STATE_VISIBLE;
                }
            } catch (Throwable t) { /* a missing permission or unsupported device just means no alerts */ }
        });
        call.resolve(out);
    }

    @PluginMethod
    public void stop(PluginCall call) { stopInternal(); call.resolve(); }

    private void stopInternal() {
        final Activity a = getActivity();
        if (a == null) return;
        final Activity.ScreenCaptureCallback s = shotCb; final Consumer<Integer> r = recCb;
        shotCb = null; recCb = null; recording = false;
        a.runOnUiThread(() -> {
            try { if (s != null && Build.VERSION.SDK_INT >= 34) a.unregisterScreenCaptureCallback(s); } catch (Throwable ignored) { }
            try { if (r != null && Build.VERSION.SDK_INT >= 35) a.getSystemService(WindowManager.class).removeScreenRecordingCallback(r); } catch (Throwable ignored) { }
        });
    }

    @Override
    protected void handleOnDestroy() { stopInternal(); }
}
