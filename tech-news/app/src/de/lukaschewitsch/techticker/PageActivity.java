package de.lukaschewitsch.techticker;

import android.app.Activity;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.*;
import android.widget.*;

/** Zeigt eine Originalseite in der App. Hat bewusst keinen Zugriff auf die App-Funktionen. */
public class PageActivity extends Activity {
    private WebView web;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        String url = getIntent().getStringExtra("url");
        if (url == null || !url.startsWith("https://")) { finish(); return; }
        boolean dark = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        float d = getResources().getDisplayMetrics().density;
        int bg = Color.parseColor(dark ? "#0e1514" : "#f3f5f4"), acc = Color.parseColor(dark ? "#5fd0bd" : "#00695c");

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(bg);
        LinearLayout bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        TextView back = new TextView(this);
        back.setText("←  Zurück zum Artikel");
        back.setTextSize(17);
        back.setTextColor(acc);
        back.setGravity(Gravity.CENTER_VERTICAL);
        back.setPadding((int) (18 * d), 0, (int) (18 * d), 0);
        back.setClickable(true);
        back.setFocusable(true);
        back.setOnClickListener(v -> finish());
        bar.addView(back, new LinearLayout.LayoutParams(-2, (int) (52 * d)));
        ProgressBar load = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        root.addView(bar);
        root.addView(load, new LinearLayout.LayoutParams(-1, (int) (3 * d)));
        web = new WebView(this);
        root.addView(web, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            getWindow().setNavigationBarColor(Color.TRANSPARENT);
            root.setOnApplyWindowInsetsListener((v, in) -> {
                android.graphics.Insets i = in.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
            int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            getWindow().getDecorView().getWindowInsetsController().setSystemBarsAppearance(dark ? 0 : light, light);
        }

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true); // für Zustimmungs-Fenster
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView v, int p) {
                load.setProgress(p);
                load.setVisibility(p >= 100 ? View.INVISIBLE : View.VISIBLE);
            }
        });
        web.setWebViewClient(new WebViewClient() {
            // Beendet Android den Anzeigeprozess (z. B. wenig Speicher), App weiterlaufen lassen
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                android.util.Log.w("TechTicker", "Anzeigeprozess beendet, crash=" + d.didCrash());
                ((android.view.ViewGroup) v.getParent()).removeView(v);
                v.destroy();
                web = null;
                finish();
                return true;
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                return !"https".equals(u.getScheme()); // keine App-Sprünge
            }
        });
        web.loadUrl(url);
    }

    @Override public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed();
    }

    @Override protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    @Override protected void onDestroy() {
        if (web != null) web.destroy();
        super.onDestroy();
    }
}
