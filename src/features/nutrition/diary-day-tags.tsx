import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, Notice, Spinner } from "@/shared/ui";
import { diaryDayTags, setDiaryDayTag } from "./api";
import { diaryDayTagOptions } from "./model";
import type { DiaryDayTag } from "./model";

export function DiaryDayTags({ owner, day }: { owner: string; day: string }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const queryKey = ["diary-day-tags", owner, day];
  const tags = useQuery({ queryKey, queryFn: () => diaryDayTags(owner, day) });
  const selectedTags = tags.data;
  const toggle = useMutation({
    mutationFn: ({ tag, selected }: { tag: DiaryDayTag; selected: boolean }) =>
      setDiaryDayTag(owner, day, tag, selected),
    onSuccess: (_data, { tag, selected }) => {
      client.setQueryData<DiaryDayTag[]>(queryKey, (previous = []) =>
        selected
          ? [...new Set([...previous, tag])]
          : previous.filter((item) => item !== tag),
      );
      return client.invalidateQueries({ queryKey });
    },
  });

  return (
    <section
      className="panel form-stack"
      aria-labelledby="diary-day-tags-heading"
    >
      <h2 id="diary-day-tags-heading">{t("nutrition.dayTags")}</h2>
      {tags.isPending && <Spinner />}
      {tags.isError && (
        <div className="actions">
          <Notice tone="error">{t("nutrition.dayTagsLoadError")}</Notice>
          <Button variant="outline" onClick={() => void tags.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      )}
      {selectedTags && (
        <div className="actions">
          {diaryDayTagOptions.map((tag) => {
            const selected = selectedTags.includes(tag);
            return (
              <Button
                key={tag}
                variant="outline"
                aria-pressed={selected}
                disabled={toggle.isPending}
                onClick={() => toggle.mutate({ tag, selected: !selected })}
              >
                {selected && <Check size={16} aria-hidden="true" />}
                {t(`nutrition.dayTag.${tag}`)}
              </Button>
            );
          })}
        </div>
      )}
      {toggle.isError && (
        <Notice tone="error">{t("nutrition.dayTagSaveError")}</Notice>
      )}
    </section>
  );
}
