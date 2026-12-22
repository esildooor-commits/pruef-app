package de.lukaschewitsch.techticker;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.net.UnknownHostException;
import java.nio.charset.Charset;
import java.util.concurrent.*;
import java.util.regex.*;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private static final int MAX_BYTES = 6_000_000;
    private final ExecutorService pool = Executors.newFixedThreadPool(8);
    private WebView web;
    private boolean ready;
    private String browserAgent;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        boolean dark = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        int bg = Color.parseColor(dark ? "#0e1514" : "#f3f5f4");
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(bg);
        web = new WebView(this);
        web.setBackgroundColor(bg);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);

        // Platz für Statusleiste, Navigationsleiste und Tastatur
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v, in) -> {
                android.graphics.Insets i = in.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
            int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            getWindow().getDecorView().getWindowInsetsController().setSystemBarsAppearance(dark ? 0 : light, light);
        } else if (!dark) {
            root.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        }
        getWindow().setStatusBarColor(Build.VERSION.SDK_INT >= 30 ? Color.TRANSPARENT : bg);
        getWindow().setNavigationBarColor(Build.VERSION.SDK_INT >= 30 ? Color.TRANSPARENT : bg);

        browserAgent = WebSettings.getDefaultUserAgent(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowContentAccess(false);
        web.addJavascriptInterface(new Bridge(), "Native");
        web.setWebViewClient(new WebViewClient() {
            // Beendet Android den Anzeigeprozess (z. B. wenig Speicher), App weiterlaufen lassen
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                android.util.Log.w("TechTicker", "Anzeigeprozess beendet, crash=" + d.didCrash());
                ((android.view.ViewGroup) v.getParent()).removeView(v);
                v.destroy();
                web = null;
                ready = false;
                if (!isFinishing()) recreate();
                return true;
            }
            // Fremde Seiten nie in der App laden
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
            @Override public void onPageFinished(WebView v, String u) { ready = true; }
        });
        web.loadUrl("file:///android_asset/index.html");
    }

    private void js(String code) { if (web != null) web.evaluateJavascript(code, null); }

    @Override protected void onResume() {
        super.onResume();
        if (ready) js("onResumeApp()");
    }

    @Override public void onBackPressed() {
        if (!ready) { super.onBackPressed(); return; }
        web.evaluateJavascript("onBack()", r -> { if (!"true".equals(r)) finish(); });
    }

    @Override protected void onDestroy() {
        pool.shutdownNow();
        if (web != null) { WebView w = web; web = null; w.destroy(); }
        super.onDestroy();
    }

    private static boolean isWeb(String u) { return u != null && u.startsWith("https://"); }

    private class Bridge {
        @JavascriptInterface public void fetch(int id, String url) { get(id, url, null); }

        // Artikelseite laden, mit den Cookies, die der Nutzer in der Seitenansicht selbst bestätigt hat
        @JavascriptInterface public void page(int id, String url) { get(id, url, browserAgent); }

        @JavascriptInterface public void web(String url) {
            if (isWeb(url)) launch(new Intent(MainActivity.this, PageActivity.class).putExtra("url", url));
        }

        private void get(int id, String url, String agent) {
            pool.execute(() -> {
                boolean ok; String text; String[] at = {url};
                try { text = download(at, agent); ok = true; }
                catch (UnknownHostException e) { ok = false; text = "Keine Verbindung"; }
                catch (SocketTimeoutException e) { ok = false; text = "Zeitüberschreitung"; }
                catch (Exception e) { ok = false; text = String.valueOf(e.getMessage()); }
                String call = "onFetch(" + id + "," + ok + "," + JSONObject.quote(text) + "," + JSONObject.quote(at[0]) + ")";
                runOnUiThread(() -> js(call));
            });
        }

        @JavascriptInterface public void share(String title, String url) {
            if (isWeb(url)) launch(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain")
                    .putExtra(Intent.EXTRA_SUBJECT, title).putExtra(Intent.EXTRA_TEXT, title + "\n" + url), "Teilen"));
        }

        private void launch(Intent i) {
            runOnUiThread(() -> {
                try { startActivity(i); }
                catch (ActivityNotFoundException e) { Toast.makeText(MainActivity.this, "Kein Browser gefunden", Toast.LENGTH_LONG).show(); }
            });
        }
    }

    private static String download(String[] at, String agent) throws IOException {
        String url = at[0];
        for (int hop = 0; hop < 6; hop++) {
            if (!isWeb(url)) throw new IOException("Unsichere Adresse");
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            try {
                c.setConnectTimeout(12000);
                c.setReadTimeout(15000);
                c.setInstanceFollowRedirects(false);
                c.setRequestProperty("User-Agent", agent != null ? agent : "Mozilla/5.0 (Linux; Android 14) TechTicker/1.0");
                c.setRequestProperty("Accept", agent != null ? "text/html,*/*" : "application/rss+xml, application/atom+xml, application/xml, text/xml, */*");
                if (agent != null) {
                    c.setRequestProperty("Accept-Language", "de-DE,de;q=0.9,en;q=0.7");
                    String cookie = CookieManager.getInstance().getCookie(url);
                    if (cookie != null) c.setRequestProperty("Cookie", cookie);
                }
                int code = c.getResponseCode();
                if (code >= 300 && code < 400 && c.getHeaderField("Location") != null) {
                    url = new URL(new URL(url), c.getHeaderField("Location")).toString();
                    at[0] = url;
                    continue;
                }
                if (code != 200) throw new IOException("Fehler " + code);
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                try (InputStream in = c.getInputStream()) {
                    byte[] b = new byte[16384];
                    for (int n; (n = in.read(b)) > 0; ) {
                        out.write(b, 0, n);
                        if (out.size() > MAX_BYTES) throw new IOException("Feed zu groß");
                    }
                }
                byte[] data = out.toByteArray();
                String type = c.getContentType() == null ? "" : c.getContentType();
                Matcher m = Pattern.compile("charset=[\"']?([\\w-]+)", Pattern.CASE_INSENSITIVE).matcher(type);
                Matcher x = Pattern.compile(agent != null ? "(?i)charset=[\"']?([\\w-]+)" : "encoding=[\"']([\\w-]+)").matcher(new String(data, 0, Math.min(agent != null ? 4096 : 200, data.length), "ISO-8859-1"));
                String cs = m.find() ? m.group(1) : x.find() ? x.group(1) : "UTF-8";
                try { return new String(data, Charset.forName(cs)); }
                catch (IllegalArgumentException e) { return new String(data, "UTF-8"); }
            } finally { c.disconnect(); }
        }
        throw new IOException("Zu viele Weiterleitungen");
    }
}
