package online.cohenfamily.shalat;

import android.content.Context;
import android.content.SharedPreferences;
import java.security.SecureRandom;

/** What this stick keeps for itself: the code that connects phones, and Fully's own password if it was typed at installation. */
final class Store {
    static final String HOST = "ghnvkgufqtbwfmsaassx.supabase.co";
    /** The board's public key, the same one that is already in the board's pages. */
    static final String API_KEY = "@APIKEY@";
    static final String PAGE = "https://g.cohen-family.online/kitchen-test/#h=";
    /** The channel list, the helper script and new versions are read from here, so they can change without installing again. */
    static final String BASE = "@BASE@";

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("shalat", Context.MODE_PRIVATE); }

    static synchronized String key(Context c) {
        String k = prefs(c).getString("key", "");
        return k.length() == 20 ? k : renew(c);
    }

    static synchronized String renew(Context c) {
        String abc = "abcdefghijkmnpqrstuvwxyz23456789";
        SecureRandom r = new SecureRandom();
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < 20; i++) b.append(abc.charAt(r.nextInt(abc.length())));
        prefs(c).edit().putString("key", b.toString()).commit();
        return b.toString();
    }

    static String allowed(Context c) { return prefs(c).getString("allowed", ""); }

    static void allowed(Context c, String a) { prefs(c).edit().putString("allowed", a).commit(); }

    /** The app that the phone opened last, as long as the board did not come back over it. */
    static String opened(Context c) { return prefs(c).getString("opened", ""); }

    static void opened(Context c, String a) { prefs(c).edit().putString("opened", a).apply(); }

    /** The kiosk was unlocked only for replacing the app, and has to be locked again. */
    static boolean lockAgain(Context c) { return prefs(c).getBoolean("lock", false); }

    static void lockAgain(Context c, boolean on) { prefs(c).edit().putBoolean("lock", on).commit(); }

    static String kioskPassword(Context c) { return prefs(c).getString("kiosk", ""); }

    static void kioskPassword(Context c, String p) { prefs(c).edit().putString("kiosk", p).commit(); }
}
