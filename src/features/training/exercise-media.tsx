import { useEffect, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Star, Maximize2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, Notice } from "@/shared/ui";
import { exerciseImage, toggleFavorite } from "./api";
import type { Exercise } from "./model";
import "./fancy-exercises.css";

type Picture = Pick<Exercise, "images" | "name_en">;
export function ExerciseImage({
  exercise,
  index = 0,
  large = false,
  onFailure,
}: {
  onFailure?: (path: string) => void;
  exercise: Picture;
  index?: number;
  large?: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  const [broken, setBroken] = useState("");
  const path = exercise.images?.[index];
  const thumb = path?.replace(".jpg", ".thumb.webp");
  const key =
    !large && !path?.startsWith("user/") && thumb !== broken ? thumb : path;
  useEffect(() => {
    const node = ref.current;
    if (!node || !path) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "150px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [path]);
  const image = useQuery({
    queryKey: ["exercise-image", key],
    queryFn: async () => {
      try {
        return await exerciseImage(key!);
      } catch (error) {
        if (path && key !== path) return exerciseImage(path);
        throw error;
      }
    },
    enabled: !!key && visible,
    staleTime: 600000,
    retry: false,
  });
  useEffect(() => {
    if (path && (image.isError || broken === path)) onFailure?.(path);
  }, [path, image.isError, broken, onFailure]);
  if (!path || image.isError || broken === path) return null;
  return (
    <span
      ref={ref}
      className={large ? "exercise-photo full" : "exercise-photo"}
    >
      {image.data && broken !== key && !image.isError ? (
        <img
          loading="lazy"
          decoding="async"
          alt={large ? exercise.name_en + " · " + (index + 1) : ""}
          src={image.data}
          onError={() => setBroken(key ?? "")}
        />
      ) : null}
    </span>
  );
}

export function Gallery({ exercise }: { exercise: Picture }) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const [failed, setFailed] = useState<string[]>([]);
  const images =
    exercise.images?.filter((path) => !failed.includes(path)) ?? [];
  const count = images.length;
  if (!count) return null;
  const photo = (
    <ExerciseImage
      exercise={{ ...exercise, images }}
      index={index}
      onFailure={(path) => {
        setFailed((prev) => [...prev, path]);
        setIndex(0);
      }}
      large
    />
  );
  return (
    <div className="form-stack">
      {photo}
      {!!count && (
        <div className="actions">
          {count > 1 && (
            <>
              <Button
                variant="outline"
                onClick={() => setIndex((index + count - 1) % count)}
              >
                {t("common.previous")}
              </Button>
              <span aria-live="polite">
                {index + 1} / {count}
              </span>
              <Button
                variant="outline"
                onClick={() => setIndex((index + 1) % count)}
              >
                {t("common.next")}
              </Button>
            </>
          )}
          <Button
            variant="ghost"
            aria-label={t("training.enlarge")}
            onClick={() => dialog.current?.showModal()}
          >
            <Maximize2 size={18} />
          </Button>
          <dialog
            className="exercise-dialog panel"
            ref={dialog}
            aria-label={exercise.name_en}
          >
            <Button onClick={() => dialog.current?.close()}>
              {t("common.close")}
            </Button>
            {photo}
          </dialog>
        </div>
      )}
    </div>
  );
}
export function Favorite({ exercise }: { exercise: Exercise }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const selected = !!exercise.exercise_favorites?.length;
  const change = useMutation({
    mutationFn: () => toggleFavorite(exercise.id, selected),
    onSuccess: () =>
      client.invalidateQueries({
        predicate: (q) => q.queryKey.includes("exercises"),
      }),
  });
  return (
    <>
      <Button
        className="icon-button"
        variant="ghost"
        aria-pressed={selected}
        aria-label={t("training.favorites") + " · " + exercise.name_en}
        onClick={() => change.mutate()}
        disabled={change.isPending}
      >
        <Star size={18} fill={selected ? "currentColor" : "none"} />
      </Button>
      {change.isError && <Notice tone="error">{t("common.error")}</Notice>}
    </>
  );
}
