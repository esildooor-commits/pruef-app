package de.lukaschewitsch.technolovers;

/** Klangverarbeitung ohne Android-Abhängigkeit: 10-Band-EQ, Bass, Stereobreite, Balance, Pegelausgleich, Limiter, Spektrum. */
final class Dsp {
    static final int[] FREQ = {31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000};

    /** Unveränderliche Einstellungen, werden als Ganzes ausgetauscht. */
    static final class Settings {
        boolean on = false, level = false;
        final float[] gain = new float[FREQ.length]; // dB
        float bass = 0;      // dB, 0..12
        float width = 1;     // 0 = mono, 1 = normal, 2 = breit
        float balance = 0;   // -1 links .. 1 rechts
    }

    private volatile Settings next = new Settings();
    private Settings cur;
    private int rate = 44100;
    private final int n = FREQ.length + 1;
    private final double[] b0 = new double[n], b1 = new double[n], b2 = new double[n], a1 = new double[n], a2 = new double[n];
    private final boolean[] use = new boolean[n];
    private final double[] z1 = new double[2 * n], z2 = new double[2 * n];
    private double pre = 1, lim = 1, limRel, env, envAtt, envRel, balL = 1, balR = 1;

    private static final int RING = 1 << 16;
    private final float[] ring = new float[RING];
    private volatile int pos;
    private volatile long lastWrite;

    void set(Settings s) { next = s; }

    void start(int sampleRate) {
        rate = sampleRate;
        java.util.Arrays.fill(z1, 0);
        java.util.Arrays.fill(z2, 0);
        lim = 1;
        env = 0;
        cur = null;
    }

    private void apply(Settings s) {
        cur = s;
        double max = 0;
        for (int i = 0; i < FREQ.length; i++) {
            use[i] = Math.abs(s.gain[i]) > 0.05 && FREQ[i] < rate * 0.46;
            if (use[i]) peak(i, FREQ[i], s.gain[i], 1.1);
            max = Math.max(max, s.gain[i]);
        }
        int b = FREQ.length;
        use[b] = s.bass > 0.05;
        if (use[b]) shelf(b, 95, s.bass);
        max = Math.max(max, s.bass);
        pre = Math.pow(10, -max * 0.5 / 20);  // Platz für Anhebungen, den Rest fängt der Limiter ab
        limRel = 1 - Math.exp(-1 / (rate * 0.25));
        envAtt = 1 - Math.exp(-1 / (rate * 0.03));
        envRel = 1 - Math.exp(-1 / (rate * 0.6));
        balL = Math.min(1, 1 - s.balance);
        balR = Math.min(1, 1 + s.balance);
        for (int i = 0; i < n; i++) if (!use[i]) z1[2 * i] = z1[2 * i + 1] = z2[2 * i] = z2[2 * i + 1] = 0;
    }

    private void coef(int i, double B0, double B1, double B2, double A0, double A1, double A2) {
        b0[i] = B0 / A0; b1[i] = B1 / A0; b2[i] = B2 / A0; a1[i] = A1 / A0; a2[i] = A2 / A0;
    }

    private void peak(int i, double f, double db, double q) {
        double A = Math.pow(10, db / 40), w = 2 * Math.PI * f / rate, al = Math.sin(w) / (2 * q), c = Math.cos(w);
        coef(i, 1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A);
    }

    private void shelf(int i, double f, double db) {
        double A = Math.pow(10, db / 40), w = 2 * Math.PI * f / rate, c = Math.cos(w), al = Math.sin(w) / 2 * Math.sqrt(2), r = 2 * Math.sqrt(A) * al;
        coef(i, A * ((A + 1) - (A - 1) * c + r), 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - r),
                (A + 1) + (A - 1) * c + r, -2 * ((A - 1) + (A + 1) * c), (A + 1) + (A - 1) * c - r);
    }

    /** Verarbeitet ein Stereo-Paar; Werte -1..1, Ergebnis in out[0], out[1]. */
    void frame(double l, double r, double[] out) {
        if (cur != next) apply(next);
        if (cur.on) {
            l *= pre; r *= pre;
            for (int i = 0; i < n; i++) {
                if (!use[i]) continue;
                int L = 2 * i, R = L + 1;
                double y = b0[i] * l + z1[L];
                z1[L] = b1[i] * l - a1[i] * y + z2[L];
                z2[L] = b2[i] * l - a2[i] * y;
                l = y;
                y = b0[i] * r + z1[R];
                z1[R] = b1[i] * r - a1[i] * y + z2[R];
                z2[R] = b2[i] * r - a2[i] * y;
                r = y;
            }
            if (cur.width != 1) {
                double m = (l + r) / 2, s = (l - r) / 2 * cur.width;
                l = m + s; r = m - s;
            }
            l *= balL; r *= balR;
            if (cur.level) {
                double p = (l * l + r * r) / 2;
                env += (p - env) * (p > env ? envAtt : envRel);
                double db = 10 * Math.log10(env + 1e-9);
                double g = (db > -24 ? (-24 - db) * 0.6 : 0) + 7;
                g = Math.pow(10, g / 20);
                l *= g; r *= g;
            }
            double p = Math.max(Math.abs(l), Math.abs(r)), t = p > 0.98 ? 0.98 / p : 1;
            lim = t < lim ? t : Math.min(t, lim + (1 - lim) * limRel);
            l *= lim; r *= lim;
        }
        out[0] = l; out[1] = r;
        ring[pos] = (float) ((l + r) / 2);
        pos = (pos + 1) & (RING - 1);
    }

    void written() { lastWrite = System.nanoTime(); }

    /** Balken 0..100 für die Anzeige. delay gleicht den Vorlauf des Audiopuffers aus. */
    int[] spectrum(int bands, double delay) {
        int[] v = new int[bands];
        if (System.nanoTime() - lastWrite > 5_000_000_000L) return v;
        int N = 2048, at = pos - N - (int) (delay * rate);
        double[] re = new double[N], im = new double[N];
        for (int i = 0; i < N; i++) re[i] = ring[(at + i) & (RING - 1)] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
        fft(re, im);
        double lo = 40, hi = Math.min(15000, rate * 0.45);
        for (int b = 0; b < bands; b++) {
            double f1 = lo * Math.pow(hi / lo, (double) b / bands), f2 = lo * Math.pow(hi / lo, (b + 1.0) / bands);
            int k1 = Math.max(1, (int) (f1 * N / rate)), k2 = Math.max(k1 + 1, (int) (f2 * N / rate));
            double m = 0;
            for (int k = k1; k < k2; k++) m = Math.max(m, re[k] * re[k] + im[k] * im[k]);
            double db = 10 * Math.log10(m / (N / 4.0 * N / 4.0) + 1e-12) + 3.5 * Math.log(f1 / lo) / Math.log(2) * 0.8;
            v[b] = (int) Math.max(0, Math.min(100, (db + 52) * 2.1));
        }
        return v;
    }

    private static void fft(double[] re, double[] im) {
        int N = re.length;
        for (int i = 1, j = 0; i < N; i++) {
            int bit = N >> 1;
            for (; (j & bit) != 0; bit >>= 1) j ^= bit;
            j ^= bit;
            if (i < j) { double t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
        }
        for (int len = 2; len <= N; len <<= 1) {
            double a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
            for (int i = 0; i < N; i += len) {
                double cr = 1, ci = 0;
                for (int k = 0; k < len / 2; k++) {
                    int u = i + k, w = u + len / 2;
                    double xr = re[w] * cr - im[w] * ci, xi = re[w] * ci + im[w] * cr;
                    re[w] = re[u] - xr; im[w] = im[u] - xi; re[u] += xr; im[u] += xi;
                    double nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
                }
            }
        }
    }
}
