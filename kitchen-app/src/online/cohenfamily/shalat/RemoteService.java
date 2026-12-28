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
import java.util.LinkedHashMap;
import java.util.Map;
import org.json.JSONException;
import org.json.JSONObject;

/** Presses the arrows, OK and Back for the phone. It does not read what is on the screen. */
public final class RemoteService extends AccessibilityService implements Line.Listener {
    static final int VERSION = 1;
    static final String BOARD = "de.ozerov.fully", NETFLIX = "com.netflix.ninja", KANBOX = "com.applicaster.il.ch1";

    static volatile RemoteService live;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final Map<String, Boolean> seen = new LinkedHashMap<String, Boolean>() {
        @Override protected boolean removeEldestEntry(Map.Entry<String, Boolean> e) { return size() > 300; }
    };
    private final BroadcastReceiver awake = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { connect(); }
    };
    private volatile Line line;
    private volatile long phoneAt;
    private volatile String front = "";

    @Override protected void onServiceConnected() {
        boolean first = live != this;
        live = this;
        connect();
        // after the stick slept the old connection only looks open
        if (first) registerReceiver(awake, new IntentFilter(Intent.ACTION_SCREEN_ON));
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
                if (event.equals("hello")) beat();
                else if (event.equals("cmd")) command(d.optString("id"), d.optString("name"), d.optLong("exp"));
            }
        });
    }

    private void command(String id, String name, long exp) {
        if (id.length() == 0 || id.length() > 40 || seen.put(id, true) != null) return;
        // a press that arrives late is dropped: running it now would press something else
        if (exp > 0 && System.currentTimeMillis() > exp) { ack(id, "late", false, ""); return; }
        if (name.equals("up")) press(id, 16);
        else if (name.equals("down")) press(id, 17);
        else if (name.equals("left")) press(id, 18);
        else if (name.equals("right")) press(id, 19);
        else if (name.equals("ok")) press(id, 20);
        else if (name.equals("back")) {
            if (BOARD.equals(front)) ack(id, "done", false, "הלוח כבר על המסך");
            else ack(id, "done", performGlobalAction(GLOBAL_ACTION_BACK), "");
        }
        else if (name.equals("volup")) volume(id, AudioManager.ADJUST_RAISE);
        else if (name.equals("voldown")) volume(id, AudioManager.ADJUST_LOWER);
        else if (name.equals("board")) open(id, BOARD, "הלוח חזר");
        else if (name.equals("netflix")) open(id, NETFLIX, "נפתח");
        else if (name.equals("kanbox")) open(id, KANBOX, "נפתח");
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

    private void open(final String id, final String app, final String done) {
        PackageManager pm = getPackageManager();
        Intent i = pm.getLeanbackLaunchIntentForPackage(app);
        if (i == null) i = pm.getLaunchIntentForPackage(app);
        if (i == null) { ack(id, "done", false, "האפליקציה לא מותקנת"); return; }
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        // the board is already running: bring that one back, never open a second one
        if (app.equals(BOARD)) i.addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        try {
            startActivity(i);
        } catch (RuntimeException e) {
            ack(id, "done", false, "לא נפתח");
            return;
        }
        final long until = System.currentTimeMillis() + 8000;
        main.post(new Runnable() {
            @Override public void run() {
                if (app.equals(front)) ack(id, "done", true, done);
                else if (System.currentTimeMillis() > until) ack(id, "done", false, "לא עלה על המסך");
                else main.postDelayed(this, 150);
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
            send("beat", new JSONObject().put("t", System.currentTimeMillis()).put("front", front).put("vol", volumeNow())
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
