package online.cohenfamily.shalat;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The line to the phone: one Supabase Realtime channel over a plain WebSocket.
 * It only connects out, opens no port on the stick, and reconnects by itself.
 */
final class Line extends Thread {
    interface Listener {
        void onEvent(String event, JSONObject data);
    }

    private static final int BEAT_SECONDS = 20, SILENCE_MS = 50000, MAX_MESSAGE = 1 << 18;

    private final String host, apiKey, topic;
    private final int port;
    private final boolean tls;
    private final Listener listener;
    private final SecureRandom random = new SecureRandom();
    private final LinkedBlockingQueue<String> queue = new LinkedBlockingQueue<String>(200);
    private volatile boolean stop, up;
    private volatile Socket socket;
    private int ref;

    Line(String host, int port, boolean tls, String apiKey, String channel, Listener listener) {
        super("line");
        this.host = host;
        this.port = port;
        this.tls = tls;
        this.apiKey = apiKey;
        this.topic = "realtime:" + channel;
        this.listener = listener;
        setDaemon(true);
    }

    boolean isUp() { return up && !stop; }

    void close() {
        stop = true;
        interrupt();
        // closing a secure socket sends one last message, and Android forbids that on the screen's thread
        final Socket last = socket;
        new Thread("line-end") {
            @Override public void run() { shut(last); }
        }.start();
    }

    boolean send(String event, JSONObject data) {
        if (!up) return false;
        try {
            JSONObject body = new JSONObject().put("type", "broadcast").put("event", event).put("payload", data);
            return queue.offer(message(topic, "broadcast", body));
        } catch (JSONException e) {
            return false;
        }
    }

    @Override public void run() {
        int wait = 1;
        while (!stop) {
            long began = System.currentTimeMillis();
            try {
                session();
            } catch (Exception e) {
                // connection lost or refused: try again below
            }
            up = false;
            shut(socket);
            if (stop) return;
            if (System.currentTimeMillis() - began > 60000) wait = 1;
            try {
                Thread.sleep(wait * 1000L + random.nextInt(500));
            } catch (InterruptedException e) {
                if (stop) return;
            }
            wait = Math.min(wait * 2, 15);
        }
    }

    private void session() throws Exception {
        Socket raw = new Socket();
        socket = raw;
        raw.connect(new InetSocketAddress(host, port), 10000);
        raw.setTcpNoDelay(true);
        raw.setSoTimeout(15000);
        Socket s = raw;
        if (tls) {
            SSLSocket t = (SSLSocket) ((SSLSocketFactory) SSLSocketFactory.getDefault()).createSocket(raw, host, port, true);
            socket = t;
            t.startHandshake();
            if (!HttpsURLConnection.getDefaultHostnameVerifier().verify(host, t.getSession())) throw new IOException("host name");
            s = t;
        }
        final InputStream in = new BufferedInputStream(s.getInputStream(), 8192);
        final OutputStream out = s.getOutputStream();

        byte[] nonce = new byte[16];
        random.nextBytes(nonce);
        String key = base64(nonce);
        String hello = "GET /realtime/v1/websocket?apikey=" + apiKey + "&vsn=1.0.0 HTTP/1.1\r\n"
                + "Host: " + host + "\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: " + key
                + "\r\nSec-WebSocket-Version: 13\r\nUser-Agent: shalat/1\r\n\r\n";
        out.write(hello.getBytes("UTF-8"));
        out.flush();
        String head = head(in);
        if (!head.startsWith("HTTP/1.1 101")) throw new IOException("no websocket");
        byte[] sum = MessageDigest.getInstance("SHA-1").digest((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").getBytes("UTF-8"));
        if (!head.contains(base64(sum))) throw new IOException("bad accept");

        s.setSoTimeout(SILENCE_MS);
        queue.clear();
        JSONObject config = new JSONObject()
                .put("broadcast", new JSONObject().put("ack", false).put("self", false))
                .put("presence", new JSONObject().put("key", ""))
                .put("private", false);
        String join = message(topic, "phx_join", new JSONObject().put("config", config).put("access_token", apiKey));
        String joinRef = String.valueOf(ref);
        frame(out, 1, join.getBytes("UTF-8"));

        final Socket mine = s;
        Thread writer = new Thread("line-out") {
            @Override public void run() {
                try {
                    while (!stop && socket == mine) {
                        String text = queue.poll(BEAT_SECONDS, TimeUnit.SECONDS);
                        if (text == null) text = message("phoenix", "heartbeat", new JSONObject());
                        frame(out, 1, text.getBytes("UTF-8"));
                    }
                } catch (Exception e) {
                    shut(mine);
                }
            }
        };
        writer.setDaemon(true);
        writer.start();
        try {
            ByteArrayOutputStream parts = new ByteArrayOutputStream();
            while (!stop) {
                int b0 = need(in), b1 = need(in);
                long len = b1 & 127;
                if (len == 126) len = (need(in) << 8) | need(in);
                else if (len == 127) { len = 0; for (int i = 0; i < 8; i++) len = (len << 8) | need(in); }
                if (len < 0 || len > MAX_MESSAGE || parts.size() + len > MAX_MESSAGE) throw new IOException("too long");
                byte[] mask = (b1 & 128) != 0 ? read(in, 4) : null;
                byte[] body = read(in, (int) len);
                if (mask != null) for (int i = 0; i < body.length; i++) body[i] ^= mask[i & 3];
                int op = b0 & 15;
                if (op == 8) throw new EOFException("closed");
                if (op == 9) { frame(out, 10, body); continue; }
                if (op == 10) continue;
                parts.write(body);
                if ((b0 & 128) == 0) continue;
                String text = parts.toString("UTF-8");
                parts.reset();
                receive(text, joinRef);
            }
        } finally {
            writer.interrupt();
        }
    }

    private void receive(String text, String joinRef) throws IOException {
        JSONObject m;
        try {
            m = new JSONObject(text);
        } catch (JSONException e) {
            return;
        }
        if (stop || !topic.equals(m.optString("topic"))) return;
        String event = m.optString("event");
        JSONObject p = m.optJSONObject("payload");
        if (event.equals("broadcast") && p != null) {
            JSONObject data = p.optJSONObject("payload");
            listener.onEvent(p.optString("event"), data == null ? new JSONObject() : data);
        } else if (event.equals("phx_reply") && joinRef.equals(m.optString("ref"))) {
            if (p == null || !"ok".equals(p.optString("status"))) throw new IOException("join refused");
            up = true;
        } else if (event.equals("phx_error") || event.equals("phx_close")) {
            throw new IOException(event);
        }
    }

    private synchronized String message(String topic, String event, JSONObject payload) throws JSONException {
        return new JSONObject().put("topic", topic).put("event", event).put("payload", payload).put("ref", String.valueOf(++ref)).toString();
    }

    private void frame(OutputStream out, int op, byte[] body) throws IOException {
        ByteArrayOutputStream f = new ByteArrayOutputStream(body.length + 14);
        f.write(128 | op);
        if (body.length < 126) f.write(128 | body.length);
        else if (body.length < 65536) { f.write(128 | 126); f.write(body.length >> 8); f.write(body.length & 255); }
        else throw new IOException("too long");
        byte[] mask = new byte[4];
        random.nextBytes(mask);
        f.write(mask, 0, 4);
        for (int i = 0; i < body.length; i++) f.write(body[i] ^ mask[i & 3]);
        synchronized (out) {
            out.write(f.toByteArray());
            out.flush();
        }
    }

    private static String head(InputStream in) throws IOException {
        StringBuilder b = new StringBuilder();
        while (b.length() < 16384) {
            b.append((char) need(in));
            int n = b.length();
            if (n > 3 && b.charAt(n - 1) == '\n' && b.charAt(n - 2) == '\r' && b.charAt(n - 3) == '\n') return b.toString();
        }
        throw new IOException("long answer");
    }

    private static int need(InputStream in) throws IOException {
        int b = in.read();
        if (b < 0) throw new EOFException();
        return b;
    }

    private static byte[] read(InputStream in, int len) throws IOException {
        byte[] b = new byte[len];
        for (int at = 0; at < len; ) {
            int n = in.read(b, at, len - at);
            if (n < 0) throw new EOFException();
            at += n;
        }
        return b;
    }

    private static void shut(Socket s) {
        if (s != null) try { s.close(); } catch (IOException e) { /* already closed */ }
    }

    static String base64(byte[] b) {
        String abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < b.length; i += 3) {
            int n = (b[i] & 255) << 16 | (i + 1 < b.length ? (b[i + 1] & 255) << 8 : 0) | (i + 2 < b.length ? b[i + 2] & 255 : 0);
            s.append(abc.charAt(n >> 18)).append(abc.charAt(n >> 12 & 63))
                    .append(i + 1 < b.length ? abc.charAt(n >> 6 & 63) : '=').append(i + 2 < b.length ? abc.charAt(n & 63) : '=');
        }
        return s.toString();
    }
}
