package online.cohenfamily.shalat;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.StateListDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.provider.Settings;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/** The only screen: turn the remote on and scan the code with the phone, or show a channel. */
public final class MainActivity extends Activity {
    private static final int BACK = 0xFF18211E, CARD = 0xFF24302C, TEXT = 0xFFF1F4F2, SOFT = 0xFFB5C2BC, GOLD = 0xFFF3B54A;

    /** The screen while it is in front, for the service. */
    static volatile MainActivity now;
    /** When the installer was here. For a few minutes after it the code to scan may stay on a locked screen. */
    static volatile long installed;

    private final Handler clock = new Handler();
    private Live live;
    private TextView step, title, text;
    private Button main, renew;
    private QrView qr;
    private String mode = "", shown = "";
    private long sure;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        LinearLayout root = new LinearLayout(this);
        root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        root.setGravity(Gravity.CENTER_VERTICAL);
        root.setBackgroundColor(BACK);
        root.setPadding(dp(56), dp(36), dp(56), dp(36));

        LinearLayout side = new LinearLayout(this);
        side.setOrientation(LinearLayout.VERTICAL);
        step = label(side, 18, GOLD, true);
        title = label(side, 34, TEXT, true);
        text = label(side, 20, SOFT, false);
        text.setPadding(0, dp(10), 0, dp(18));
        text.setLineSpacing(dp(4), 1f);
        main = button(side);
        renew = button(side);
        root.addView(side, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

        qr = new QrView(this);
        LinearLayout.LayoutParams q = new LinearLayout.LayoutParams(dp(300), dp(300));
        q.setMarginStart(dp(48));
        root.addView(qr, q);
        FrameLayout all = new FrameLayout(this), box = new FrameLayout(this);
        box.setBackgroundColor(Color.BLACK);
        box.setVisibility(View.GONE);
        all.addView(root, new FrameLayout.LayoutParams(-1, -1));
        all.addView(box, new FrameLayout.LayoutParams(-1, -1));
        setContentView(all);
        live = new Live(this, box);
        password(getIntent());

        main.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                if (mode.equals("off")) settings(); else board();
            }
        });
        renew.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                if (System.currentTimeMillis() - sure > 5000) {
                    sure = System.currentTimeMillis();
                    renew.setText("בטוח? לחץ שוב");
                    return;
                }
                sure = 0;
                Store.renew(MainActivity.this);
                RemoteService s = RemoteService.live;
                if (s != null) s.connect();
                tick();
            }
        });
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        password(i);
    }

    /** The installer on the laptop hands over Fully's password once. It is kept only on this stick. */
    private void password(Intent i) {
        String p = i == null ? null : i.getStringExtra("kiosk");
        if (p == null) return;
        i.removeExtra("kiosk");
        try {
            Store.kioskPassword(this, new String(Base64.decode(p, Base64.URL_SAFE), "UTF-8"));
        } catch (Exception e) {
            return;
        }
        installed = System.currentTimeMillis();
        Kiosk.state = "new";
        RemoteService s = RemoteService.live;
        if (s != null) s.look();
    }

    @Override protected void onResume() {
        super.onResume();
        now = this;
        takeLive();
        tick();
    }

    @Override protected void onPause() {
        if (now == this) now = null;
        clock.removeCallbacksAndMessages(null);
        super.onPause();
    }

    /** The board or another app covered the channel: end it, so no sound stays behind. */
    @Override protected void onStop() {
        super.onStop();
        if (!live.on()) return;
        live.stop("הלוח חזר לפני שהשידור התחיל");
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        finish();
    }

    @Override public void onBackPressed() {
        if (live.on()) board(); else super.onBackPressed();
    }

    boolean touchMiddle() { return live.touchMiddle(); }

    /** Opens the channel that the phone asked for, if it asked for one. */
    void takeLive() {
        String want = RemoteService.wantLive, id = RemoteService.wantId;
        if (want == null) return;
        RemoteService.wantLive = null;
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        live.open(want, id, RemoteService.wantTrail);
    }

    private void tick() {
        clock.removeCallbacksAndMessages(null);
        RemoteService s = RemoteService.live;
        String now = s == null ? "off" : !s.isUp() ? "wait" : s.hasPhone() ? "phone" : "scan";
        if (!now.equals(mode)) paint(now);
        if (System.currentTimeMillis() - sure > 5000) renew.setText("לנתק את כל הטלפונים");
        String key = s == null ? "" : Store.key(this);
        if (!key.equals(shown)) {
            shown = key;
            qr.show(key.length() == 0 ? null : Store.PAGE + key);
        }
        clock.postDelayed(new Runnable() { @Override public void run() { tick(); } }, 700);
    }

    private void paint(String now) {
        mode = now;
        boolean off = now.equals("off");
        step.setText(off ? "שלט המטבח · שלב 1 מתוך 2" : now.equals("phone") ? "שלט המטבח" : "שלט המטבח · שלב 2 מתוך 2");
        title.setText(off ? "להדליק את השלט" : now.equals("wait") ? "מתחבר לאינטרנט…" : now.equals("phone") ? "הטלפון מחובר" : "לסרוק עם הטלפון");
        text.setText(off ? "בהגדרות שייפתחו בחר \"שלט המטבח\" והדלק אותו. אחר כך חזור לכאן."
                : now.equals("wait") ? "אם זה נמשך יותר מדקה, בדוק שהסטיק מחובר ל-Wi-Fi."
                : now.equals("phone") ? "אפשר לצאת מכאן. השלט ימשיך לעבוד גם כשאפליקציה אחרת פתוחה."
                : "פתח את המצלמה בטלפון וכוון אותה לקוד. רק טלפון שסרק את הקוד יכול ללחוץ על המסך.");
        main.setText(off ? "פתיחת ההגדרות" : "חזרה ללוח");
        renew.setVisibility(off ? View.GONE : View.VISIBLE);
        main.requestFocus();
    }

    private void settings() {
        try {
            startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
        } catch (RuntimeException e) {
            text.setText("לא הצלחתי לפתוח את ההגדרות. היכנס ל-Settings, ואז System, ואז Accessibility, ובחר \"שלט המטבח\".");
        }
    }

    private void board() {
        Intent i = getPackageManager().getLeanbackLaunchIntentForPackage(RemoteService.BOARD);
        if (i == null) i = getPackageManager().getLaunchIntentForPackage(RemoteService.BOARD);
        if (i != null) startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT));
        finish();
    }

    private TextView label(LinearLayout to, int size, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setTextSize(size);
        t.setTextColor(color);
        t.setTextAlignment(View.TEXT_ALIGNMENT_VIEW_START);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        to.addView(t);
        return t;
    }

    private Button button(LinearLayout to) {
        Button b = new Button(this);
        b.setAllCaps(false);
        b.setTextSize(20);
        b.setTextColor(new android.content.res.ColorStateList(new int[][]{{android.R.attr.state_focused}, {}}, new int[]{BACK, TEXT}));
        b.setPadding(dp(26), dp(12), dp(26), dp(12));
        b.setStateListAnimator(null);
        StateListDrawable d = new StateListDrawable();
        d.addState(new int[]{android.R.attr.state_focused}, round(GOLD));
        d.addState(new int[]{}, round(CARD));
        b.setBackground(d);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        p.bottomMargin = dp(12);
        to.addView(b, p);
        return b;
    }

    private GradientDrawable round(int color) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(dp(14));
        return g;
    }

    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
}
