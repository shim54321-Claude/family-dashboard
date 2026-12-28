package online.cohenfamily.shalat;

import android.content.Context;
import java.io.IOException;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** The channels and the apps that the phone may open: live.json on the family's site. A new line there is enough, without a new installation. */
final class Lists {
    private static JSONObject last;
    private static long at, asked;

    /** The list, not older than this. Without a connection the last good one is used. */
    static synchronized JSONObject get(long age) throws IOException {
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

    /**
     * Fully lets an app stay over a locked kiosk if Fully itself opened it. If that turns out not to be enough,
     * "kioskAllow" in the list adds these apps to Fully's own list of allowed apps, once.
     */
    static void allow(Context c) {
        // seldom, and not again and again while the site is not reachable
        int age = Store.BASE.startsWith("http:") ? 3000 : 600000;
        if (!Kiosk.OK.equals(Kiosk.state) || System.currentTimeMillis() - asked < age) return;
        asked = System.currentTimeMillis();
        try {
            JSONArray apps = get(age).optJSONArray("kioskAllow");
            if (apps == null || apps.toString().equals(Store.allowed(c))) return;
            if (Kiosk.allow(c, apps)) Store.allowed(c, apps.toString());
        } catch (IOException e) {
            // next time
        }
    }
}
