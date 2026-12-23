package de.lukaschewitsch.technolovers;

import androidx.media3.common.C;
import androidx.media3.common.audio.AudioProcessor;
import androidx.media3.common.audio.BaseAudioProcessor;
import java.nio.ByteBuffer;

/** Hängt die Klangverarbeitung in den Player ein. */
final class DspProcessor extends BaseAudioProcessor {
    final Dsp dsp = new Dsp();
    final AdEar ear = new AdEar();
    private final double[] out = new double[2];

    @Override protected AudioProcessor.AudioFormat onConfigure(AudioProcessor.AudioFormat f) throws AudioProcessor.UnhandledAudioFormatException {
        if (f.encoding != C.ENCODING_PCM_16BIT) throw new AudioProcessor.UnhandledAudioFormatException(f);
        return f.channelCount <= 2 ? f : AudioProcessor.AudioFormat.NOT_SET;
    }

    @Override public void queueInput(ByteBuffer in) {
        int size = in.remaining();
        if (size == 0) return;
        ByteBuffer o = replaceOutputBuffer(size);
        boolean stereo = inputAudioFormat.channelCount == 2;
        while (in.hasRemaining()) {
            double l = in.getShort() / 32768.0, r = stereo ? in.getShort() / 32768.0 : l;
            ear.push(l, r);
            dsp.frame(l, r, out);
            o.putShort(pcm(out[0]));
            if (stereo) o.putShort(pcm(out[1]));
        }
        dsp.written();
        o.flip();
    }

    private static short pcm(double v) { return (short) Math.max(-32768, Math.min(32767, Math.round(v * 32768))); }

    @Override protected void onFlush() {
        int rate = inputAudioFormat.sampleRate > 0 ? inputAudioFormat.sampleRate : 44100;
        dsp.start(rate);
        ear.reset(rate);
    }
}
