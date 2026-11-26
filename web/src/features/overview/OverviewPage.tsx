import { ReactNode } from 'react';
import { EmptyState, ErrorBanner, Page, PageHeader, Spinner } from '../../components/ui';
import { useOverviewQuery } from '../../services/api';
import type { LeadStage } from '../../services/types';
import { toUiError } from '../../utils/errors';
import { INTEREST_LABEL, STAGE_LABEL } from '../../utils/labels';
import {
  CHART_COLOR,
  ChartCard,
  ColumnChart,
  HBarChart,
  InfoTip,
  Meter,
  SegmentedBar,
  fmt,
  pct,
} from './charts';

/** Active stages share the "active" blue; closed stages keep their outcome colour everywhere. */
const stageColor = (stage: LeadStage) =>
  stage === 'WON' ? CHART_COLOR.won : stage === 'LOST' ? CHART_COLOR.lost : CHART_COLOR.active;

function StatTile({
  label,
  value,
  info,
  children,
}: {
  label: string;
  value: string;
  info: string;
  children?: ReactNode;
}) {
  return (
    <div className="card flex flex-col justify-between gap-2 p-4">
      <p className="flex items-center gap-1.5 text-sm text-muted">
        {label}
        <InfoTip text={info} />
      </p>
      <p className="text-3xl font-semibold text-navy-900">{value}</p>
      {children}
    </div>
  );
}

/** Company-level pipeline for every role. Aggregates only; no contact details are shown. */
export function OverviewPage() {
  const { data, isLoading, isFetching, error, refetch } = useOverviewQuery();

  const total = data?.totals.all ?? 0;
  const closed = (data?.totals.won ?? 0) + (data?.totals.lost ?? 0);
  const winRate = closed ? (data?.totals.won ?? 0) / closed : 0;
  const meetings = data?.byStage.find((s) => s.stage === 'MEETING_SCHEDULED')?.count ?? 0;

  const stageRows =
    data?.byStage.map((s) => ({
      key: s.stage,
      label: STAGE_LABEL[s.stage],
      value: s.count,
      color: stageColor(s.stage),
    })) ?? [];
  const areaRows = data?.byArea.map((a) => ({ key: a.area, label: a.area, value: a.count })) ?? [];
  const interestRows =
    data?.byInterest.map((i) => ({
      key: i.interest,
      label: INTEREST_LABEL[i.interest],
      value: i.count,
    })) ?? [];
  const areaTotal = areaRows.reduce((n, r) => n + r.value, 0);

  return (
    <Page>
      <PageHeader
        title="Company overview"
        subtitle="Kynhood's business development pipeline at a glance. Hover or tab to any chart for exact numbers."
      />
      <ErrorBanner error={toUiError(error)} onRetry={refetch} />
      {isLoading && <Spinner />}
      {data && total === 0 && (
        <EmptyState title="No leads yet">
          Charts appear here once the sales team adds its first leads.
        </EmptyState>
      )}

      {data && total > 0 && (
        // While refetching, keep the previous charts on screen at reduced opacity.
        <div className={`space-y-6 transition-opacity ${isFetching ? 'opacity-60' : ''}`}>
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Hero: the one number the page leads with, and how it splits. */}
            <section className="card flex flex-col justify-between gap-6 p-6 lg:col-span-7">
              <div>
                <p className="flex items-center gap-1.5 text-sm text-muted">
                  Total leads
                  <InfoTip text="Every lead the team is tracking, excluding archived ones." />
                </p>
                <p className="text-5xl font-semibold text-navy-900">{fmt(total)}</p>
              </div>
              <SegmentedBar
                caption="Where every lead stands"
                parts={[
                  {
                    label: 'Active',
                    value: data.totals.active,
                    color: CHART_COLOR.active,
                    hint: 'New, contacted, interested or meeting scheduled',
                  },
                  {
                    label: 'Won',
                    value: data.totals.won,
                    color: CHART_COLOR.won,
                    hint: 'Onboarded to Kynhood',
                  },
                  {
                    label: 'Lost',
                    value: data.totals.lost,
                    color: CHART_COLOR.lost,
                    hint: 'Closed without a deal',
                  },
                ]}
              />
            </section>

            <div className="grid grid-cols-2 gap-4 lg:col-span-5">
              <StatTile
                label="Active"
                value={fmt(data.totals.active)}
                info="Leads still being worked: New lead, Contacted, Interested or Meeting scheduled."
              >
                <p className="text-xs text-muted">{pct(data.totals.active, total)} of pipeline</p>
              </StatTile>
              <StatTile
                label="Meetings"
                value={fmt(meetings)}
                info="Leads currently at the Meeting scheduled stage."
              >
                <p className="text-xs text-muted">{pct(meetings, data.totals.active)} of active</p>
              </StatTile>
              <StatTile
                label="Won this month"
                value={fmt(data.wonThisMonth)}
                info="Leads moved to Won since the 1st of this month (IST)."
              >
                <p className="text-xs text-muted">{fmt(data.totals.won)} won in total</p>
              </StatTile>
              <StatTile
                label="Win rate"
                value={closed ? pct(data.totals.won, closed) : '—'}
                info="Won ÷ (Won + Lost). Only closed leads count, so active leads don't lower it."
              >
                <Meter value={winRate} label={`Win rate ${Math.round(winRate * 100)}%`} />
              </StatTile>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <ChartCard
              className="lg:col-span-7"
              title="Pipeline by stage"
              info="How many leads sit at each stage right now. Blue stages are active; green is won and red is lost."
              table={stageRows.map((r) => ({
                label: r.label,
                value: r.value,
                share: pct(r.value, total),
              }))}
            >
              <HBarChart rows={stageRows} total={total} />
            </ChartCard>
            <ChartCard
              className="lg:col-span-5"
              title="Demand by interest"
              info="What businesses want from Kynhood. A lead can have several interests, so these add up to more than the total."
              table={interestRows.map((r) => ({ label: r.label, value: r.value }))}
            >
              <ColumnChart rows={interestRows} total={total} />
            </ChartCard>
          </div>

          <ChartCard
            title="Top areas"
            info="The 10 areas with the most leads, across every stage."
            table={areaRows.map((r) => ({
              label: r.label,
              value: r.value,
              share: pct(r.value, total),
            }))}
          >
            {areaRows.length ? (
              <HBarChart rows={areaRows} total={Math.max(total, areaTotal)} twoColumns />
            ) : (
              <p className="text-sm text-muted">No areas yet.</p>
            )}
          </ChartCard>
        </div>
      )}
    </Page>
  );
}
