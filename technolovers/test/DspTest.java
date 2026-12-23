package de.lukaschewitsch.technolovers;

public class DspTest {
    static int bad = 0;
    static void ok(String n, boolean c, Object v) { System.out.println((c ? "ok   " : "FEHLER ") + n + "  " + v); if (!c) bad++; }
    /** Verstärkung in dB bei einer Frequenz, leises Signal */
    static double[] gain(Dsp.Settings s, double f, double amp, double phaseR) {
        Dsp d = new Dsp(); d.set(s); d.start(44100); double[] o = new double[2]; double l = 0, r = 0, in = 0, pk = 0;
        for (int i = 0; i < 88200; i++) { double x = amp * Math.sin(2 * Math.PI * f * i / 44100), y = x * phaseR; d.frame(x, y, o);
            pk = Math.max(pk, Math.max(Math.abs(o[0]), Math.abs(o[1]))); if (i > 44100) { l += o[0] * o[0]; r += o[1] * o[1]; in += x * x; } }
        return new double[]{10 * Math.log10(l / in + 1e-12), 10 * Math.log10(r / in + 1e-12), pk};
    }
    public static void main(String[] a) {
        Dsp.Settings s = new Dsp.Settings();
        double g = gain(s, 1000, .5, 1)[0]; ok("aus = unveraendert", Math.abs(g) < 1e-9, g);
        s.on = true; g = gain(s, 1000, .5, 1)[0]; ok("neutral = unveraendert", Math.abs(g) < 1e-9, g);
        for (int i = 0; i < 10; i++) { s = new Dsp.Settings(); s.on = true; s.gain[i] = 12; g = gain(s, Dsp.FREQ[i], .02, 1)[0]; ok("Band " + Dsp.FREQ[i] + " +12", Math.abs(g - 6) < .3, g);
            s = new Dsp.Settings(); s.on = true; s.gain[i] = -12; g = gain(s, Dsp.FREQ[i], .02, 1)[0]; ok("Band " + Dsp.FREQ[i] + " -12", Math.abs(g + 12) < .3, g); }
        s = new Dsp.Settings(); s.on = true; s.bass = 10; double lo = gain(s, 40, .02, 1)[0], hi = gain(s, 3000, .02, 1)[0]; ok("Bass hebt nur tief", lo - hi > 9, lo + " / " + hi);
        s = new Dsp.Settings(); s.on = true; s.width = 0; g = gain(s, 500, .3, -1)[0]; ok("Mono loescht Seitensignal", g < -80, g);
        s.width = 2; g = gain(s, 500, .1, -1)[0]; ok("Breite 2 = +6 dB Seite", Math.abs(g - 6) < .1, g);
        s = new Dsp.Settings(); s.on = true; s.balance = 1; double[] v = gain(s, 500, .3, 1); ok("Balance rechts", v[0] < -80 && Math.abs(v[1]) < .01, v[0] + " / " + v[1]);
        s = new Dsp.Settings(); s.on = true; java.util.Arrays.fill(s.gain, 12); s.bass = 12; s.width = 2; double pk = 0; for (double f : new double[]{40, 100, 1000, 9000}) pk = Math.max(pk, gain(s, f, 1, 1)[2]); ok("kein Uebersteuern bei Vollausschlag", pk <= .9801, pk);
        s = new Dsp.Settings(); s.on = true; s.level = true; double q = gain(s, 1000, .05, 1)[0], l = gain(s, 1000, .9, 1)[0]; ok("Pegelausgleich", q > 5 && l < -3, q + " / " + l);
        Dsp d = new Dsp(); d.start(44100); double[] o = new double[2]; for (int i = 0; i < 44100; i++) { double x = .5 * Math.sin(2 * Math.PI * 1000 * i / 44100); d.frame(x, x, o); } d.written();
        int[] sp = d.spectrum(28, .1); int m = 0; for (int i = 0; i < 28; i++) if (sp[i] > sp[m]) m = i; double fb = 40 * Math.pow(375, m / 28.0); ok("Spektrum zeigt 1 kHz", fb > 650 && fb < 1100, fb + " " + java.util.Arrays.toString(sp));
        s = new Dsp.Settings(); s.on = true; s.level = true; java.util.Arrays.fill(s.gain, 3); s.bass = 4; d = new Dsp(); d.set(s); d.start(44100); long t = System.nanoTime(); for (int i = 0; i < 44100 * 60; i++) d.frame(Math.sin(i * .1) * .5, Math.sin(i * .13) * .5, o); double ms = (System.nanoTime() - t) / 1e6; ok("1 Minute Ton gerechnet", ms < 6000, ms + " ms");
        // Echte Messwerte: 90 s mit Werbung (anderer Sender), danach 90 s Techno. Nur Pegel, kein Ton.
        byte[] fx; try { fx = java.nio.file.Files.readAllBytes(java.nio.file.Path.of(System.getProperty("ad", "test/ad-pegel.bin"))); } catch (java.io.IOException e) { throw new RuntimeException(e); }
        int half = fx.length / 14; for (int part = 0; part < 2; part++) { AdEar ear = new AdEar(); ear.reset(44100); int[] hits = {0}; ear.onAd = () -> hits[0]++;
            for (int i = part * half; i < (part + 1) * half; i++) { float[] b = new float[7]; for (int k = 0; k < 7; k++) b[k] = fx[i * 7 + k] & 255; ear.bands(b); }
            ok(part == 0 ? "Werbung wird erkannt" : "Techno ist keine Werbung", part == 0 ? hits[0] > 0 : hits[0] == 0, hits[0]); }
        System.exit(bad);
    }
}
