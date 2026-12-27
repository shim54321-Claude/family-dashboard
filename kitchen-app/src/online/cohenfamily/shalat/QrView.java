package online.cohenfamily.shalat;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.view.View;

/** Draws the code on a white card. */
final class QrView extends View {
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private boolean[][] dots;

    QrView(Context c) { super(c); }

    void show(String text) {
        dots = text == null ? null : Qr.encode(text);
        setVisibility(dots == null ? INVISIBLE : VISIBLE);
        invalidate();
    }

    @Override protected void onDraw(Canvas c) {
        if (dots == null) return;
        paint.setColor(Color.WHITE);
        c.drawRoundRect(new RectF(0, 0, getWidth(), getHeight()), getWidth() * .05f, getWidth() * .05f, paint);
        int n = dots.length, unit = Math.min(getWidth(), getHeight()) / (n + 8), from = (getWidth() - unit * n) / 2;
        paint.setColor(Color.BLACK);
        paint.setAntiAlias(false);
        for (int y = 0; y < n; y++) for (int x = 0; x < n; x++)
            if (dots[y][x]) c.drawRect(from + x * unit, from + y * unit, from + (x + 1) * unit, from + (y + 1) * unit, paint);
        paint.setAntiAlias(true);
    }
}
