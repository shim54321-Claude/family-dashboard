package online.cohenfamily.shalat;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Handler;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.MotionEvent;
import android.view.View;
import android.webkit.ConsoleMessage;
import android.webkit.CookieManager;
import android.webkit.JsResult;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.IOException;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONException;
import org.json.JSONObject;
import org.json.JSONTokener;

/**
 * Shows a channel's official live page on the whole screen.
 * Which page, how to fill the screen and when to press Play is decided by live.json and live.js on the family's site.
 */
final class Live {
    /** What is on now, for the phone: the channel, and opening / playing / stuck. */
    static volatile String channel = "", state = "";

    private static String script; // the last good copy

    private final Context c;
    private final FrameLayout box;
    private final Handler clock = new Handler();
    private WebView web;
    private View whole;
    private WebChromeClient.CustomViewCallback wholeDone;
    private JSONObject ch;
    private String id = "", trouble = "", home = "";
    private boolean touched;
    private int n, turn;
    private long began, played;

    Live(Context c, FrameLayout box) {
        this.c = c;
        this.box = box;
    }

    boolean on() { return web != null || id.length() > 0; }

    void open(final String want, final String cmd) {
        stop("הוחלף בלחיצה אחרת");
        final int mine = ++turn;
        id = cmd;
        channel = want;
        state = "opening";
        began = System.currentTimeMillis();
        box.setVisibility(View.VISIBLE);
        new Thread("live-list") {
            @Override public void run() {
                JSONObject l = null;
                String why = "";
                try {
                    l = Lists.get(0);
                    script = Web.text(Store.BASE + "live.js");
                } catch (IOException e) {
                    why = String.valueOf(e.getMessage());
                }
                final JSONObject found = l == null ? null : Lists.find(l, "channels", want);
                final String reason = l == null || script == null ? "רשימת הערוצים לא נטענה. " + why : found == null || found.optString("url").length() == 0 ? "הערוץ לא ברשימה" : "";
                clock.post(new Runnable() {
                    @Override public void run() {
                        if (mine != turn) return;
                        if (reason.length() > 0) end(false, reason); else show(found);
                    }
                });
            }
        }.start();
    }

    private void show(JSONObject channel) {
        ch = channel;
        n = 0;
        played = 0;
        trouble = home = "";
        touched = false;
        final WebView w;
        try {
            w = web = new WebView(c);
        } catch (RuntimeException e) {
            end(false, "אין בסטיק רכיב שמציג דפי אינטרנט");
            return;
        }
        w.setBackgroundColor(Color.BLACK);
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        if (ch.optString("ua").length() > 0) s.setUserAgentString(ch.optString("ua"));
        else if (ch.optBoolean("desktop")) {
            String ua = s.getUserAgentString();
            int at = ua.indexOf("Chrome/");
            String chrome = at < 0 ? "Chrome/140.0.0.0" : ua.substring(at).split(" ")[0];
            s.setUserAgentString("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) " + chrome + " Safari/537.36");
        }
        CookieManager.getInstance().setAcceptThirdPartyCookies(w, true);
        w.setWebViewClient(new WebViewClient() {
            // until the first touch every move is the site's own; after it an ad or a shop link may not take over the screen
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                String scheme = String.valueOf(r.getUrl().getScheme());
                if (!scheme.equals("https") && !scheme.equals("http")) return true;
                if (!r.isForMainFrame()) return false;
                String to = site(r.getUrl().getHost());
                if (!touched) { home = to; return false; }
                return !to.equals(home) && !to.equals(site(Uri.parse(ch.optString("url")).getHost()));
            }

            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame() && v == web) end(false, "הדף לא נפתח: " + e.getDescription());
            }

            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                if (v == web) end(false, "דף השידור נסגר באמצע");
                return true;
            }
        });
        w.setWebChromeClient(new WebChromeClient() {
            @Override public void onShowCustomView(View v, CustomViewCallback done) {
                if (whole != null) { done.onCustomViewHidden(); return; }
                whole = v;
                wholeDone = done;
                box.addView(v, new FrameLayout.LayoutParams(-1, -1));
            }

            @Override public void onHideCustomView() { closeWhole(); }

            @Override public void onPermissionRequest(PermissionRequest r) {
                // protected video only. Never the camera or the microphone
                for (String x : r.getResources()) if (x.equals(PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID)) {
                    r.grant(new String[]{x});
                    return;
                }
                r.deny();
            }

            @Override public boolean onJsAlert(WebView v, String url, String message, JsResult r) { r.cancel(); return true; }

            @Override public boolean onJsConfirm(WebView v, String url, String message, JsResult r) { r.cancel(); return true; }

            @Override public boolean onJsBeforeUnload(WebView v, String url, String message, JsResult r) { r.confirm(); return true; }

            @Override public boolean onConsoleMessage(ConsoleMessage m) {
                if (m.messageLevel() == ConsoleMessage.MessageLevel.ERROR) trouble = String.valueOf(m.message());
                return true;
            }

            @Override public Bitmap getDefaultVideoPoster() { return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888); }
        });
        box.addView(w, new FrameLayout.LayoutParams(-1, -1));
        Map<String, String> headers = new HashMap<String, String>();
        if (ch.optString("referer").length() > 0) headers.put("Referer", ch.optString("referer"));
        w.loadUrl(ch.optString("url"), headers);
        next(1500);
    }

    /** The last two parts of a host name: www.kan.org.il gives org.il, so Israeli two-part endings take three. */
    private static String site(String host) {
        host = String.valueOf(host);
        String[] p = host.split("\\.");
        int k = p.length;
        if (k < 2 || host.matches("[0-9.]+")) return host;
        boolean il = p[k - 1].equals("il") && k > 2;
        return il ? p[k - 3] + "." + p[k - 2] + "." + p[k - 1] : p[k - 2] + "." + p[k - 1];
    }

    private void next(long ms) {
        final int mine = turn;
        clock.postDelayed(new Runnable() { @Override public void run() { if (mine == turn && web != null) tick(); } }, ms);
    }

    private void tick() {
        final int mine = turn;
        JSONObject a = new JSONObject();
        try {
            a.put("n", ++n).put("age", System.currentTimeMillis() - began).put("music", ((AudioManager) c.getSystemService(Context.AUDIO_SERVICE)).isMusicActive()).put("ch", ch);
        } catch (JSONException e) {
            // cannot happen with these values
        }
        web.evaluateJavascript("(function(){try{" + script + "\nreturn shalat(" + a + ")}catch(e){return JSON.stringify({s:'err',note:String(e)})}})()", new ValueCallback<String>() {
            @Override public void onReceiveValue(String v) {
                if (mine != turn || web == null) return;
                JSONObject r = null;
                try {
                    Object o = new JSONTokener(String.valueOf(v)).nextValue();
                    r = o instanceof String ? new JSONObject((String) o) : null;
                } catch (JSONException e) {
                    // the page is between two addresses
                }
                answer(r == null ? new JSONObject() : r);
            }
        });
    }

    private void answer(JSONObject r) {
        String s = r.optString("s");
        long now = System.currentTimeMillis();
        if (s.equals("tap")) tap(r.optDouble("x", .5), r.optDouble("y", .5));
        if (s.equals("play")) {
            played = now;
            trouble = "";
            if (!state.equals("playing")) { state = "playing"; done(true, "משודר"); }
        } else if (state.equals("playing") ? now - played > 15000 : now - began > ch.optInt("wait", 45) * 1000L) {
            boolean was = state.equals("playing");
            state = "stuck";
            done(false, (was ? "השידור נעצר" : "הדף נפתח, אבל השידור לא התחיל") + " · " + r.optString("note") + (trouble.length() > 0 ? " · " + trouble : ""));
        }
        next(state.equals("playing") ? 4000 : 1000);
    }

    /** A real touch, so the page accepts it as a person's press. Places are parts of the page's width and height. */
    private void tap(double x, double y) {
        final WebView w = web;
        touched = true;
        final float px = (float) (x * w.getWidth()), py = (float) (y * w.getHeight());
        final long t = SystemClock.uptimeMillis();
        touch(w, t, t, MotionEvent.ACTION_DOWN, px, py);
        clock.postDelayed(new Runnable() { @Override public void run() { if (w == web) touch(w, t, t + 70, MotionEvent.ACTION_UP, px, py); } }, 70);
    }

    private static void touch(WebView w, long from, long at, int what, float x, float y) {
        MotionEvent e = MotionEvent.obtain(from, at, what, x, y, 0);
        e.setSource(InputDevice.SOURCE_TOUCHSCREEN);
        w.dispatchTouchEvent(e);
        e.recycle();
    }

    /** OK on the phone while a channel is on: the same as touching the middle of the picture. */
    boolean touchMiddle() {
        if (web == null) return false;
        tap(.5, .5);
        return true;
    }

    private void done(boolean ok, String note) {
        RemoteService s = RemoteService.live;
        String answered = id;
        id = "";
        if (s != null) s.liveSays(answered, ok, note);
    }

    private void end(boolean ok, String note) {
        state = ok ? state : "stuck";
        done(ok, note);
    }

    private void closeWhole() {
        if (whole == null) return;
        box.removeView(whole);
        whole = null;
        if (wholeDone != null) wholeDone.onCustomViewHidden();
        wholeDone = null;
    }

    void stop(String why) {
        turn++;
        clock.removeCallbacksAndMessages(null);
        closeWhole();
        if (web != null) {
            WebView w = web;
            web = null;
            box.removeView(w);
            w.stopLoading();
            w.loadUrl("about:blank");
            w.onPause();
            w.destroy();
        }
        channel = state = "";
        box.setVisibility(View.GONE);
        if (id.length() > 0) done(false, why);
    }
}
