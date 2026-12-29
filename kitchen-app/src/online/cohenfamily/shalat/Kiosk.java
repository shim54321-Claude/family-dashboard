package online.cohenfamily.shalat;

import android.content.Context;
import android.os.SystemClock;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.ConnectException;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URLEncoder;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Asks Fully, which runs on this same stick, to open an app or to lock and unlock the kiosk.
 * A locked kiosk throws out every app it did not open itself, so it has to be the one that opens them.
 * The request never leaves the stick: the address is always 127.0.0.1.
 */
final class Kiosk {
    static final String NONE = "none", SILENT = "silent", WRONG = "wrong", OK = "ok";

    /** none = no password was typed, silent = Fully does not answer, wrong = it refuses the password, ok = works. */
    static volatile String state = NONE;
    static volatile Boolean locked;
    static volatile long at;
    /** The app that Fully sees in front. */
    static volatile String front = "";
    /** When Fully itself was started, in its own words. */
    private static String started = "";
    /** Nobody was at its door. One that is only slow to answer is not down. */
    private static volatile boolean closed;
    private static boolean down;
    /** Since when it has not been answering, in the stick's running time. 0 = it answers. */
    static volatile long silent;
    /** When it was noticed here that Fully had been closed and started again, in the stick's own running time. 0 = not since this app is here. */
    static volatile long restarted;
    /** How much of the stick's memory is free, in percents. -1 = not known. */
    static volatile int free = -1;
    /** The first words of its last answer, for finding out what is wrong. Never the password. */
    static volatile String said = "";

    private static JSONObject call(Context c, String cmd, String... more) {
        String password = Store.kioskPassword(c);
        at = System.currentTimeMillis();
        if (password.length() == 0) { state = NONE; said = ""; return null; }
        try {
            StringBuilder q = new StringBuilder("/?cmd=").append(cmd).append("&type=json");
            for (int i = 0; i + 1 < more.length; i += 2) q.append('&').append(more[i]).append('=').append(URLEncoder.encode(more[i + 1], "UTF-8"));
            q.append("&password=").append(URLEncoder.encode(password, "UTF-8"));
            JSONObject r = new JSONObject(get(q.toString()));
            boolean refused = r.optString("status").equalsIgnoreCase("Error");
            String text = r.optString("statustext").toLowerCase();
            boolean login = refused && (text.contains("login") || text.contains("password"));
            state = login ? WRONG : OK;
            closed = false;
            return refused ? null : r;
        } catch (IOException e) {
            state = SILENT;
            closed = e instanceof ConnectException;
            said = String.valueOf(e.getMessage());
        } catch (JSONException e) {
            state = WRONG; // an HTML page came back: Fully asks to log in
        }
        return null;
    }

    /** What to say on the phone when something did not work. */
    static String why() {
        return state.equals(NONE) ? "סיסמת הקיוסק לא הוקלדה בהתקנה" : state.equals(WRONG) ? "סיסמת הקיוסק לא נכונה" : state.equals(SILENT) ? "הקיוסק לא עונה" : "הקיוסק לא ביצע";
    }

    private static String get(String path) throws IOException {
        Socket s = new Socket();
        try {
            s.connect(new InetSocketAddress("127.0.0.1", 2323), 2000);
            s.setSoTimeout(6000);
            s.getOutputStream().write(("GET " + path + " HTTP/1.0\r\nHost: 127.0.0.1:2323\r\nAccept: application/json\r\nConnection: close\r\n\r\n").getBytes("UTF-8"));
            InputStream in = s.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] b = new byte[8192];
            for (int n; (n = in.read(b)) > 0 && out.size() < 400000; ) out.write(b, 0, n);
            byte[] all = out.toByteArray();
            int end = 0;
            while (end + 3 < all.length && !(all[end] == 13 && all[end + 1] == 10 && all[end + 2] == 13 && all[end + 3] == 10)) end++;
            String head = new String(all, 0, end, "UTF-8");
            int from = Math.min(end + 4, all.length);
            String body = head.toLowerCase().contains("transfer-encoding: chunked") ? chunks(all, from) : new String(all, from, all.length - from, "UTF-8");
            said = (head.split("\r\n")[0] + " " + body.replaceAll("\\s+", " ")).replaceAll("(?i)password=[^&\"' ]*", "");
            said = said.substring(0, Math.min(said.length(), 120));
            int a = body.indexOf('{'), z = body.lastIndexOf('}');
            return a >= 0 && z > a ? body.substring(a, z + 1) : "";
        } finally {
            s.close();
        }
    }

    /** An answer that was sent in pieces, each with its length before it. */
    private static String chunks(byte[] b, int at) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        while (at < b.length) {
            int line = at;
            while (line < b.length && b[line] != 13) line++;
            int len;
            try {
                len = Integer.parseInt(new String(b, at, line - at, "UTF-8").split(";")[0].trim(), 16);
            } catch (NumberFormatException e) {
                break;
            }
            at = line + 2;
            if (len <= 0) break;
            len = Math.min(len, b.length - at);
            if (len > 0) out.write(b, at, len);
            at += len + 2;
        }
        return out.toString("UTF-8");
    }

    /** Reads whether the kiosk is locked right now, and whether it is still the same one or was started again. */
    static synchronized void look(Context c) {
        JSONObject r = call(c, "deviceInfo");
        locked = r != null && r.has("kioskLocked") ? (Boolean) r.optBoolean("kioskLocked") : null;
        front = r == null ? "" : r.optString("foregroundApp");
        if (state.equals(SILENT)) {
            if (silent == 0) silent = SystemClock.elapsedRealtime();
            if (closed) down = true;
            return;
        }
        silent = 0;
        if (r == null) return;
        String s = r.optString("lastAppStart");
        if (started.length() > 0 && s.length() > 0 ? !s.equals(started) : down) restarted = SystemClock.elapsedRealtime();
        down = false;
        if (s.length() > 0) started = s;
        double all = r.optDouble("ramTotalMemory", 0), left = r.optDouble("ramFreeMemory", -1);
        free = all > 0 && left >= 0 ? (int) Math.round(100 * left / all) : -1;
    }

    static boolean start(Context c, String app) { return call(c, "startApplication", "package", app) != null; }

    static boolean startIntent(Context c, String uri) { return call(c, "startIntent", "url", uri) != null; }

    /** All of Fully's settings. Some of them are secrets, so nothing of this answer goes into the report. */
    private static JSONObject settings(Context c) {
        JSONObject all = call(c, "listSettings");
        if (all != null) said = "settings";
        return all;
    }

    /**
     * Sets the code that is typed at the TV to leave the kiosk. Fully does not tell this code to anyone.
     * It shows only a scrambled copy that changes with every writing, and that is how a change can be noticed.
     */
    static boolean pin(Context c, String pin) {
        JSONObject was = settings(c);
        boolean ok = call(c, "setStringSetting", "key", "kioskPin", "value", pin) != null;
        said = ok ? "code changed" : "code refused";
        if (!ok) return false;
        JSONObject now = settings(c);
        if (was == null || now == null) return true;
        if (now.optString("kioskPin").length() > 0) return pin.equals(now.optString("kioskPin"));
        return !was.has("kioskPinEnc") || !was.optString("kioskPinEnc").equals(now.optString("kioskPinEnc"));
    }

    /** Adds apps to the ones that Fully allows while it is locked, and keeps those that are already there. */
    static boolean allow(Context c, JSONArray apps) {
        JSONObject all = settings(c);
        if (all == null) return false;
        String now = all.optString("kioskAppWhitelist").trim(), more = now;
        for (int i = 0; i < apps.length(); i++) {
            String a = apps.optString(i);
            if (a.matches("[A-Za-z0-9_.]+") && !("\n" + more + "\n").contains("\n" + a + "\n")) more += (more.length() == 0 ? "" : "\n") + a;
        }
        return more.equals(now) || call(c, "setStringSetting", "key", "kioskAppWhitelist", "value", more) != null;
    }

    static boolean front(Context c) { return call(c, "toForeground") != null; }

    static boolean lock(Context c, boolean on) {
        if (call(c, on ? "lockKiosk" : "unlockKiosk") == null) return false;
        // it may take a moment until it shows
        for (int i = 0; i < 5; i++) {
            look(c);
            if (locked == null || locked == on) return true;
            try { Thread.sleep(400); } catch (InterruptedException e) { break; }
        }
        return false;
    }
}
