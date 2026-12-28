package online.cohenfamily.shalat;

import android.content.Context;
import android.content.pm.PackageManager;
import java.io.IOException;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** The channels and the apps that the phone may open: live.json on the family's site. A new line there is enough, without a new installation. */
final class Lists {
    private static volatile JSONObject last;
    private static volatile long at, asked;

    /** The list, not older than this. Without a connection the last good one is used. */
    static JSONObject get(long age) throws IOException {
        if (last != null && System.currentTimeMillis() - at < age) return last;
        try {
            last = new JSONObject(Web.text(Store.BASE + "live.json"));
            at = System.currentTimeMillis();
        } catch (JSONException e) {
            if (last == null) throw new IOException("live.json");
        } catch (IOException e) {
            if (last == null) throw e;
        }
        return last;
    }

    static JSONObject find(JSONObject list, String part, String id) {
        JSONArray a = list.optJSONArray(part);
        for (int i = 0; a != null && i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o != null && id.equals(o.optString("id"))) return o;
        }
        return null;
    }

    /** Reads the list again, but seldom, and not again and again while the site is not reachable. */
    static void refresh(Context c) {
        int age = Store.BASE.startsWith("http:") ? 3000 : 600000;
        if (System.currentTimeMillis() - asked < age) return;
        asked = System.currentTimeMillis();
        try {
            allow(c, get(age).optJSONArray("kioskAllow"));
        } catch (IOException e) {
            // next time
        }
    }

    /**
     * Fully lets an app stay over a locked kiosk if Fully itself opened it. If that turns out not to be enough,
     * "kioskAllow" in the list adds these apps to Fully's own list of allowed apps, once.
     */
    private static void allow(Context c, JSONArray apps) {
        if (!Kiosk.OK.equals(Kiosk.state) || apps == null || apps.toString().equals(Store.allowed(c))) return;
        if (Kiosk.allow(c, apps)) Store.allowed(c, apps.toString());
    }

    /** The names in the list of apps that are not installed on this stick, so the phone can show them in grey. */
    static String gone(Context c) {
        JSONArray out = new JSONArray();
        JSONObject list = last;
        if (missing(c, RemoteService.NETFLIX)) out.put("netflix");
        if (missing(c, RemoteService.KANBOX)) out.put("kanbox");
        for (String part : new String[]{"apps", "channels"}) {
            JSONArray a = list == null ? null : list.optJSONArray(part);
            for (int i = 0; a != null && i < a.length(); i++) {
                JSONObject o = a.optJSONObject(i);
                if (o != null && o.optString("app").length() > 0 && missing(c, o.optString("app"))) out.put(o.optString("id"));
            }
        }
        return out.toString();
    }

    private static boolean missing(Context c, String app) {
        PackageManager pm = c.getPackageManager();
        return pm.getLeanbackLaunchIntentForPackage(app) == null && pm.getLaunchIntentForPackage(app) == null;
    }
}
