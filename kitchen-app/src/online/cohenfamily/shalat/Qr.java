package online.cohenfamily.shalat;

import java.nio.charset.Charset;

/** A small QR encoder: bytes, error correction level M, versions 1 to 6 (up to 106 bytes). */
final class Qr {
    private static final int[] TOTAL = {0, 26, 44, 70, 100, 134, 172}, ECC = {0, 10, 16, 26, 18, 24, 16}, BLOCKS = {0, 1, 1, 1, 2, 2, 4};

    private final int size;
    private final boolean[][] dark, fixed;

    private Qr(int version) {
        size = 17 + 4 * version;
        dark = new boolean[size][size];
        fixed = new boolean[size][size];
        for (int i = 0; i < size; i++) { fix(6, i, i % 2 == 0); fix(i, 6, i % 2 == 0); }
        finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
        if (version > 1) for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++)
            fix(size - 7 + x, size - 7 + y, Math.max(Math.abs(x), Math.abs(y)) != 1);
        format(0);
    }

    static boolean[][] encode(String text) {
        byte[] in = text.getBytes(Charset.forName("UTF-8"));
        int v = 1;
        while (v <= 6 && in.length + 2 > TOTAL[v] - ECC[v] * BLOCKS[v]) v++;
        if (v > 6) throw new IllegalArgumentException("too long");
        int room = TOTAL[v] - ECC[v] * BLOCKS[v];
        byte[] data = new byte[room];
        // 0100 (bytes), 8 bits of length, the bytes, then a 0000 end
        data[0] = (byte) (0x40 | in.length >> 4);
        data[1] = (byte) (in.length << 4);
        for (int i = 0; i < in.length; i++) {
            data[i + 1] |= (in[i] & 255) >> 4;
            data[i + 2] = (byte) (in[i] << 4);
        }
        for (int i = in.length + 2, pad = 0xEC; i < room; i++, pad ^= 0xEC ^ 0x11) data[i] = (byte) pad;

        Qr best = null;
        long least = Long.MAX_VALUE;
        byte[] all = correct(data, v);
        for (int mask = 0; mask < 8; mask++) {
            Qr q = new Qr(v);
            q.fill(all, mask);
            q.format(mask);
            long p = q.penalty();
            if (p < least) { least = p; best = q; }
        }
        return best.dark;
    }

    private void fix(int x, int y, boolean on) { dark[y][x] = on; fixed[y][x] = true; }

    private void finder(int cx, int cy) {
        for (int y = -4; y <= 4; y++) for (int x = -4; x <= 4; x++) {
            int d = Math.max(Math.abs(x), Math.abs(y)), px = cx + x, py = cy + y;
            if (px >= 0 && px < size && py >= 0 && py < size) fix(px, py, d != 2 && d != 4);
        }
    }

    private void format(int mask) {
        int rem = mask;
        for (int i = 0; i < 10; i++) rem = rem << 1 ^ (rem >>> 9) * 0x537;
        int bits = (mask << 10 | rem) ^ 0x5412;
        for (int i = 0; i <= 5; i++) fix(8, i, (bits >>> i & 1) != 0);
        fix(8, 7, (bits >>> 6 & 1) != 0);
        fix(8, 8, (bits >>> 7 & 1) != 0);
        fix(7, 8, (bits >>> 8 & 1) != 0);
        for (int i = 9; i < 15; i++) fix(14 - i, 8, (bits >>> i & 1) != 0);
        for (int i = 0; i < 8; i++) fix(size - 1 - i, 8, (bits >>> i & 1) != 0);
        for (int i = 8; i < 15; i++) fix(8, size - 15 + i, (bits >>> i & 1) != 0);
        fix(8, size - 8, true);
    }

    private void fill(byte[] all, int mask) {
        int i = 0;
        for (int right = size - 1; right >= 1; right -= 2) {
            if (right == 6) right = 5;
            for (int step = 0; step < size; step++) for (int j = 0; j < 2; j++) {
                int x = right - j, y = (right + 1 & 2) == 0 ? size - 1 - step : step;
                if (fixed[y][x]) continue;
                boolean on = i < all.length * 8 && (all[i >>> 3] >>> 7 - (i & 7) & 1) != 0;
                i++;
                dark[y][x] = on ^ flip(mask, x, y);
            }
        }
    }

    private static boolean flip(int mask, int x, int y) {
        switch (mask) {
            case 0: return (x + y) % 2 == 0;
            case 1: return y % 2 == 0;
            case 2: return x % 3 == 0;
            case 3: return (x + y) % 3 == 0;
            case 4: return (x / 3 + y / 2) % 2 == 0;
            case 5: return x * y % 2 + x * y % 3 == 0;
            case 6: return (x * y % 2 + x * y % 3) % 2 == 0;
            default: return ((x + y) % 2 + x * y % 3) % 2 == 0;
        }
    }

    private long penalty() {
        long p = 0;
        int count = 0;
        for (int a = 0; a < size; a++) for (int way = 0; way < 2; way++) {
            int run = 0, bits = 0;
            boolean last = false;
            for (int b = 0; b < size; b++) {
                boolean on = way == 0 ? dark[a][b] : dark[b][a];
                if (b > 0 && on == last) { run++; if (run == 5) p += 3; else if (run > 5) p++; } else run = 1;
                last = on;
                bits = (bits << 1 | (on ? 1 : 0)) & 0x7FF;
                if (b >= 10 && (bits == 0x5D0 || bits == 0x05D)) p += 40;
            }
        }
        for (int y = 0; y < size; y++) for (int x = 0; x < size; x++) {
            if (dark[y][x]) count++;
            if (x > 0 && y > 0 && dark[y][x] == dark[y - 1][x] && dark[y][x] == dark[y][x - 1] && dark[y][x] == dark[y - 1][x - 1]) p += 3;
        }
        return p + Math.abs(count * 20 - size * size * 10) / (size * size) * 10L;
    }

    private static byte[] correct(byte[] data, int v) {
        int blocks = BLOCKS[v], ecc = ECC[v], total = TOTAL[v], shorts = blocks - total % blocks, len = total / blocks - ecc;
        byte[] gen = new byte[ecc];
        gen[ecc - 1] = 1;
        int root = 1;
        for (int i = 0; i < ecc; i++) {
            for (int j = 0; j < ecc; j++) {
                gen[j] = (byte) times(gen[j] & 255, root);
                if (j + 1 < ecc) gen[j] ^= gen[j + 1];
            }
            root = times(root, 2);
        }
        byte[][] part = new byte[blocks][], check = new byte[blocks][ecc];
        for (int b = 0, at = 0; b < blocks; b++) {
            part[b] = new byte[len + (b < shorts ? 0 : 1)];
            System.arraycopy(data, at, part[b], 0, part[b].length);
            at += part[b].length;
            for (byte x : part[b]) {
                int f = (x ^ check[b][0]) & 255;
                System.arraycopy(check[b], 1, check[b], 0, ecc - 1);
                check[b][ecc - 1] = 0;
                for (int j = 0; j < ecc; j++) check[b][j] ^= times(gen[j] & 255, f);
            }
        }
        byte[] out = new byte[total];
        int n = 0;
        for (int i = 0; i <= len; i++) for (int b = 0; b < blocks; b++) if (i < part[b].length) out[n++] = part[b][i];
        for (int i = 0; i < ecc; i++) for (int b = 0; b < blocks; b++) out[n++] = check[b][i];
        return out;
    }

    private static int times(int a, int b) {
        int z = 0;
        for (int i = 7; i >= 0; i--) { z = z << 1 ^ (z >>> 7) * 0x11D; z ^= (b >>> i & 1) * a; }
        return z;
    }
}
