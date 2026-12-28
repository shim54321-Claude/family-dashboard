package online.cohenfamily.shalat;

import android.accessibilityservice.AccessibilityService;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.view.accessibility.AccessibilityEvent;
import java.io.FileDescriptor;
import java.io.IOException;
import java.io.PrintWriter;
import java.net.URISyntaxException;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;
import org.json.JSONObject;

/** Presses the arrows, OK and Back for the phone. It does not read what is on the screen. */
public final class RemoteService extends AccessibilityService implements Line.Listener {
    static final int VERSION = 2;
    static final String BOARD = "de.ozerov.fully", NETFLIX = "com.netflix.ninja", KANBOX = "com.applicaster.il.ch1";

    private static final String REPLACED = "הוחלף בלחיצה אחרת";

    static volatile RemoteService live;
    /** The channel that the phone asked for, until the screen takes it. */
    static volatile String wantLive, wantId;

    private final Handler main = new Handler(Looper.getMainLooper());
    /** Requests to Fully and to the site, one after the other and off the screen's thread. */
    private final ExecutorService jobs = Executors.newSingleThreadExecutor();
    private final Map<String, Boolean> seen = new LinkedHashMap<String, Boolean>() {
        @Override protected boolean removeEldestEntry(Map.Entry<String, Boolean> e) { return size() > 300; }
    };
    private final BroadcastReceiver awake = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { connect(); }
    };
    /** Grows with every press that changes what is on the screen. Whatever an older press still wanted to do is dropped. */
    private volatile int turn;
    private volatile Line line;
    private volatile long phoneAt;
    private volatile String front = "";

    @Override protected void onServiceConnected() {
        boolean first = live != this;
        live = this;
        connect();
        // after the stick slept the old connection only looks open
        if (first) registerReceiver(awake, new IntentFilter(Intent.ACTION_SCREEN_ON));
        jobs.execute(new Runnable() { @Override public void run() { Update.started(RemoteService.this); } });
        look();
    }

    /** Asks Fully whether the kiosk is locked, and tells the phone if that changed. */
    void look() {
        jobs.execute(new Runnable() {
            @Override public void run() {
                String was = Kiosk.state + Kiosk.locked;
                Kiosk.look(RemoteService.this);
                Lists.allow(RemoteService.this);
                // right after the service starts it has not seen any window change yet
                if (front.length() == 0) front = Kiosk.front;
                if (!was.equals(Kiosk.state + Kiosk.locked) && hasPhone()) beat();
            }
        });
    }

    /** For the installer: "dumpsys activity service" shows these lines. No password and no code are in them. */
    @Override protected void dump(FileDescriptor fd, PrintWriter w, String[] args) {
        w.println("shalat v=" + VERSION + " line=" + isUp() + " kiosk=" + Kiosk.state + " locked=" + Kiosk.locked + " front=" + front + " live=" + Live.channel + ":" + Live.state + " said=" + Kiosk.said);
    }

    @Override public boolean onUnbind(Intent intent) {
        disconnect();
        return super.onUnbind(intent);
    }

    @Override public void onDestroy() {
        disconnect();
        super.onDestroy();
    }

    private void disconnect() {
        if (live == this) {
            live = null;
            unregisterReceiver(awake);
        }
        if (line != null) line.close();
        line = null;
    }

    /** Opens the line, or opens it again after a new code was made. */
    void connect() {
        if (line != null) line.close();
        phoneAt = 0;
        line = new Line(Store.HOST, 443, true, Store.API_KEY, "kitchen-tv-" + Store.key(this), this);
        line.start();
    }

    boolean isUp() {
        Line l = line;
        return l != null && l.isUp();
    }

    boolean hasPhone() { return System.currentTimeMillis() - phoneAt < 15000; }

    @Override public void onInterrupt() { }

    @Override public void onAccessibilityEvent(AccessibilityEvent e) {
        if (e.getEventType() != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED || e.getPackageName() == null) return;
        String name = e.getPackageName().toString(), cls = String.valueOf(e.getClassName());
        if (name.equals("android") || name.equals("com.android.systemui") || cls.contains("InputMethod") || cls.contains("SoftInputWindow")) return;
        if (name.equals(front)) return;
        front = name;
        if (hasPhone()) beat();
    }

    @Override public void onEvent(final String event, final JSONObject d) {
        phoneAt = System.currentTimeMillis();
        main.post(new Runnable() {
            @Override public void run() {
                if (live != RemoteService.this) return;
                if (event.equals("hello")) {
                    beat();
                    if (System.currentTimeMillis() - Kiosk.at > 12000) look();
                } else if (event.equals("cmd")) command(d.optString("id"), d.optString("name"), d.optString("arg"), d.optLong("exp"));
            }
        });
    }

    private void command(final String id, String name, String arg, long exp) {
        if (id.length() == 0 || id.length() > 40 || seen.put(id, true) != null) return;
        // a press that arrives late is dropped: running it now would press something else
        if (exp > 0 && System.currentTimeMillis() > exp) { ack(id, "late", false, ""); return; }
        MainActivity a = MainActivity.now;
        if (name.equals("ok") && a != null && Live.channel.length() > 0) ack(id, "done", a.touchMiddle(), "נגיעה באמצע");
        else if (name.equals("up")) press(id, 16);
        else if (name.equals("down")) press(id, 17);
        else if (name.equals("left")) press(id, 18);
        else if (name.equals("right")) press(id, 19);
        else if (name.equals("ok")) press(id, 20);
        else if (name.equals("back")) {
            if (BOARD.equals(front)) ack(id, "done", false, "הלוח כבר על המסך");
            else if (Live.channel.length() > 0) board(id);
            else ack(id, "done", performGlobalAction(GLOBAL_ACTION_BACK), "");
        }
        else if (name.equals("volup")) volume(id, AudioManager.ADJUST_RAISE);
        else if (name.equals("voldown")) volume(id, AudioManager.ADJUST_LOWER);
        else if (name.equals("board")) board(id);
        else if (name.equals("live")) channel(id, arg);
        else if (name.equals("lock")) lock(id, true);
        else if (name.equals("unlock")) lock(id, false);
        else if (name.equals("update")) {
            ack(id, "got", true, "");
            turn++; // a question may come up on the screen: the board does not jump back over it
            new Thread("update") {
                @Override public void run() {
                    Update.run(RemoteService.this, new Update.Listener() {
                        @Override public void say(boolean ok, String note) { ack(id, "done", ok, note); }
                    });
                }
            }.start();
        }
        else if (name.equals("netflix")) open(id, NETFLIX, "", "נפתח");
        else if (name.equals("kanbox")) open(id, KANBOX, "", "נפתח");
        else if (name.equals("app")) listed(id, arg);
    }

    /** Opens an app from the family's list. Only from the list, so that a phone link that got lost cannot open the settings. */
    private void listed(final String id, final String want) {
        jobs.execute(new Runnable() {
            @Override public void run() {
                JSONObject a = null;
                String why = "האפליקציה לא ברשימה";
                try {
                    // a line that was added a moment ago is not in the copy that is kept here
                    for (long age = 600000; a == null && age >= 0; age -= 600000) {
                        JSONObject all = Lists.get(age);
                        a = Lists.find(all, "apps", want);
                        if (a == null) a = Lists.find(all, "channels", want);
                    }
                } catch (IOException e) {
                    why = "רשימת האפליקציות לא נטענה";
                }
                final String app = a == null ? "" : a.optString("app"), uri = a == null ? "" : a.optString("intent"), no = why;
                main.post(new Runnable() {
                    @Override public void run() { if (app.length() == 0) ack(id, "done", false, no); else open(id, app, uri, "נפתח"); }
                });
            }
        });
    }

    /** Android's own arrow and OK actions. They exist from Android 13. */
    private void press(String id, int action) {
        if (Build.VERSION.SDK_INT < 33) { ack(id, "done", false, "צריך אנדרואיד 13 ומעלה"); return; }
        boolean ok = performGlobalAction(action);
        ack(id, "done", ok, ok ? "" : "המסך לא קיבל את הלחיצה");
    }

    private void volume(String id, int way) {
        AudioManager a = (AudioManager) getSystemService(AUDIO_SERVICE);
        try {
            a.adjustStreamVolume(AudioManager.STREAM_MUSIC, way, AudioManager.FLAG_SHOW_UI);
        } catch (SecurityException e) {
            ack(id, "done", false, "המכשיר לא מרשה לשנות קול");
            return;
        }
        ack(id, "done", true, "קול " + volumeNow());
        beat();
    }

    private int volumeNow() {
        AudioManager a = (AudioManager) getSystemService(AUDIO_SERVICE);
        int max = a.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
        return max > 0 ? Math.round(a.getStreamVolume(AudioManager.STREAM_MUSIC) * 100f / max) : -1;
    }

    private Intent launch(String app) {
        PackageManager pm = getPackageManager();
        Intent i = pm.getLeanbackLaunchIntentForPackage(app);
        if (i == null) i = pm.getLaunchIntentForPackage(app);
        return i == null ? null : i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }

    private boolean go(Intent i) {
        try {
            startActivity(i);
            return true;
        } catch (RuntimeException e) {
            return false;
        }
    }

    /** A channel that was asked for and did not come up yet is not wanted any more. */
    private int next() {
        if (wantLive != null) {
            wantLive = null;
            ack(wantId, "done", false, REPLACED);
        }
        return ++turn;
    }

    /** Opens an app through Fully, so that a locked kiosk lets it stay. Without Fully's password it is opened directly. */
    private void open(final String id, final String app, final String uri, final String done) {
        Intent plain = launch(app), exact = null;
        if (plain == null) { ack(id, "done", false, "האפליקציה לא מותקנת"); return; }
        if (uri.length() > 0) try {
            exact = Intent.parseUri(uri, Intent.URI_INTENT_SCHEME).setPackage(app).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        } catch (URISyntaxException e) {
            ack(id, "done", false, "כתובת לא תקינה ברשימה");
            return;
        }
        final Intent i = exact == null ? plain : exact;
        final int mine = next();
        if (exact == null && app.equals(front)) { ack(id, "done", true, done); return; }
        ack(id, "got", true, "");
        jobs.execute(new Runnable() {
            @Override public void run() {
                final boolean asked = mine == turn && (uri.length() > 0 ? Kiosk.startIntent(RemoteService.this, i.toUri(Intent.URI_INTENT_SCHEME)) : Kiosk.start(RemoteService.this, app));
                main.post(new Runnable() {
                    @Override public void run() {
                        if (!asked && mine == turn) go(i);
                        watch(mine, id, app, done, asked ? i : null);
                    }
                });
            }
        });
    }

    /** Waits for the app to come up. If Fully was asked and nothing came, asks it the other way, and then opens it directly. */
    private void watch(final int mine, final String id, final String app, final String done, final Intent again) {
        final long from = System.currentTimeMillis();
        main.post(new Runnable() {
            private int tries;

            @Override public void run() {
                long gone = System.currentTimeMillis() - from;
                // nothing has changed on the screen since the service started: it was there all along
                if (front.length() == 0 && gone > 2000) front = app;
                if (app.equals(front)) { ack(id, "done", true, done); return; }
                if (mine != turn) { ack(id, "done", false, REPLACED); return; }
                if (gone > 10000) { ack(id, "done", false, "לא עלה על המסך"); return; }
                if (again != null && tries == 0 && gone > 3500) {
                    tries = 1;
                    jobs.execute(new Runnable() { @Override public void run() { if (mine == turn) Kiosk.startIntent(RemoteService.this, again.toUri(Intent.URI_INTENT_SCHEME)); } });
                } else if (again != null && tries == 1 && gone > 6500) {
                    tries = 2;
                    go(again);
                }
                main.postDelayed(this, 120);
            }
        });
    }

    private void board(final String id) {
        Intent i = launch(BOARD);
        if (i == null) { ack(id, "done", false, "Fully לא מותקן"); return; }
        final int mine = next();
        // the board is already running: bring that one back, never open a second one
        final Intent back = i.addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        go(back);
        // an app that was still on its way up may cover the board again
        Runnable sure = new Runnable() {
            @Override public void run() {
                if (mine != turn || BOARD.equals(front)) return;
                go(back);
                jobs.execute(new Runnable() { @Override public void run() { if (mine == turn) Kiosk.front(RemoteService.this); } });
            }
        };
        main.postDelayed(sure, 2500);
        watch(mine, id, BOARD, "הלוח חזר", null);
    }

    /** Shows a channel on this app's own screen. */
    private void channel(final String id, String want) {
        if (!want.matches("[a-z0-9]{2,12}")) { ack(id, "done", false, "ערוץ לא מוכר"); return; }
        final int mine = next();
        ack(id, "got", true, "");
        wantId = id;
        wantLive = want;
        MainActivity a = MainActivity.now;
        if (a != null) { a.takeLive(); return; }
        final Intent me = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        jobs.execute(new Runnable() {
            @Override public void run() { if (mine == turn && !Kiosk.start(RemoteService.this, getPackageName())) go(me); }
        });
        // Fully said yes and nothing came up: open it directly, and in the end say so
        main.postDelayed(new Runnable() {
            private boolean tried;

            @Override public void run() {
                if (mine != turn || wantLive == null) return;
                if (tried) { wantLive = null; ack(id, "done", false, "מסך השידור לא נפתח"); return; }
                tried = true;
                go(me);
                main.postDelayed(this, 6000);
            }
        }, 4000);
    }

    /** The channel screen reports how it went. A report without a press behind it only updates the phone. */
    void liveSays(String id, boolean ok, String note) {
        if (id.length() > 0) ack(id, "done", ok, note.length() > 300 ? note.substring(0, 300) : note);
        beat();
    }

    private void lock(final String id, final boolean on) {
        if (!on) turn++; // whoever unlocks is about to open something: the board does not jump back over it
        jobs.execute(new Runnable() {
            @Override public void run() {
                boolean ok = Kiosk.lock(RemoteService.this, on);
                String why = Kiosk.state.equals(Kiosk.NONE) ? "סיסמת הקיוסק לא הוקלדה בהתקנה" : Kiosk.state.equals(Kiosk.WRONG) ? "סיסמת הקיוסק לא נכונה"
                        : Kiosk.state.equals(Kiosk.SILENT) ? "הקיוסק לא עונה" : "הקיוסק לא ביצע";
                ack(id, "done", ok, ok ? on ? "המסך נעול" : "המסך משוחרר" : why);
                beat();
            }
        });
    }

    private void ack(String id, String step, boolean ok, String note) {
        try {
            send("ack", new JSONObject().put("id", id).put("step", step).put("ok", ok).put("note", note));
        } catch (JSONException e) {
            // cannot happen with these values
        }
    }

    private void beat() {
        try {
            send("beat", new JSONObject().put("v", VERSION).put("t", System.currentTimeMillis()).put("front", front).put("vol", volumeNow())
                    .put("kiosk", Kiosk.state).put("locked", Kiosk.locked == null ? JSONObject.NULL : Kiosk.locked).put("live", Live.channel).put("liveState", Live.state)
                    .put("arrows", Build.VERSION.SDK_INT >= 33).put("about", "אפליקציה " + VERSION + " · Android " + Build.VERSION.RELEASE + " · " + Build.MODEL));
        } catch (JSONException e) {
            // cannot happen with these values
        }
    }

    private void send(String event, JSONObject data) {
        Line l = line;
        if (l != null) l.send(event, data);
    }
}
