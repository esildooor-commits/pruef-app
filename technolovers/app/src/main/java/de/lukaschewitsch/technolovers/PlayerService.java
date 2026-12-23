package de.lukaschewitsch.technolovers;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.*;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import androidx.media3.common.*;
import androidx.media3.common.audio.AudioProcessor;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.datasource.HttpDataSource;
import androidx.media3.exoplayer.DefaultLoadControl;
import androidx.media3.exoplayer.DefaultRenderersFactory;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.audio.AudioSink;
import androidx.media3.exoplayer.audio.DefaultAudioSink;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.exoplayer.upstream.DefaultLoadErrorHandlingPolicy;
import androidx.media3.exoplayer.upstream.LoadErrorHandlingPolicy;
import androidx.media3.extractor.metadata.icy.IcyInfo;
import androidx.media3.session.CommandButton;
import androidx.media3.session.DefaultMediaNotificationProvider;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaSessionService;
import androidx.media3.session.SessionCommand;
import androidx.media3.session.SessionResult;
import com.google.common.util.concurrent.Futures;
import com.google.common.util.concurrent.ListenableFuture;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Spielt die Sender ab, auch bei gesperrtem Handy. */
public class PlayerService extends MediaSessionService implements Player.Listener {
    static final String TAG = "TLRadio", BASE = "https://stream.technolovers.fm/technolovers-";
    static final class Station { String slug, name, group; }

    static PlayerService live;       // nur im Hauptthread benutzen
    static Runnable onChange;
    static final DspProcessor FX = new DspProcessor();

    final List<Station> stations = new ArrayList<>();
    ExoPlayer player;
    private MediaSession session;
    private SharedPreferences prefs;
    private final Handler h = new Handler(Looper.getMainLooper());
    private float volume = 1;
    private long pausedAt, sleepAt;
    private int errors;
    private String song = "", error = "";

    // Werbepause: vorübergehend ein anderer Sender derselben Gruppe
    static final String SKIP = "werbung", BACK = "zurueck";
    private int home = -1, expect = -1;   // home = Sender, zu dem zurückgekehrt wird
    private long backAt;
    private boolean byApp;                // von der Automatik ausgelöst
    private long quietUntil, autoAt;      // Automatik pausiert / Beginn der Zählung
    private int autoCount;

    @Override public void onCreate() {
        super.onCreate();
        live = this;
        prefs = getSharedPreferences("radio", MODE_PRIVATE);
        loadStations();
        FX.dsp.set(parse(prefs.getString("sound", "{}")));

        DefaultHttpDataSource.Factory http = new DefaultHttpDataSource.Factory()
                .setUserAgent("TechnoloversRadioApp/1.0 (Android)").setConnectTimeoutMs(10000).setReadTimeoutMs(10000);
        // Bei Funklöchern bleibt der Player im Ladezustand und verbindet sich selbst neu
        LoadErrorHandlingPolicy retry = new DefaultLoadErrorHandlingPolicy() {
            @Override public int getMinimumLoadableRetryCount(int type) { return 150; }
            @Override public long getRetryDelayMsFor(LoadErrorInfo i) {
                if (i.exception instanceof HttpDataSource.InvalidResponseCodeException && i.errorCount > 3) return C.TIME_UNSET;
                return Math.min(i.errorCount * 1000L, 6000L);
            }
        };
        DefaultRenderersFactory render = new DefaultRenderersFactory(this) {
            @Override protected AudioSink buildAudioSink(Context c, boolean floatOut, boolean params) {
                return new DefaultAudioSink.Builder(c).setAudioProcessors(new AudioProcessor[]{FX}).build();
            }
        };
        player = new ExoPlayer.Builder(this, render)
                .setMediaSourceFactory(new DefaultMediaSourceFactory(http).setLoadErrorHandlingPolicy(retry))
                .setLoadControl(new DefaultLoadControl.Builder().setBufferDurationsMs(30000, 50000, 1200, 3000).build())
                .setAudioAttributes(new AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build(), true)
                .setHandleAudioBecomingNoisy(true)
                .setWakeMode(C.WAKE_MODE_NETWORK)
                .build();
        List<MediaItem> items = new ArrayList<>();
        for (Station s : stations) items.add(item(s, null, null));
        int last = Math.max(0, Math.min(items.size() - 1, prefs.getInt("last", 16)));
        player.setMediaItems(items, last, C.TIME_UNSET);
        player.setRepeatMode(Player.REPEAT_MODE_ONE); // Verbindungsende = gleicher Sender nochmal, nicht der nächste
        volume = prefs.getFloat("volume", 1);
        player.setVolume(volume);
        player.addListener(this);

        session = new MediaSession.Builder(this, player).setSessionActivity(PendingIntent.getActivity(this, 0,
                new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT))
                .setCallback(new Buttons()).setMediaButtonPreferences(buttons()).build();
        DefaultMediaNotificationProvider note = new DefaultMediaNotificationProvider(this);
        note.setSmallIcon(R.drawable.ic_note);
        setMediaNotificationProvider(note);
        decorate();
        FX.ear.onAd = () -> h.post(this::adHeard);
        FX.ear.on = prefs.getBoolean("adAuto", false);
        if (Log.isLoggable("TLRadioAd", Log.DEBUG)) FX.ear.limit = -999; // Test: alles gilt als Werbung
        if (Log.isLoggable(TAG, Log.DEBUG)) h.post(probe);
    }

    /** Nur zum Testen (adb shell setprop log.tag.TLRadio DEBUG): zeigt, was die Klangverarbeitung ausgibt */
    private final Runnable probe = new Runnable() {
        @Override public void run() {
            Log.d(TAG, "Pegel " + java.util.Arrays.toString(FX.dsp.spectrum(8, 0.35)));
            h.postDelayed(this, 1000);
        }
    };

    @Override public MediaSession onGetSession(MediaSession.ControllerInfo c) { return session; }

    @Override public void onDestroy() {
        h.removeCallbacksAndMessages(null);
        live = null;
        FX.ear.onAd = null;
        session.release();
        player.release();
        super.onDestroy();
    }

    private void loadStations() {
        try (InputStream in = getAssets().open("stations.js")) {
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            for (int n; (n = in.read(buf)) > 0; ) b.write(buf, 0, n);
            String t = b.toString("UTF-8");
            JSONArray a = new JSONArray(t.substring(t.indexOf("= [") + 2, t.indexOf("];") + 1));
            for (int i = 0; i < a.length(); i++) {
                Station s = new Station();
                s.slug = a.getJSONArray(i).getString(0);
                s.name = a.getJSONArray(i).getString(1);
                s.group = a.getJSONArray(i).getString(2);
                stations.add(s);
            }
        } catch (Exception e) { throw new IllegalStateException(e); }
    }

    private MediaItem item(Station s, String title, byte[] art) {
        MediaMetadata.Builder m = new MediaMetadata.Builder().setStation(s.name)
                .setTitle(title == null ? s.name : title).setArtist(title == null ? "Technolovers" : "Technolovers · " + s.name)
                .setMediaType(MediaMetadata.MEDIA_TYPE_RADIO_STATION).setIsPlayable(true).setIsBrowsable(false);
        if (art != null) m.setArtworkData(art, MediaMetadata.PICTURE_TYPE_FRONT_COVER);
        return new MediaItem.Builder().setMediaId(s.slug).setUri(Uri.parse(BASE + s.slug)).setMediaMetadata(m.build()).build();
    }

    Station now() { return stations.get(player.getCurrentMediaItemIndex()); }

    /** Titel und Senderbild für Sperrbildschirm und Benachrichtigung */
    private void decorate() {
        int i = player.getCurrentMediaItemIndex();
        player.replaceMediaItem(i, item(stations.get(i), song.isEmpty() ? null : song, cover(stations.get(i))));
    }

    static int color(String group) {
        switch (group) {
            case "chill": return 0xFF8FD3E8;
            case "house": return 0xFFFFB81C;
            case "techno": return 0xFFEDEBE4;
            case "trance": return 0xFFB7A8FF;
            case "dance": return 0xFFFF7FAE;
            case "bass": return 0xFF7BE0A0;
            default: return 0xFFFF5A36;
        }
    }

    private byte[] cover(Station s) {
        Bitmap b = Bitmap.createBitmap(384, 384, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        c.drawColor(color(s.group));
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(0xFF101012);
        // Nur das Zeichen: Den Namen schreibt Android selbst über das Bild
        p.setStrokeWidth(20);
        p.setStrokeCap(Paint.Cap.ROUND);
        float[][] bar = {{6.9f, 14.4f}, {3.2f, 18.1f}, {3.2f, 21.2f}, {6.9f, 24.3f}, {3.2f, 21.2f}, {3.2f, 18.1f}, {6.9f, 14.4f}};
        for (int i = 0; i < bar.length; i++) c.drawLine(84 + i * 36, 60 + bar[i][0] * 10, 84 + i * 36, 60 + bar[i][1] * 10, p);
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        b.compress(Bitmap.CompressFormat.PNG, 100, o);
        b.recycle();
        return o.toByteArray();
    }

    // ---------- Werbepause ----------
    private List<CommandButton> buttons() {
        boolean away = home >= 0;
        return List.of(new CommandButton.Builder(CommandButton.ICON_UNDEFINED)
                .setCustomIconResId(away ? R.drawable.ic_back : R.drawable.ic_skip)
                .setDisplayName(away ? "Zurück zu " + stations.get(home).name : "Werbung überspringen")
                .setSessionCommand(new SessionCommand(away ? BACK : SKIP, Bundle.EMPTY)).build());
    }

    /** Tasten in Benachrichtigung und Sperrbildschirm */
    private class Buttons implements MediaSession.Callback {
        @Override public MediaSession.ConnectionResult onConnect(MediaSession s, MediaSession.ControllerInfo c) {
            return new MediaSession.ConnectionResult.AcceptedResultBuilder(s).setAvailableSessionCommands(
                    MediaSession.ConnectionResult.DEFAULT_SESSION_COMMANDS.buildUpon()
                            .add(new SessionCommand(SKIP, Bundle.EMPTY)).add(new SessionCommand(BACK, Bundle.EMPTY)).build()).build();
        }

        @Override public ListenableFuture<SessionResult> onCustomCommand(MediaSession s, MediaSession.ControllerInfo c, SessionCommand cmd, Bundle a) {
            if (cmd.customAction.equals(SKIP)) skipAd(false); else if (cmd.customAction.equals(BACK)) backByHand();
            return Futures.immediateFuture(new SessionResult(SessionResult.RESULT_SUCCESS));
        }
    }

    /** Die Erkennung meldet Sprache ohne Beat. Höchstens 4 Wechsel in 10 Minuten, damit es kein Hin und Her gibt. */
    private void adHeard() {
        long t = SystemClock.elapsedRealtime();
        if (!prefs.getBoolean("adAuto", false) || !player.isPlaying() || t < quietUntil) return;
        if (t - autoAt > 600000) { autoAt = t; autoCount = 0; }
        if (++autoCount > 4) return;
        skipAd(true);
    }

    void setAdAuto(boolean on) {
        prefs.edit().putBoolean("adAuto", on).apply();
        FX.ear.on = on;
    }

    /** Von Hand zurück: Dann war es wohl keine Werbung mehr, Automatik kurz in Ruhe lassen */
    void backByHand() { quietUntil = SystemClock.elapsedRealtime() + 180000; goHome(); }

    /** Auf einen anderen Sender derselben Gruppe wechseln und später zurück. Nochmal gedrückt: der nächste. */
    void skipAd(boolean auto) {
        int cur = player.getCurrentMediaItemIndex(), from = home < 0 ? cur : home, to = cur, n = stations.size();
        do to = (to + 1) % n; while (to != cur && (to == from || !stations.get(to).group.equals(stations.get(from).group)));
        if (to == cur) return;
        if (home < 0) byApp = auto;
        home = from;
        expect = to;
        backAt = SystemClock.elapsedRealtime() + prefs.getInt("adSecs", 120) * 1000L;
        h.removeCallbacks(home_);
        h.postDelayed(home_, prefs.getInt("adSecs", 120) * 1000L);
        Log.i(TAG, "Werbepause " + (auto ? "automatisch" : "von Hand") + ": " + stations.get(from).slug + " -> " + stations.get(to).slug);
        player.seekTo(to, C.TIME_UNSET);
        play();
        session.setMediaButtonPreferences(buttons());
        changed();
    }

    private final Runnable home_ = this::goHome;

    void goHome() {
        if (home < 0) return;
        int to = home;
        endAway();
        expect = to;
        Log.i(TAG, "Werbepause vorbei, zurueck zu " + stations.get(to).slug);
        player.seekTo(to, C.TIME_UNSET);
        changed();
    }

    private void endAway() {
        home = -1;
        h.removeCallbacks(home_);
        session.setMediaButtonPreferences(buttons());
    }

    void setAdSecs(int s) { prefs.edit().putInt("adSecs", Math.max(15, Math.min(600, s))).apply(); }

    // ---------- Bedienung ----------
    void select(int i) {
        if (i < 0 || i >= stations.size()) return;
        if (home >= 0) endAway(); // selbst gewählt: hier bleiben
        if (i != player.getCurrentMediaItemIndex()) player.seekTo(i, C.TIME_UNSET);
        play();
    }

    void play() {
        if (player.getPlaybackState() == Player.STATE_IDLE) { errors = 0; error = ""; player.prepare(); }
        player.play();
    }

    void toggle() { if (player.getPlayWhenReady()) player.pause(); else play(); }

    void setVolume(float v) {
        volume = Math.max(0, Math.min(1, v));
        prefs.edit().putFloat("volume", volume).apply();
        if (sleepAt == 0 || sleepAt - SystemClock.elapsedRealtime() > 20000) player.setVolume(volume);
    }

    void setSound(String json) {
        prefs.edit().putString("sound", json).apply();
        FX.dsp.set(parse(json));
    }

    static Dsp.Settings parse(String json) {
        Dsp.Settings s = new Dsp.Settings();
        try {
            JSONObject o = new JSONObject(json);
            s.on = o.optBoolean("on");
            s.level = o.optBoolean("level");
            JSONArray g = o.optJSONArray("gain");
            for (int i = 0; g != null && i < s.gain.length; i++) s.gain[i] = clamp(g.optDouble(i, 0), -12, 12);
            s.bass = clamp(o.optDouble("bass", 0), 0, 12);
            s.width = clamp(o.optDouble("width", 1), 0, 2);
            s.balance = clamp(o.optDouble("balance", 0), -1, 1);
        } catch (JSONException e) { Log.w(TAG, "Klang", e); }
        return s;
    }

    private static float clamp(double v, double a, double b) { return (float) (v != v ? 0 : Math.max(a, Math.min(b, v))); }

    /** Einschlaf-Timer: in den letzten 20 Sekunden wird leiser */
    void sleep(int minutes) {
        h.removeCallbacks(tick);
        sleepAt = minutes <= 0 ? 0 : SystemClock.elapsedRealtime() + minutes * 60000L;
        player.setVolume(volume);
        if (sleepAt != 0) h.post(tick);
        changed();
    }

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            long left = sleepAt - SystemClock.elapsedRealtime();
            if (left <= 0) {
                sleepAt = 0;
                player.pause();
                player.setVolume(volume);
                changed();
                return;
            }
            if (left < 20000) player.setVolume(volume * left / 20000f);
            h.postDelayed(this, left < 20500 ? 250 : Math.min(left - 20000, 30000));
        }
    };

    String state() {
        JSONObject o = new JSONObject();
        try {
            int st = player.getPlaybackState();
            o.put("idx", player.getCurrentMediaItemIndex());
            o.put("want", player.getPlayWhenReady() && st != Player.STATE_IDLE);
            o.put("playing", player.isPlaying());
            o.put("held", player.getPlaybackSuppressionReason() != Player.PLAYBACK_SUPPRESSION_REASON_NONE);
            o.put("song", song);
            o.put("error", error);
            o.put("volume", volume);
            o.put("home", home);
            o.put("back", home < 0 ? 0 : Math.max(1, (backAt - SystemClock.elapsedRealtime()) / 1000));
            o.put("byApp", byApp);
            o.put("sleep", sleepAt == 0 ? 0 : Math.max(1, (sleepAt - SystemClock.elapsedRealtime()) / 1000));
        } catch (JSONException ignored) { }
        return o.toString();
    }

    String history() { return prefs.getString("history", "[]"); }
    void clearHistory() { prefs.edit().remove("history").apply(); }

    private void changed() { if (onChange != null) onChange.run(); }

    // ---------- Ereignisse vom Player ----------
    @Override public void onEvents(Player p, Player.Events e) { changed(); }

    @Override public void onMediaItemTransition(MediaItem m, int reason) {
        if (reason == Player.MEDIA_ITEM_TRANSITION_REASON_REPEAT) return;
        song = "";
        error = "";
        int i = player.getCurrentMediaItemIndex();
        if (i != expect && home >= 0) endAway(); // über Headset oder Benachrichtigung weitergeschaltet
        expect = -1;
        prefs.edit().putInt("last", home >= 0 ? home : i).apply();
        h.post(this::decorate);
    }

    @Override public void onMetadata(Metadata meta) {
        for (int i = 0; i < meta.length(); i++) {
            if (!(meta.get(i) instanceof IcyInfo)) continue;
            IcyInfo icy = (IcyInfo) meta.get(i);
            String t = icy.title == null ? "" : icy.title.trim();
            if (t.matches("(?i).*(adswizz|adbreak|\\bbeep\\b).*")) t = "Werbung";
            if (t.equals(song)) continue;
            song = t;
            Log.i(TAG, "Titel erkannt, Laenge " + t.length() + ", Zusatz " + (icy.url != null && !icy.url.isEmpty()));
            if (!t.isEmpty() && !t.equals("Werbung")) remember(t);
            h.post(this::decorate);
        }
    }

    private void remember(String t) {
        try {
            JSONArray old = new JSONArray(history()), a = new JSONArray();
            JSONObject top = old.optJSONObject(0);
            if (top != null && t.equals(top.optString("t"))) return;
            a.put(new JSONObject().put("t", t).put("s", now().name).put("at", System.currentTimeMillis()));
            for (int i = 0; i < old.length() && i < 199; i++) a.put(old.get(i));
            prefs.edit().putString("history", a.toString()).apply();
        } catch (JSONException e) { clearHistory(); }
    }

    @Override public void onPlaybackStateChanged(int s) { if (s == Player.STATE_READY) { errors = 0; error = ""; } }

    @Override public void onPlayWhenReadyChanged(boolean play, int reason) {
        h.removeCallbacks(stopLater);
        if (play) fresh(); else { pausedAt = SystemClock.elapsedRealtime(); h.postDelayed(stopLater, 600000); }
    }

    @Override public void onPlaybackSuppressionReasonChanged(int r) {
        if (r != Player.PLAYBACK_SUPPRESSION_REASON_NONE) pausedAt = SystemClock.elapsedRealtime(); else fresh();
    }

    private final Runnable stopLater = () -> player.stop();

    /** Nach einer Pause live weiterhören statt alten Puffer abzuspielen */
    private void fresh() {
        long p = pausedAt;
        pausedAt = 0;
        if (p != 0 && SystemClock.elapsedRealtime() - p > 8000 && player.getPlaybackState() != Player.STATE_IDLE)
            h.post(() -> { player.stop(); player.prepare(); });
    }

    @Override public void onPlayerError(PlaybackException e) {
        Log.w(TAG, "Fehler " + e.getErrorCodeName());
        if (++errors <= 8) h.postDelayed(() -> { if (player.getPlayWhenReady() && player.getPlaybackState() == Player.STATE_IDLE) player.prepare(); }, errors * 1500L);
        else { error = "Der Sender antwortet nicht"; player.pause(); }
    }
}
