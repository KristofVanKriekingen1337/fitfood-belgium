import { useTranslation } from "react-i18next";
import { useState } from "react";
import { Play } from "lucide-react";
import { Button } from "@/shared/ui";

export function VideoPlayer({
  id,
  title,
  inline = false,
}: {
  id: string;
  title: string;
  inline?: boolean;
}) {
  const { t } = useTranslation();
  const [playing, setPlaying] = useState(inline);
  if (!/^[a-zA-Z0-9_-]{11}$/.test(id)) return null;
  return (
    <div className="coach-player">
      {playing ? (
        <iframe
          title={title}
          loading="lazy"
          src={"https://www.youtube-nocookie.com/embed/" + id}
          referrerPolicy="strict-origin-when-cross-origin"
          allow="encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
        />
      ) : (
        <Button
          variant="ghost"
          className="coach-preview"
          aria-label={t("coaching.play") + " · " + title}
          onClick={() => setPlaying(true)}
        >
          <img
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            src={"https://i.ytimg.com/vi/" + id + "/mqdefault.jpg"}
          />
          <Play aria-hidden="true" />
        </Button>
      )}
      <a
        className="text-link"
        href={"https://www.youtube.com/watch?v=" + id}
        target="_blank"
        rel="noopener noreferrer"
      >
        {t("coaching.watchOnYouTube")}
      </a>
    </div>
  );
}
