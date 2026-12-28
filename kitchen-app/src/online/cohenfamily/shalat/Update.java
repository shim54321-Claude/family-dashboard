package online.cohenfamily.shalat;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import java.io.IOException;
import java.io.OutputStream;
import java.security.MessageDigest;
import org.json.JSONObject;

/** Replaces this app with a newer one from the family's site. Android accepts it only if it is signed with the same key. */
final class Update {
    interface Listener { void say(boolean ok, String note); }

    private static volatile Listener told_;

    static void run(final Context c, final Listener told) {
        try {
            JSONObject v = new JSONObject(Web.text(Store.BASE + "version.json"));
            if (v.getInt("v") <= RemoteService.VERSION) { told.say(true, "כבר מעודכן"); return; }
            byte[] apk = Web.bytes(Store.BASE + v.getString("apk"), 8000000);
            StringBuilder sum = new StringBuilder();
            for (byte b : MessageDigest.getInstance("SHA-256").digest(apk)) sum.append(String.format("%02x", b));
            if (!sum.toString().equalsIgnoreCase(v.getString("sha256"))) throw new IOException("הקובץ לא תקין");
            install(c, apk, told);
        } catch (Exception e) {
            told.say(false, "העדכון נכשל: " + e.getMessage());
        }
    }

    private static void install(final Context c, byte[] apk, final Listener told) throws IOException {
        PackageInstaller pi = c.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        p.setAppPackageName(c.getPackageName());
        try {
            // an app that updates itself may ask not to show a question on the screen (Android 12 and up)
            p.getClass().getMethod("setRequireUserAction", int.class).invoke(p, 2);
        } catch (Exception e) {
            // older Android: it will ask on the screen
        }
        int id = pi.createSession(p);
        PackageInstaller.Session s = pi.openSession(id);
        try {
            OutputStream out = s.openWrite("shalat", 0, apk.length);
            out.write(apk);
            s.fsync(out);
            out.close();
            told_ = told;
            Intent back = new Intent(c, Result.class);
            s.commit(PendingIntent.getBroadcast(c, id, back, PendingIntent.FLAG_UPDATE_CURRENT | 0x02000000 /* mutable: Android fills in the result */).getIntentSender());
        } finally {
            s.close();
        }
    }

    /** Android reports here how the installation went. After a success this process is already replaced. */
    public static final class Result extends BroadcastReceiver {
        @Override public void onReceive(Context c, Intent i) {
            Listener told = told_;
            int status = i.getIntExtra(PackageInstaller.EXTRA_STATUS, -99);
            if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                Intent ask = i.getParcelableExtra(Intent.EXTRA_INTENT);
                if (ask != null) c.startActivity(ask.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                if (told != null) told.say(true, "מופיעה שאלה על המסך. אשר אותה עם החיצים ו-OK");
            } else if (status != PackageInstaller.STATUS_SUCCESS && told != null) {
                told.say(false, "העדכון נכשל: " + i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
            }
        }
    }
}
