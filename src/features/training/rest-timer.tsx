import { Timer } from "lucide-react";
import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { Button, Field } from "@/shared/ui";

export function RestTimer({
  initial,
  fancy = false,
}: {
  initial: number;
  fancy?: boolean;
}) {
  const { t } = useTranslation();
  const [duration, setDuration] = useState(initial);
  const [left, setLeft] = useState(initial);
  const [deadline, setDeadline] = useState<number>();
  const [paused, setPaused] = useState(false);
  const [ringDuration, setRingDuration] = useState(initial);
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

  function extend(seconds: number) {
    const extra = Math.min(seconds, 900 - left);
    setLeft(left + extra);
    setRingDuration((previous) => Math.min(900, previous + extra));
    if (deadline) setDeadline(deadline + extra * 1000);
  }

  return (
    <section
      className={
        fancy ? "panel form-stack fancy-rest-timer" : "panel timer-panel"
      }
    >
      <div>
        <h2>
          <Timer className="inline-icon" size={20} aria-hidden="true" />
          {t("training.timer")}
        </h2>
        {fancy ? (
          <div
            className="fancy-timer-ring"
            style={
              {
                "--training-progress": `${ringDuration ? (left / ringDuration) * 100 : 0}%`,
              } as CSSProperties
            }
          >
            <div className="fancy-timer-face">
              <time
                className="timer-value"
                role="timer"
                aria-label={t("training.timer")}
              >
                {displayed}
              </time>
              {left > 0 && (
                <span className="muted">
                  {t(
                    deadline
                      ? "training.timerRunning"
                      : paused
                        ? "training.timerPaused"
                        : "training.timerIdle",
                  )}
                </span>
              )}
            </div>
          </div>
        ) : (
          <time className="timer-value">{displayed}</time>
        )}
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
              setRingDuration(value);
              setPaused(false);
            }
          }}
        />
        {deadline ? (
          <Button
            variant="outline"
            onClick={() => {
              setLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
              setDeadline(undefined);
              setPaused(true);
            }}
          >
            {t("training.timerPause")}
          </Button>
        ) : (
          <Button
            variant={fancy ? "primary" : "outline"}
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
            setRingDuration(duration);
            setPaused(false);
          }}
        >
          {t("training.timerReset")}
        </Button>
      </div>
      {fancy && (
        <div className="actions">
          {[15, 30, 60].map((seconds) => (
            <Button
              key={seconds}
              variant="outline"
              disabled={left >= 900}
              onClick={() => extend(seconds)}
            >
              {t("training.timerAdd", { seconds })}
            </Button>
          ))}
          <Button
            variant="ghost"
            disabled={!left}
            onClick={() => {
              setLeft(0);
              setDeadline(undefined);
              setPaused(false);
            }}
          >
            {t("training.endRest")}
          </Button>
        </div>
      )}
    </section>
  );
}
