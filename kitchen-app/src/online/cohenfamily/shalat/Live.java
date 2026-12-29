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
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONArray;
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

    private final Context c;
    private final FrameLayout box;
    private final Handler clock = new Handler();
    private WebView web;
    private View whole;
    private WebChromeClient.CustomViewCallback wholeDone;
    private JSONObject ch;
    private String id = "", trouble = "", home = "", script = "";
    private Trail trail = new Trail();
    /** What the page asks for and nobody sees: feeds, counters, adverts around the player. Parts of addresses, from the list. */
    private volatile String[] skip = {};
    /** Until the picture is here, pictures around it are not brought. */
    private volatile boolean bare;
    private volatile int skipped;
    private boolean touched;
    private int n, turn, handed;
    private long began, played, goneAt;

    Live(Context c, FrameLayout box) {
        this.c = c;
        this.box = box;
    }

    /** A channel has this screen, also when nothing of it is left to see. */
    boolean on() { return channel.length() > 0; }

    void open(final String want, String cmd, Trail t) {
        stop("הוחלף בלחיצה אחרת");
        final int mine = ++turn;
        id = cmd;
        channel = want;
        state = "opening";
        began = System.currentTimeMillis();
        trail = t == null ? new Trail() : t;
        trail.mark("screen");
        box.setVisibility(View.VISIBLE);
        // the list and the script were brought when the phone connected. A channel that is not in that copy may have been added since
        if (Lists.ready() && take(want, 86400000).length() == 0) return;
        new Thread("live-list") {
            @Override public void run() {
                String why = "";
                try {
                    Lists.get(0);
                    Lists.script(0);
                } catch (IOException e) {
                    why = String.valueOf(e.getMessage());
                }
                final String trouble = why;
                clock.post(new Runnable() {
                    @Override public void run() {
                        if (mine != turn) return;
                        trail.mark("list");
                        String reason = trouble.length() > 0 ? "רשימת הערוצים לא נטענה. " + trouble : take(want, Long.MAX_VALUE);
                        if (reason.length() > 0) end(reason);
                    }
                });
            }
        }.start();
    }

    /** Shows the channel from the copy of the list that is already here. Says what is missing. */
    private String take(String want, long age) {
        try {
            JSONObject l = Lists.get(age), found = Lists.find(l, "channels", want);
            if (found == null || found.optString("url").length() == 0) return "הערוץ לא ברשימה";
            script = Lists.script(age);
            JSONArray own = found.optJSONArray("skip"), all = own != null ? own : found.optBoolean("skip") ? l.optJSONArray("skip") : null;
            String[] s = new String[all == null ? 0 : all.length()];
            for (int i = 0; i < s.length; i++) s[i] = all.optString(i);
            skip = s;
            show(found);
            return "";
        } catch (IOException e) {
            return "רשימת הערוצים לא נטענה. " + e.getMessage();
        }
    }

    /** Is this address one of those that are not worth waiting for? "name.com" is that site with everything under it, "name.com/part" only addresses that begin so. */
    static boolean matches(String[] rules, String host, String path) {
        for (String r : rules) {
            int cut = r.indexOf('/');
            String h = cut < 0 ? r : r.substring(0, cut);
            if (h.length() > 0 && (host.equals(h) || host.endsWith("." + h)) && (cut < 0 || path.startsWith(r.substring(cut)))) return true;
        }
        return false;
    }

    private void show(JSONObject channel) {
        ch = channel;
        n = skipped = 0;
        played = 0;
        trouble = home = "";
        touched = false;
        bare = ch.optBoolean("bare");
        final WebView w;
        try {
            w = web = new WebView(c);
        } catch (RuntimeException e) {
            end("אין בסטיק רכיב שמציג דפי אינטרנט");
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

            // called for every file of the page, off the screen's thread. An empty file instead of one that nobody would see
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                if (r.isForMainFrame() || skip.length == 0 && !bare) return null;
                Map<String, String> h = r.getRequestHeaders();
                String accept = String.valueOf(h == null ? null : h.get("Accept"));
                if (!(bare && accept.startsWith("image/")) && !matches(skip, String.valueOf(r.getUrl().getHost()), String.valueOf(r.getUrl().getPath()))) return null;
                skipped++;
                String kind = accept.startsWith("image/") ? "image/gif" : accept.contains("text/html") ? "text/html" : accept.startsWith("text/css") ? "text/css" : "application/javascript";
                return new WebResourceResponse(kind, "utf-8", 200, "OK", Collections.singletonMap("Access-Control-Allow-Origin", "*"), new ByteArrayInputStream(new byte[0]));
            }

            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame() && v == web) end("הדף לא נפתח: " + e.getDescription());
            }

            // Android closes the page itself when the memory runs out. The channel is loaded again, but not over and over
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                if (v != web) return true;
                long now = SystemClock.elapsedRealtime();
                boolean often = goneAt > 0 && now - goneAt < 120000;
                goneAt = now;
                String want = Live.channel, cmd = id;
                closeWhole();
                web = null;
                box.removeView(v);
                v.destroy();
                if (often) { end("דף השידור נסגר כמה פעמים"); return true; }
                id = "";
                open(want, cmd, trail);
                trail.mark("page closed by itself");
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
        trail.mark("web");
        next(400);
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
            a.put("n", ++n).put("age", System.currentTimeMillis() - began).put("music", ((AudioManager) c.getSystemService(Context.AUDIO_SERVICE)).isMusicActive()).put("tell", !state.equals("playing")).put("ch", ch);
        } catch (JSONException e) {
            // cannot happen with these values
        }
        // the script is handed over once to every page, and after that only called
        web.evaluateJavascript("(function(){try{return window.__shalatGo?window.__shalatGo(" + a + "):'new'}catch(e){return JSON.stringify({s:'err',note:String(e)})}})()", new ValueCallback<String>() {
            @Override public void onReceiveValue(String v) {
                if (mine != turn || web == null) return;
                if ("\"new\"".equals(v)) {
                    web.evaluateJavascript("(function(){" + script + "\nwindow.__shalatGo=shalat})()", null);
                    if (++handed % 4 != 0) { next(60); return; }
                } else handed = 0;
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
        if (!state.equals("playing")) trail.mark(r.optString("stage"));
        if (s.equals("tap")) tap(r.optDouble("x", .5), r.optDouble("y", .5));
        if (s.equals("play")) {
            played = now;
            trouble = "";
            if (!state.equals("playing")) {
                state = "playing";
                bare = false;
                trail.add("skipped " + skipped);
                trail.add(r.optString("how"));
                done(true, "משודר");
            }
        } else if (state.equals("playing") ? now - played > 15000 : now - began > ch.optInt("wait", 45) * 1000L) {
            boolean was = state.equals("playing");
            state = "stuck";
            done(false, (was ? "השידור נעצר" : "הדף נפתח, אבל השידור לא התחיל") + " · " + r.optString("note") + (trouble.length() > 0 ? " · " + trouble : ""));
        }
        next(state.equals("playing") ? 4000 : state.equals("stuck") ? 1000 : Math.max(100, ch.optInt("look", 300)));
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
        if (s != null) s.liveSays(answered, ok, note, trail.toString());
    }

    private void end(String note) {
        boolean told = id.length() > 0;
        state = "stuck";
        done(false, note);
        // no page is left, only black: then the board is better
        RemoteService s = RemoteService.live;
        if (web == null && s != null) s.gaveUp(told ? "" : note);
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
