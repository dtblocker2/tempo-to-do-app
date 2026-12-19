import { listenForSpeech } from './android';

export interface VoiceOutcome {
  text?: string;
  error?: string;
  cancelled?: boolean;
}

type BrowserSpeechRecognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
};

/**
 * Captures one spoken task. In the Android app this asks for microphone
 * permission when needed and opens the phone's speech recognizer. In a web
 * browser it falls back to the browser speech API (Chrome and Edge).
 */
export async function captureVoice(): Promise<VoiceOutcome> {
  const native = await listenForSpeech();
  if (native) {
    return native.ok ? { text: native.text } : { error: native.message, cancelled: native.cancelled };
  }

  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  const SpeechCtor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!SpeechCtor) {
    return {
      error: 'Voice input is not supported here. In the Android app Tempo uses your phone microphone. In a browser, use Chrome or Edge.',
    };
  }

  return new Promise<VoiceOutcome>((resolve) => {
    let settled = false;
    const finish = (outcome: VoiceOutcome) => {
      if (settled) return;
      settled = true;
      resolve(outcome);
    };
    try {
      const recognition = new SpeechCtor();
      recognition.lang = navigator.language || 'en-US';
      recognition.interimResults = false;
      recognition.continuous = false;
      recognition.onresult = (event) => {
        const said = (event.results?.[0]?.[0]?.transcript ?? '').trim();
        finish(said ? { text: said } : { error: 'I did not catch that. Please try again.' });
      };
      recognition.onerror = (event) => {
        const code = event?.error ?? '';
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          finish({ error: 'Microphone permission is needed for voice input. Allow the microphone and try again.' });
        } else if (code === 'no-speech') {
          finish({ error: 'I did not catch that. Please try again.' });
        } else if (code === 'aborted') {
          finish({ cancelled: true });
        } else {
          finish({ error: 'Voice input stopped. Check microphone permission.' });
        }
      };
      recognition.onend = () => finish({ cancelled: true });
      recognition.start();
    } catch {
      finish({ error: 'Could not start voice input.' });
    }
  });
}
