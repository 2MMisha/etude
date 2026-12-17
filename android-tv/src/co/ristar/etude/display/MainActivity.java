package co.ristar.etude.display;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.KeyEvent;
import android.view.WindowManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** The studio TV: /display/ full screen. Sign-in is the page's own form, kept by the WebView. */
public class MainActivity extends Activity {
    static final String URL = "https://etude.ristar.co/display/";
    static final long HOLD_MS = 2000;   // hold Back this long to open the apps screen
    static final long RETRY_MS = 30000; // page failed to load (no internet): try again after

    private WebView web;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private long backDown = 0;
    private boolean backFired = false;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);                  // the Supabase session lives in localStorage
        s.setMediaPlaybackRequiresUserGesture(false);  // videos start by themselves
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) retry();
            }
        });
        setContentView(web);
        if (saved == null) web.loadUrl(URL); else web.restoreState(saved);
    }

    private void retry() {
        handler.removeCallbacksAndMessages(null);
        handler.postDelayed(() -> web.loadUrl(URL), RETRY_MS);
    }

    /** Back does nothing on a short press; held for HOLD_MS it opens the apps screen. */
    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        if (e.getKeyCode() != KeyEvent.KEYCODE_BACK) return super.dispatchKeyEvent(e);
        if (e.getAction() == KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0) {
            backDown = e.getEventTime(); backFired = false;
        } else if (backDown > 0 && !backFired && e.getEventTime() - backDown >= HOLD_MS) {
            // a held key repeats on most remotes; the release catches those that don't
            backFired = true;
            startActivity(new Intent(this, AppsActivity.class));
        }
        if (e.getAction() == KeyEvent.ACTION_UP) backDown = 0;
        return true;
    }

    @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }
    @Override protected void onPause() { super.onPause(); web.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onDestroy() { handler.removeCallbacksAndMessages(null); web.destroy(); super.onDestroy(); }
}
