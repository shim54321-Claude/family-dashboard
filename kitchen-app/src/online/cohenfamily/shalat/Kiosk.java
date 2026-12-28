package online.cohenfamily.shalat;

import android.content.Context;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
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
            return refused ? null : r;
        } catch (IOException e) {
            state = SILENT;
            said = String.valueOf(e.getMessage());
        } catch (JSONException e) {
            state = WRONG; // an HTML page came back: Fully asks to log in
        }
        return null;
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

    /** Reads whether the kiosk is locked right now. */
    static void look(Context c) {
        JSONObject r = call(c, "deviceInfo");
        locked = r != null && r.has("kioskLocked") ? (Boolean) r.optBoolean("kioskLocked") : null;
        front = r == null ? "" : r.optString("foregroundApp");
    }

    static boolean start(Context c, String app) { return call(c, "startApplication", "package", app) != null; }

    static boolean startIntent(Context c, String uri) { return call(c, "startIntent", "url", uri) != null; }

    /** Adds apps to the ones that Fully allows while it is locked, and keeps those that are already there. */
    static boolean allow(Context c, JSONArray apps) {
        JSONObject all = call(c, "listSettings");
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
