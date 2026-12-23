package de.lukaschewitsch.technolovers;

/**
 * Hört am Ton, ob vermutlich Werbung läuft: viel Sprache, kein durchgehender Beat.
 * Alles wird nur auf dem Handy berechnet, nichts gespeichert oder verschickt.
 * Die Gewichte stammen aus 13 Stunden Technolovers-Musik und Werbeblöcken anderer deutscher Sender.
 */
final class AdEar {
    static final int F = 2048, H = 1024, BANDS = 7, WIN = 344, STEP = 43;
    private static final int[] EDGE = {40, 120, 300, 1000, 3000, 7000, 14000};
    private static final float[] W = {-3.230270f, -18.286867f, -0.228964f, 0.491049f, 0.370619f, -0.172881f, 0.293109f, -0.020280f, 0.082343f, 0.315873f, 0.193111f, -0.192682f, 0.155749f, 0.102486f, -3.974381f, -0.008887f, -0.110923f, 0.795487f, 0.543931f, 0.031169f};
    private static final float BIAS = 6.984627f;
    static final int NEED = 12, OF = 14;     // so viele der letzten 14 Sekunden müssen nach Werbung klingen
    static final float LIMIT = 1;

    volatile boolean on;
    volatile float limit = LIMIT;
    volatile Runnable onAd;

    private final double[] mid = new double[F], hann = new double[F], re = new double[F], im = new double[F];
    private final double[] sq = new double[F];
    private final float[][] ring = new float[WIN][BANDS];
    private final boolean[] last = new boolean[OF];
    private int at, frames, sinceStep, seconds;
    private long filled;
    private boolean usable = true;
    private final int[] lo = new int[BANDS - 1], hi = new int[BANDS - 1];

    AdEar() {
        for (int i = 0; i < F; i++) hann[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (F - 1));
        for (int b = 0; b < BANDS - 1; b++) {
            lo[b] = (int) Math.ceil(EDGE[b] * (double) F / 44100);
            hi[b] = (int) Math.ceil(EDGE[b + 1] * (double) F / 44100);
        }
    }

    void reset(int rate) {
        usable = rate == 44100;
        at = frames = sinceStep = seconds = 0;
        filled = 0;
        java.util.Arrays.fill(last, false);
    }

    /** Ein Stereo-Paar vor der Klangregelung, Werte -1..1 */
    void push(double l, double r) {
        if (!on || !usable) return;
        mid[at] = (l + r) / 2;
        double s = (l - r) / 2;
        sq[at] = s * s;
        at = (at + 1) & (F - 1);
        filled++;
        if (filled >= F && (filled - F) % H == 0) frame();
    }

    private void frame() {
        double side = 0;
        for (int i = 0; i < F; i++) {
            int k = (at + i) & (F - 1);
            re[i] = mid[k] * hann[i];
            im[i] = 0;
            side += sq[k];
        }
        Dsp.fft(re, im);
        float[] v = new float[BANDS];
        double norm = (F / 4.0) * (F / 4.0);
        for (int b = 0; b < BANDS - 1; b++) {
            double p = 0;
            for (int k = lo[b]; k < hi[b]; k++) p += re[k] * re[k] + im[k] * im[k];
            v[b] = level(p / norm);
        }
        v[BANDS - 1] = level(side / F);
        bands(v);
    }

    static int level(double p) { return (int) Math.max(0, Math.min(255, (10 * Math.log10(p + 1e-10) + 100) * 2.4)); }

    /** Ein Bild mit 7 Pegeln (0..255). Liefert einmal je Sekunde die Bewertung, sonst NaN. */
    float bands(float[] v) {
        ring[frames % WIN] = v;
        frames++;
        if (frames < WIN || (frames - WIN) % STEP != 0) return Float.NaN;
        float s = score();
        last[seconds++ % OF] = s > limit;
        int n = 0;
        for (boolean b : last) if (b) n++;
        if (n >= NEED) {
            java.util.Arrays.fill(last, false);
            Runnable r = onAd;
            if (r != null) r.run();
        }
        return s;
    }

    private float score() {
        int B = BANDS - 1;
        double[][] x = new double[BANDS][WIN];
        double[] t = new double[WIN];
        double top = -999, m = 0;
        for (int i = 0; i < WIN; i++) {
            float[] v = ring[(frames + i) % WIN];
            double p = 0;
            for (int b = 0; b < BANDS; b++) {
                x[b][i] = v[b] / 2.4 - 100;
                if (b < B) p += Math.pow(10, x[b][i] / 10);
            }
            t[i] = 10 * Math.log10(p + 1e-9);
            top = Math.max(top, t[i]);
            m += t[i] / WIN;
        }
        double[] f = new double[W.length];
        int n = 0;
        f[n++] = beat(x[0], top - 45);
        f[n++] = beat(x[3], top - 45);
        for (int b = 0; b < B; b++) for (int i = 0; i < WIN; i++) x[b][i] = Math.max(x[b][i], top - 50);
        for (int b = 0; b < B; b++) f[n++] = std(x[b]);
        for (int b = 0; b < B; b++) f[n++] = mean(x[b]) - m;
        double low = 0, wide = 0;
        for (int i = 0; i < WIN; i++) {
            if (t[i] < top - 15) low++;
            wide += Math.max(0, Math.min(80, x[B][i] - t[i] + 60));
        }
        f[n++] = low / WIN;
        f[n++] = std(t);
        f[n++] = wide / WIN;
        f[n++] = change(x[2]);
        f[n++] = change(x[3]);
        double[] s = x[0].clone();
        java.util.Arrays.sort(s);
        f[n++] = quantile(s, 0.9) - quantile(s, 0.3);
        double y = BIAS;
        for (int i = 0; i < W.length; i++) y += W[i] * f[i];
        return (float) y;
    }

    /** Wie regelmäßig die Einsätze sind (92 bis 215 Schläge je Minute) */
    private static double beat(double[] x, double floor) {
        int n = x.length - 1;
        double[] d = new double[n];
        double m = 0, e = 1e-3, best = -999;
        for (int i = 0; i < n; i++) {
            d[i] = Math.max(0, Math.max(x[i + 1], floor) - Math.max(x[i], floor));
            m += d[i] / n;
        }
        for (int i = 0; i < n; i++) { d[i] -= m; e += d[i] * d[i]; }
        for (int lag = 12; lag < 29; lag++) {
            double c = 0;
            for (int i = 0; i + lag < n; i++) c += d[i] * d[i + lag];
            best = Math.max(best, c / e);
        }
        return best;
    }

    private static double mean(double[] x) { double m = 0; for (double v : x) m += v; return m / x.length; }
    private static double std(double[] x) { double m = mean(x), s = 0; for (double v : x) s += (v - m) * (v - m); return Math.sqrt(s / x.length); }
    private static double change(double[] x) { double s = 0; for (int i = 1; i < x.length; i++) s += Math.abs(x[i] - x[i - 1]); return s / (x.length - 1); }
    private static double quantile(double[] s, double q) { double p = q * (s.length - 1); int i = (int) p; return s[i] + (p - i) * (s[Math.min(i + 1, s.length - 1)] - s[i]); }
}
