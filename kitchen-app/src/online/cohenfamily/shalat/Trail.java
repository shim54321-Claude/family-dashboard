package online.cohenfamily.shalat;

import android.os.SystemClock;
import java.util.Locale;

/** Writes down when every step of one press happened, to find out where the time goes. Nothing personal is in it. */
final class Trail {
    private final long from = SystemClock.elapsedRealtime();
    private final StringBuilder text = new StringBuilder();
    private String last = "";

    /** The same step again is not written twice. */
    synchronized void mark(String step) {
        if (step.length() == 0 || step.equals(last) || text.length() > 900) return;
        last = step;
        add(step + " " + String.format(Locale.US, "%.1f", (SystemClock.elapsedRealtime() - from) / 1000f));
    }

    synchronized void add(String words) {
        if (words.length() > 0) text.append(text.length() > 0 ? " · " : "").append(words);
    }

    @Override public synchronized String toString() { return text.toString(); }
}
