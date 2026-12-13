import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { NutritionDay } from "./api";

type Props = {
  summary?: React.ReactNode;
  rows: NutritionDay[];
  unit: string;
  mode: "line" | "bar";
  target: boolean;
  diaryPath?: string;
};

export function ReportChart({
  rows,
  unit,
  mode,
  target,
  diaryPath,
  summary,
}: Props) {
  const { t, i18n } = useTranslation();
  const number = new Intl.NumberFormat(i18n.language, {
    maximumFractionDigits: 2,
  }).format;
  const date = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const formatDay = (day: string) => date.format(new Date(day + "T12:00:00Z"));
  const showTarget = target && rows.some((row) => row.target !== null);
  const hasData = rows.some(
    (row) => row.actual !== null || row.target !== null,
  );
  const shared = (
    <>
      <CartesianGrid stroke="var(--border)" vertical={false} />
      <XAxis
        dataKey="day"
        tickFormatter={
          summary
            ? (day: string) =>
                new Date(day + "T12:00:00Z").toLocaleDateString(i18n.language, {
                  day: "numeric",
                  month: "short",
                  year: "2-digit",
                  timeZone: "UTC",
                })
            : formatDay
        }
        stroke="var(--muted)"
        minTickGap={30}
      />
      <YAxis
        width={summary ? "auto" : 60}
        tickFormatter={summary ? number : undefined}
        stroke="var(--muted)"
        unit={unit ? " " + unit : ""}
      />
      <Tooltip
        labelFormatter={(value) =>
          typeof value === "string" ? formatDay(value) : value
        }
        contentStyle={{
          background: "var(--card)",
          borderColor: "var(--field-border)",
        }}
      />
      <Legend />
    </>
  );
  return (
    <section
      className={summary ? "panel report-dashboard" : "panel form-stack"}
    >
      {summary}
      <div className={summary ? "form-stack report-content" : "form-stack"}>
        {!hasData && <p className="muted">{t("reporting.noData")}</p>}
        {hasData && (
          <div className="report-plot">
            <ResponsiveContainer width="100%" height="100%">
              {mode === "line" ? (
                <LineChart data={rows} accessibilityLayer>
                  {shared}
                  <Line
                    type="linear"
                    dataKey="actual"
                    name={t("reporting.actual")}
                    stroke="var(--primary)"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    isAnimationActive={false}
                  />
                  {showTarget && (
                    <Line
                      type="stepAfter"
                      dataKey="target"
                      name={t("reporting.target")}
                      stroke="var(--accent-light)"
                      strokeDasharray="5 3"
                      dot={false}
                      isAnimationActive={false}
                    />
                  )}
                </LineChart>
              ) : (
                <BarChart data={rows} accessibilityLayer>
                  {shared}
                  <Bar
                    dataKey="actual"
                    name={t("reporting.actual")}
                    fill="var(--primary)"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                  {showTarget && (
                    <Bar
                      dataKey="target"
                      name={t("reporting.target")}
                      fill="var(--accent-light)"
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={false}
                    />
                  )}
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        )}
        {hasData && (
          <details>
            <summary>{t("reporting.dataTable")}</summary>
            <table className="report-table">
              <caption className="sr-only">{t("reporting.dataTable")}</caption>
              <thead>
                <tr>
                  <th scope="col">{t("reporting.date")}</th>
                  <th scope="col">
                    {t("reporting.actual")}
                    {unit && " (" + unit + ")"}
                  </th>
                  {showTarget && <th scope="col">{t("reporting.target")}</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.day}>
                    <th scope="row">
                      {diaryPath ? (
                        <Link
                          to={diaryPath + "?date=" + row.day}
                          className="text-link"
                        >
                          {formatDay(row.day)}
                        </Link>
                      ) : (
                        formatDay(row.day)
                      )}
                    </th>
                    <td>
                      {row.actual === null
                        ? t("reporting.missing")
                        : number(row.actual)}
                      {row.partial && (
                        <small className="muted">
                          {t("nutrition.partial")}
                        </small>
                      )}
                    </td>
                    {showTarget && (
                      <td>{row.target === null ? "—" : number(row.target)}</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        )}
      </div>
    </section>
  );
}
