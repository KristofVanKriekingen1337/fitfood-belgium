import { BrowserMultiFormatReader } from "@zxing/browser";
import type { IScannerControls } from "@zxing/browser";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Notice } from "@/shared/ui";

export function BarcodeScanner({
  onScan,
  onClose,
}: {
  onScan: (text: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const preview = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!preview.current) return;
    const video: HTMLVideoElement = preview.current;
    let active = true;
    let stream: MediaStream | undefined;
    let controls: IScannerControls | undefined;
    const stop = () => {
      controls?.stop();
      stream?.getTracks().forEach((track) => track.stop());
    };
    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia)
          throw new Error("Camera unavailable");
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" } },
        });
        if (!active) {
          stop();
          return;
        }
        controls = await new BrowserMultiFormatReader().decodeFromStream(
          stream,
          video,
          (reading, _error, scanner) => {
            const value = reading?.getText();
            if (active && value && /^[0-9]{6,18}$/.test(value)) {
              active = false;
              scanner.stop();
              stop();
              onScan(value);
            }
          },
        );
        if (!active) stop();
      } catch {
        stop();
        if (active) setFailed(true);
      }
    }
    void start();
    return () => {
      active = false;
      stop();
    };
  }, [onScan]);

  return (
    <section className="panel form-stack">
      <h2>{t("food.scan")}</h2>
      {failed ? (
        <Notice tone="error">{t("food.cameraError")}</Notice>
      ) : (
        <video
          className="scanner-video"
          ref={preview}
          muted
          playsInline
          aria-label={t("food.scan")}
        />
      )}
      <div>
        <Button variant="outline" onClick={onClose}>
          {t("common.close")}
        </Button>
      </div>
    </section>
  );
}
