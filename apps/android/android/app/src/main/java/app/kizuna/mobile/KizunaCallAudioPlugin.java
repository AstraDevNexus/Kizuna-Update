package app.kizuna.mobile;

import android.content.Context;
import android.media.AudioManager;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Audio routing for calls. The WebView plays and records call audio; this puts Android into "communication" mode while a call
 * is up and lets the person choose loudspeaker or earpiece. A connected Bluetooth or wired headset is chosen by Android itself.
 * Everything is put back when the call ends.
 */
@CapacitorPlugin(name = "KizunaCallAudio")
public class KizunaCallAudioPlugin extends Plugin {
    private int previousMode = AudioManager.MODE_NORMAL;
    private boolean previousSpeaker = false;
    private boolean active = false;

    private AudioManager am() { return (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE); }

    @PluginMethod
    public void begin(PluginCall call) {
        AudioManager a = am();
        if (!active) { previousMode = a.getMode(); previousSpeaker = a.isSpeakerphoneOn(); active = true; }
        a.setMode(AudioManager.MODE_IN_COMMUNICATION);
        a.setSpeakerphoneOn(Boolean.TRUE.equals(call.getBoolean("speaker", false)));
        call.resolve();
    }

    @PluginMethod
    public void setSpeaker(PluginCall call) {
        am().setSpeakerphoneOn(Boolean.TRUE.equals(call.getBoolean("on", false)));
        call.resolve();
    }

    @PluginMethod
    public void end(PluginCall call) { restore(); call.resolve(); }

    private void restore() {
        if (!active) return;
        AudioManager a = am(); a.setSpeakerphoneOn(previousSpeaker); a.setMode(previousMode); active = false;
    }

    @Override
    protected void handleOnDestroy() { restore(); }
}
