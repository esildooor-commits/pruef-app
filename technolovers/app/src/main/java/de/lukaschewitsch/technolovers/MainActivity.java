package de.lukaschewitsch.technolovers;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Intent;
import android.graphics.Color;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.Toast;
import androidx.media3.session.MediaController;
import androidx.media3.session.SessionToken;
import com.google.common.util.concurrent.ListenableFuture;

public class MainActivity extends Activity {
    private FrameLayout root;
    private WebView web;
    private boolean ready;
    private ListenableFuture<MediaController> controller;
    private final Runnable push = this::push;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        root = new FrameLayout(this);
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v, in) -> {
                android.graphics.Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        bars("#101012", false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowContentAccess(false);
        web.addJavascriptInterface(new Bridge(), "Native");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
            @Override public void onPageFinished(WebView v, String u) { ready = true; push(); }
            // Anzeigeprozess beendet: Oberfläche neu aufbauen, die Musik läuft weiter
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                root.removeView(v);
                v.destroy();
                web = null;
                ready = false;
                if (!isFinishing()) recreate();
                return true;
            }
        });
        web.loadUrl("file:///android_asset/index.html");
    }

    @Override protected void onStart() {
        super.onStart();
        PlayerService.onChange = push;
        controller = new MediaController.Builder(this, new SessionToken(this, new ComponentName(this, PlayerService.class))).buildAsync();
        controller.addListener(push, getMainExecutor());
    }

    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); push(); }
    @Override protected void onPause() { super.onPause(); if (web != null) web.onPause(); }

    @Override protected void onStop() {
        PlayerService.onChange = null;
        MediaController.releaseFuture(controller);
        super.onStop();
    }

    @Override protected void onDestroy() {
        if (web != null) { WebView w = web; web = null; w.destroy(); }
        super.onDestroy();
    }

    @Override public void onBackPressed() {
        if (!ready || web == null) { super.onBackPressed(); return; }
        web.evaluateJavascript("onBack()", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
    }

    private void push() {
        PlayerService p = PlayerService.live;
        if (ready && web != null && p != null) web.evaluateJavascript("onState(" + p.state() + ")", null);
    }

    private void bars(String color, boolean light) {
        root.setBackgroundColor(Color.parseColor(color));
        if (Build.VERSION.SDK_INT >= 30) {
            int f = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            WindowInsetsController c = getWindow().getDecorView().getWindowInsetsController();
            if (c != null) c.setSystemBarsAppearance(light ? f : 0, f);
        } else {
            root.setSystemUiVisibility(light ? View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0);
        }
    }

    private interface Cmd { void run(PlayerService p); }

    private class Bridge {
        private void on(Cmd c) { runOnUiThread(() -> { if (PlayerService.live != null) c.run(PlayerService.live); }); }

        @JavascriptInterface public void select(int i) { on(p -> p.select(i)); }
        @JavascriptInterface public void toggle() { on(PlayerService::toggle); }
        @JavascriptInterface public void volume(float v) { on(p -> p.setVolume(v)); }
        @JavascriptInterface public void sleep(int min) { on(p -> p.sleep(min)); }
        @JavascriptInterface public void skipAd() { on(p -> p.skipAd(false)); }
        @JavascriptInterface public void goHome() { on(PlayerService::backByHand); }
        @JavascriptInterface public void adAuto(boolean v) { on(p -> p.setAdAuto(v)); }
        @JavascriptInterface public void adSecs(int s) { on(p -> p.setAdSecs(s)); }
        @JavascriptInterface public void clearHistory() { on(PlayerService::clearHistory); }
        @JavascriptInterface public void sound(String json) { on(p -> p.setSound(json)); }
        @JavascriptInterface public String history() { return getSharedPreferences("radio", MODE_PRIVATE).getString("history", "[]"); }
        @JavascriptInterface public void bar(String color, boolean light) { runOnUiThread(() -> bars(color, light)); }

        @JavascriptInterface public String spectrum(int n) {
            StringBuilder s = new StringBuilder();
            for (int v : PlayerService.FX.dsp.spectrum(Math.max(1, Math.min(64, n)), 0.35)) s.append(v).append(',');
            return s.toString();
        }

        @JavascriptInterface public void search(String t) {
            launch(new Intent(Intent.ACTION_VIEW, Uri.parse("https://www.youtube.com/results?search_query=" + Uri.encode(t))));
        }

        @JavascriptInterface public void share(String t) {
            launch(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, t), "Teilen"));
        }

        private void launch(Intent i) {
            runOnUiThread(() -> {
                try { startActivity(i); }
                catch (ActivityNotFoundException e) { Toast.makeText(MainActivity.this, "Keine passende App gefunden", Toast.LENGTH_LONG).show(); }
            });
        }
    }
}
