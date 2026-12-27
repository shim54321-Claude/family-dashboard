package online.cohenfamily.shalat;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.StateListDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** The only screen: turn the remote on, and scan the code with the phone. */
public final class MainActivity extends Activity {
    private static final int BACK = 0xFF18211E, CARD = 0xFF24302C, TEXT = 0xFFF1F4F2, SOFT = 0xFFB5C2BC, GOLD = 0xFFF3B54A;

    private final Handler clock = new Handler();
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
        setContentView(root);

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

    @Override protected void onResume() {
        super.onResume();
        tick();
    }

    @Override protected void onPause() {
        clock.removeCallbacksAndMessages(null);
        super.onPause();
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
