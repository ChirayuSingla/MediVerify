import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Volume2, Pause, Square } from "lucide-react";

export default function Speech({ text }: { text: string }) {
  const { t, i18n } = useTranslation();
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [state, setState] = useState<"idle" | "speaking" | "paused">("idle");
  const synth =
    typeof window !== "undefined" ? window.speechSynthesis : undefined;
  useEffect(() => {
    if (!synth) return;
    const update = () => setVoices(synth.getVoices());
    update();
    synth.addEventListener("voiceschanged", update);
    return () => {
      synth.removeEventListener("voiceschanged", update);
      synth.cancel();
    };
  }, [synth]);
  useEffect(() => {
    synth?.cancel();
    setState("idle");
  }, [i18n.language, text, synth]);
  const voice = voices.find(
    (v) => v.localService && v.lang.split("-")[0] === i18n.language,
  );
  if (!synth || !voice)
    return (
      <p className="voice-note">
        <Volume2 size={18} />
        {t("voiceUnavailable")}
      </p>
    );
  function speak() {
    synth!.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = voice!.lang;
    utterance.voice = voice!;
    utterance.rate = 0.85;
    utterance.onend = () => setState("idle");
    utterance.onerror = () => setState("idle");
    synth!.speak(utterance);
    setState("speaking");
  }
  return (
    <div className="speech no-print">
      <button type="button" onClick={speak}>
        <Volume2 size={20} />
        {t("listen")}
      </button>
      {state !== "idle" && (
        <>
          <button
            type="button"
            onClick={() => {
              if (state === "paused") {
                synth.resume();
                setState("speaking");
              } else {
                synth.pause();
                setState("paused");
              }
            }}
          >
            <Pause size={20} />
            {t(state === "paused" ? "resume" : "pause")}
          </button>
          <button
            type="button"
            onClick={() => {
              synth.cancel();
              setState("idle");
            }}
          >
            <Square size={20} />
            {t("stop")}
          </button>
        </>
      )}
    </div>
  );
}
