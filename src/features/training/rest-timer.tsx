import { Timer } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Field } from "@/shared/ui";

export function RestTimer({ initial }: { initial: number }) {
  const { t } = useTranslation();
  const [duration, setDuration] = useState(initial);
  const [left, setLeft] = useState(initial);
  const [deadline, setDeadline] = useState<number>();
  const displayed =
    String(Math.floor(left / 60)).padStart(2, "0") +
    ":" +
    String(left % 60).padStart(2, "0");

  useEffect(() => {
    if (!deadline) return;
    const timer = window.setInterval(() => {
      const remainder = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setLeft(remainder);
      if (!remainder) setDeadline(undefined);
    }, 200);
    return () => window.clearInterval(timer);
  }, [deadline]);

  return (
    <section className="panel timer-panel">
      <div>
        <h2>
          <Timer className="inline-icon" size={20} aria-hidden="true" />
          {t("training.timer")}
        </h2>
        <time className="timer-value">{displayed}</time>
        {!left && !deadline && (
          <span className="muted" role="status">
            {t("training.timerDone")}
          </span>
        )}
      </div>
      <div className="actions">
        <Field
          label={t("training.rest")}
          value={duration}
          type="number"
          min={0}
          max={900}
          disabled={Boolean(deadline)}
          onChange={(event) => {
            const value = Number(event.target.value);
            if (Number.isInteger(value) && value >= 0 && value <= 900) {
              setDuration(value);
              setLeft(value);
            }
          }}
        />
        {deadline ? (
          <Button
            variant="outline"
            onClick={() => {
              setLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
              setDeadline(undefined);
            }}
          >
            {t("training.timerPause")}
          </Button>
        ) : (
          <Button
            variant="outline"
            disabled={!left}
            onClick={() => setDeadline(Date.now() + left * 1000)}
          >
            {t("training.timerStart")}
          </Button>
        )}
        <Button
          variant="ghost"
          onClick={() => {
            setLeft(duration);
            setDeadline(undefined);
          }}
        >
          {t("training.timerReset")}
        </Button>
      </div>
    </section>
  );
}
