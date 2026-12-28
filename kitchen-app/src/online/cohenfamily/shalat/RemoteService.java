package online.cohenfamily.shalat;

import android.accessibilityservice.AccessibilityService;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.KeyEvent;
import android.view.accessibility.AccessibilityEvent;
import java.io.FileDescriptor;
import java.io.IOException;
import java.io.PrintWriter;
import java.net.URISyntaxException;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Presses the arrows, OK and Back for the phone, opens apps and channels, and brings the board back.
 * While the kiosk is locked it also watches the door: only what the phone opened may stay over the board.
 * It does not read what is on the screen, only which app is in front.
 */
public final class RemoteService extends AccessibilityService implements Line.Listener {
    static final int VERSION = 3;
    static final String BOARD = "de.ozerov.fully", NETFLIX = "com.netflix.ninja", KANBOX = "com.applicaster.il.ch1";

    private static final String REPLACED = "הוחלף בלחיצה אחרת";

    static volatile RemoteService live;
    /** The channel that the phone asked for, until the screen takes it. */
    static volatile String wantLive, wantId;

    private final Handler main = new Handler(Looper.getMainLooper());
    /** Requests to Fully, one after the other and off the screen's thread. They stay on the stick, so they are quick. */
    private final ExecutorService jobs = Executors.newSingleThreadExecutor();
    /** Requests to the family's site. They may take long when the internet is bad, and nothing else waits for them. */
    private final ExecutorService site = Executors.newSingleThreadExecutor();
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
    /** The app that the phone opened: it may stay over the board while the kiosk is locked, until the board is back. */
    private volatile String allowed = "";
    /** That app has already been in front. Until then the board under it does not end the permission. */
    private volatile boolean came;
    private volatile long allowedAt;
    /** How many times something that the phone did not open was closed, for the tests. */
    private int closed;
    /** The apps on the phone's list that are not on this stick, as a JSON list. */
    private volatile String gone = "[]";
    private final AudioManager.OnAudioFocusChangeListener deaf = new AudioManager.OnAudioFocusChangeListener() {
        @Override public void onAudioFocusChange(int change) { }
    };
    /** The kiosk may have been locked while something else was already in front, or may not have answered in time. */
    private final Runnable patrol = new Runnable() {
        @Override public void run() {
            if (BOARD.equals(front) && !coming()) allow("", false);
            guard();
            main.postDelayed(this, 15000);
        }
    };

    @Override protected void onServiceConnected() {
        boolean first = live != this;
        live = this;
        connect();
        if (first) {
            // after the stick slept the old connection only looks open
            registerReceiver(awake, new IntentFilter(Intent.ACTION_SCREEN_ON));
            // if this app was replaced or restarted in the middle of a film, the film goes on. After a power cut nothing is allowed
            if (SystemClock.elapsedRealtime() < 300000) Store.opened(this, "");
            allowed = Store.opened(this);
            came = allowed.length() > 0;
            main.postDelayed(patrol, 15000);
        }
        jobs.execute(new Runnable() { @Override public void run() { Update.started(RemoteService.this); } });
        look();
    }

    /** Asks Fully whether the kiosk is locked, and tells the phone if that changed. */
    void look() {
        jobs.execute(new Runnable() {
            @Override public void run() {
                final String was = Kiosk.state + Kiosk.locked;
                Kiosk.look(RemoteService.this);
                main.post(new Runnable() {
                    @Override public void run() {
                        // right after the service starts it has not seen any window change yet
                        if (front.length() == 0) arrived(Kiosk.front);
                        if (!was.equals(Kiosk.state + Kiosk.locked) && hasPhone()) beat();
                    }
                });
                site.execute(new Runnable() {
                    @Override public void run() {
                        Lists.refresh(RemoteService.this);
                        String now = Lists.gone(RemoteService.this);
                        if (now.equals(gone)) return;
                        gone = now;
                        if (hasPhone()) beat();
                    }
                });
            }
        });
    }

    /** For the installer: "dumpsys activity service" shows these lines. No password and no code are in them. */
    @Override protected void dump(FileDescriptor fd, PrintWriter w, String[] args) {
        w.println("shalat v=" + VERSION + " line=" + isUp() + " kiosk=" + Kiosk.state + " locked=" + Kiosk.locked + " front=" + front + " allowed=" + allowed + " closed=" + closed + " gone=" + gone + " live=" + Live.channel + ":" + Live.state + " said=" + Kiosk.said);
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
            main.removeCallbacks(patrol);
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
        if (!passing(name, cls)) arrived(name);
    }

    /**
     * A window that only lies over an app for a moment: the sound bar, a keyboard, a question about a permission,
     * a message from the TV itself, the screen saver. The screen of an app always comes with that screen's own name,
     * and a window of these kinds comes with the name of the part of Android that draws it.
     */
    private boolean passing(String name, String cls) {
        return name.equals("android") || name.equals("com.android.systemui") || name.endsWith(".permissioncontroller")
                || cls.startsWith("android.widget.") || cls.startsWith("android.view.") || cls.startsWith("android.app.") && cls.endsWith("Dialog")
                || cls.contains("InputMethod") || cls.contains("SoftInputWindow") || cls.endsWith("DreamActivity")
                || name.equals("com.google.android.gms") && allowed.length() > 0;
    }

    private void arrived(String name) {
        if (name.length() == 0 || name.equals(front)) return;
        front = name;
        if (name.equals(allowed)) came = true;
        else if (name.equals(BOARD) && (came || !coming())) allow("", false);
        guard();
        if (hasPhone()) beat();
    }

    /** The phone opened this app. Nothing = from now on only the board. An app that is in front may be asked to start afresh, on another page. */
    private void allow(String app, boolean afresh) {
        came = !afresh && app.length() > 0 && app.equals(front);
        allowedAt = System.currentTimeMillis();
        if (app.equals(allowed)) return;
        allowed = app;
        Store.opened(this, app);
    }

    /** The phone has just asked for an app, and it is on its way up. */
    private boolean coming() { return allowed.length() > 0 && !came && System.currentTimeMillis() - allowedAt < 12000; }

    private boolean may(String app) {
        return app.length() == 0 || app.equals(BOARD) || app.equals(allowed) || coming()
                // the installer shows the code to scan
                || app.equals(getPackageName()) && System.currentTimeMillis() - MainActivity.installed < 180000;
    }

    /**
     * While the kiosk is locked, brings the board back over anything that the phone did not open.
     * Fully itself lets an app stay if it once opened it for the phone, and then the app's own key on the remote would open it again.
     */
    private void guard() {
        final String who = front;
        final int mine = turn;
        if (may(who)) return;
        jobs.execute(new Runnable() {
            @Override public void run() {
                if (mine != turn || !who.equals(front)) return;
                Kiosk.look(RemoteService.this);
                // only when it is surely locked: whoever left with the code or unlocked it is not thrown back
                if (!Boolean.TRUE.equals(Kiosk.locked)) return;
                main.post(new Runnable() {
                    @Override public void run() {
                        if (mine != turn || !who.equals(front) || may(who)) return;
                        closed++;
                        turn++;
                        allow("", false);
                        quiet();
                        bring(true);
                    }
                });
            }
        });
    }

    /** Stops the sound of a film that was closed in the middle. An app should stop by itself; this is for one that does not. */
    private void quiet() {
        final AudioManager a = (AudioManager) getSystemService(AUDIO_SERVICE);
        final int mine = turn;
        for (int wait : new int[]{0, 1500, 4000}) main.postDelayed(new Runnable() {
            @Override public void run() {
                if (mine != turn || !a.isMusicActive()) return;
                long t = SystemClock.uptimeMillis();
                a.dispatchMediaKeyEvent(new KeyEvent(t, t, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_MEDIA_PAUSE, 0));
                a.dispatchMediaKeyEvent(new KeyEvent(t, t, KeyEvent.ACTION_UP, KeyEvent.KEYCODE_MEDIA_PAUSE, 0));
                a.requestAudioFocus(deaf, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
                a.abandonAudioFocus(deaf);
            }
        }, wait);
    }

    @Override public void onEvent(final String event, final JSONObject d) {
        phoneAt = System.currentTimeMillis();
        main.post(new Runnable() {
            @Override public void run() {
                if (live != RemoteService.this) return;
                if (event.equals("hello")) {
                    beat();
                    if (System.currentTimeMillis() - Kiosk.at > 12000) look();
                } else if (event.equals("cmd")) command(d.optString("id"), d.optString("name"), d.optString("arg"), d.optString("text"), d.optLong("exp"));
            }
        });
    }

    private void command(final String id, String name, String arg, String text, long exp) {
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
            else if (Live.channel.length() > 0) board(id, false);
            else ack(id, "done", performGlobalAction(GLOBAL_ACTION_BACK), "");
        }
        else if (name.equals("volup")) volume(id, AudioManager.ADJUST_RAISE);
        else if (name.equals("voldown")) volume(id, AudioManager.ADJUST_LOWER);
        else if (name.equals("board") || name.equals("lock")) board(id, true);
        else if (name.equals("live")) channel(id, arg);
        else if (name.equals("unlock")) unlock(id);
        else if (name.equals("code")) code(id, arg);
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
        else if (name.equals("app")) listed(id, arg, null);
        else if (name.equals("find")) listed(id, arg, text.trim());
    }

    /**
     * Opens an app from the family's list. Only from the list, so that a phone link that got lost cannot open the settings.
     * With a text it opens the app on that text: the list says how, and {q} in it is the place of the text.
     */
    private void listed(final String id, final String want, final String text) {
        if (text != null && (text.length() == 0 || text.length() > 100)) { ack(id, "done", false, "לא נכתב מה לחפש"); return; }
        site.execute(new Runnable() {
            @Override public void run() {
                JSONObject a = null;
                String why = "האפליקציה לא ברשימה";
                try {
                    // a line that was added a moment ago is not in the copy that is kept here
                    for (long age = 600000; a == null && age >= 0; age -= 600000) {
                        JSONObject all = Lists.get(age);
                        a = Lists.find(all, text == null ? "apps" : "find", want);
                        if (a == null && text == null) a = Lists.find(all, "channels", want);
                    }
                } catch (IOException e) {
                    why = "רשימת האפליקציות לא נטענה";
                }
                final String app = a == null ? "" : a.optString("app"), uri = a == null ? "" : text == null ? a.optString("intent") : a.optString("intent").replace("{q}", Uri.encode(text)), no = why;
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
        allow(app, exact != null);
        if (exact == null && app.equals(front)) { ack(id, "done", true, done); return; }
        ack(id, "got", true, "");
        jobs.execute(new Runnable() {
            @Override public void run() {
                // Fully may not find the main screen of an app that is made only for TVs. Then it gets that screen's exact name
                final boolean asked = mine == turn && (uri.length() == 0 && Kiosk.start(RemoteService.this, app) || Kiosk.startIntent(RemoteService.this, i.toUri(Intent.URI_INTENT_SCHEME)));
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
            private boolean asked;

            @Override public void run() {
                long gone = System.currentTimeMillis() - from;
                // nothing has changed on the screen since the service started: it was there all along
                if (front.length() == 0 && gone > 2000) front = app;
                if (app.equals(front)) { ack(id, "done", true, done); return; }
                if (mine != turn) { ack(id, "done", false, REPLACED); return; }
                if (gone > 10000) { ack(id, "done", false, "לא עלה על המסך"); allow("", false); guard(); return; }
                if (gone > 2500 && !asked) { asked = true; ask(app); }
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

    /** Closes whatever is open, also in the middle of a film: the board comes back over it, the sound stops and the kiosk is locked. */
    private void board(final String id, final boolean lock) {
        if (launch(BOARD) == null) { ack(id, "done", false, "Fully לא מותקן"); return; }
        final int mine = next();
        allow("", false);
        quiet();
        bring(false);
        final String[] shut = {lock ? null : ""}; // nothing yet, "" = no complaint, or why it is not locked
        if (lock) jobs.execute(new Runnable() {
            @Override public void run() {
                final String why = shut(mine);
                main.post(new Runnable() { @Override public void run() { shut[0] = why; } });
            }
        });
        final long from = System.currentTimeMillis();
        main.post(new Runnable() {
            @Override public void run() {
                long gone = System.currentTimeMillis() - from;
                if (front.length() == 0 && gone > 2000) arrived(BOARD);
                boolean back = BOARD.equals(front), late = gone > 11000;
                if (!back && mine != turn) { ack(id, "done", false, REPLACED); return; }
                if (!late && (!back || shut[0] == null)) { main.postDelayed(this, 120); return; }
                String why = shut[0] == null ? "הקיוסק לא עונה" : shut[0];
                boolean none = Kiosk.state.equals(Kiosk.NONE);
                ack(id, "done", back && (none || why.length() == 0), !back ? "לא עלה על המסך" : none || !lock ? "הלוח חזר" : why.length() == 0 ? "הלוח חזר והמסך נעול" : "הלוח חזר, אבל המסך לא ננעל: " + why);
                beat();
            }
        });
    }

    /** Locks the kiosk if it is not locked yet. Fully may still be on its way up, so it is asked a few times. */
    private String shut(int mine) {
        for (int i = 0; ; i++) {
            Kiosk.look(this);
            if (Boolean.TRUE.equals(Kiosk.locked) || Kiosk.state.equals(Kiosk.OK) && Kiosk.lock(this, true)) return "";
            if (i == 3 || mine != turn || Kiosk.state.equals(Kiosk.NONE) || Kiosk.state.equals(Kiosk.WRONG)) return Kiosk.why();
            try { Thread.sleep(1200); } catch (InterruptedException e) { return Kiosk.why(); }
        }
    }

    /** Brings the board to the front. If nobody pressed for it, it comes a second time only while the kiosk is still locked. */
    private void bring(final boolean guarding) {
        Intent i = launch(BOARD);
        if (i == null) return;
        final int mine = turn;
        // the board is already running: bring that one back, never open a second one
        final Intent back = i.addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        go(back);
        // an app that was still on its way up may cover the board again
        final Runnable again = new Runnable() {
            @Override public void run() {
                if (mine != turn || BOARD.equals(front)) return;
                go(back);
                jobs.execute(new Runnable() { @Override public void run() { if (mine == turn) Kiosk.front(RemoteService.this); } });
                ask(BOARD);
            }
        };
        main.postDelayed(new Runnable() {
            @Override public void run() {
                if (mine != turn || BOARD.equals(front)) return;
                if (!guarding) { again.run(); return; }
                jobs.execute(new Runnable() {
                    @Override public void run() {
                        Kiosk.look(RemoteService.this);
                        if (Boolean.TRUE.equals(Kiosk.locked)) main.post(again);
                    }
                });
            }
        }, 2500);
    }

    /** If this app should be in front by now and no window change was heard, Fully may know better. */
    private void ask(final String app) {
        jobs.execute(new Runnable() {
            @Override public void run() {
                Kiosk.look(RemoteService.this);
                if (app.equals(Kiosk.front)) main.post(new Runnable() { @Override public void run() { arrived(app); } });
            }
        });
    }

    /** Shows a channel on this app's own screen. */
    private void channel(final String id, String want) {
        if (!want.matches("[a-z0-9]{2,12}")) { ack(id, "done", false, "ערוץ לא מוכר"); return; }
        final int mine = next();
        allow(getPackageName(), false);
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
                if (tried) { wantLive = null; ack(id, "done", false, "מסך השידור לא נפתח"); allow("", false); guard(); return; }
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

    private void unlock(final String id) {
        turn++; // whoever unlocks is about to open something: the board does not jump back over it
        jobs.execute(new Runnable() {
            @Override public void run() {
                boolean ok = Kiosk.lock(RemoteService.this, false);
                ack(id, "done", ok, ok ? "המסך משוחרר" : Kiosk.why());
                beat();
            }
        });
    }

    /** Changes the code that lets a person leave the kiosk at the TV. The code itself is never kept, shown or sent back. */
    private void code(final String id, final String pin) {
        if (!pin.matches("[0-9]{4,8}")) { ack(id, "done", false, "הקוד צריך להיות 4 עד 8 ספרות"); return; }
        ack(id, "got", true, "");
        jobs.execute(new Runnable() {
            @Override public void run() {
                boolean ok = Kiosk.pin(RemoteService.this, pin);
                ack(id, "done", ok, ok ? "הקוד הוחלף" : Kiosk.why());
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
                    .put("kiosk", Kiosk.state).put("locked", Kiosk.locked == null ? JSONObject.NULL : Kiosk.locked).put("live", Live.channel).put("liveState", Live.state).put("gone", new JSONArray(gone))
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
