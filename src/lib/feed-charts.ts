import { init, use, type EChartsCoreOption } from 'echarts/core';
import { BarChart, LineChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';

use([BarChart, LineChart, GridComponent, LegendComponent, TooltipComponent, SVGRenderer]);

type Source = { id: string; name: string };
type Coverage = Source & { count: number; scope: string };
export type FeedAnalytics = {
  hostRows: Coverage[];
  coverage: { name: string; rows: Coverage[] }[];
  history: (Source & { points: [string, number][] })[];
};

export function renderFeedChart(target: HTMLElement, data: FeedAnalytics) {
  const kind = target.dataset.feedPlot;
  const fallback = target.parentElement?.querySelector<HTMLDetailsElement>('[data-feed-values]');
  const form = target.parentElement?.querySelector<HTMLFormElement>('[data-catalog-history-filters]');
  const empty = target.parentElement?.querySelector<HTMLElement>('[data-feed-history-empty]');
  const format = new Intl.NumberFormat('en');
  const root = document.documentElement;
  target.hidden = false;
  const chart = init(target, undefined, { renderer: 'svg' });

  function draw() {
    const theme = getComputedStyle(root);
    const css = (key: string) => theme.getPropertyValue(key).trim();
    const text = css('--muted');
    const color = (id: string) => css(`--provider-${id}`) || css('--accent');
    const tooltip = {
      trigger: 'axis', renderMode: 'richText', confine: true, backgroundColor: css('--panel'),
      borderColor: css('--border'), textStyle: { color: css('--heading') },
    };
    const categoryAxis = { type: 'category', axisTick: { show: false }, axisLine: { lineStyle: { color: css('--border') } } };
    const valuesAxis = {
      type: 'value', minInterval: 1, axisLabel: { color: text },
      splitLine: { lineStyle: { color: css('--border'), opacity: .7 } },
    };
    const legend = { type: 'scroll', bottom: 1, textStyle: { color: text, fontSize: 11 }, pageTextStyle: { color: text } };
    let option: EChartsCoreOption;

    if (kind === 'hosts') {
      option = {
        tooltip: { ...tooltip, trigger: 'item', formatter: ({ data }: { data: Coverage }) =>
          `${data.name}\n${format.format(data.count)} hosts\n${data.scope}` },
        grid: { top: 8, left: 125, right: 52, bottom: 30 },
        xAxis: { ...valuesAxis, splitNumber: 3 },
        yAxis: {
          ...categoryAxis, inverse: true, data: data.hostRows.map(({ name }) => name),
          axisLabel: { color: text, width: 110, overflow: 'truncate', fontSize: 11 },
        },
        series: [{
          type: 'bar', barWidth: 25, label: { show: true, position: 'right', color: css('--heading'), formatter: ({ value }: { value: number }) => format.format(value) },
          data: data.hostRows.map((row) => ({ ...row, value: row.count, itemStyle: { color: color(row.id), borderRadius: [0, 4, 4, 0] } })),
        }],
      };
    } else if (kind === 'frameworks') {
      const providers = [...new Map(data.coverage.flatMap(({ rows }) => rows.map(({ id, name }) => [id, name] as const)))];
      option = {
        tooltip: { ...tooltip, trigger: 'item', formatter: ({ seriesName, name, data }: { seriesName: string; name: string; data: { value: number; scope: string } }) =>
          `${name} · ${seriesName}\n${format.format(data.value)} ${data.scope.toLowerCase()} hosts` },
        legend, grid: { top: 12, left: 49, right: 10, bottom: 53 },
        yAxis: valuesAxis,
        xAxis: { ...categoryAxis, data: data.coverage.map(({ name }) => name), axisLabel: { color: text, interval: 0, fontSize: 11 } },
        series: providers.map(([id, name]) => ({
          name, type: 'bar', barMaxWidth: 23,
          itemStyle: { color: color(id), borderRadius: [4, 4, 0, 0] },
          data: data.coverage.map(({ rows }) => {
            const row = rows.find((entry) => entry.id === id);
            return row ? { value: row.count, scope: row.scope } : null;
          }),
        })),
      };
    } else if (form && empty) {
      const { source, from, through } = Object.fromEntries(new FormData(form));
      const selected = data.history.filter(({ name }) => !source || name === source);
      const dates = [...new Set(selected.flatMap(({ points }) => points.map(([date]) => date)))]
        .filter((date) => (!from || date >= String(from)) && (!through || date <= String(through))).sort();
      empty.hidden = dates.length > 0;
      if (!dates.length) { chart.clear(); return; }
      option = {
        tooltip, legend, grid: { top: 15, left: 55, right: 20, bottom: 60 },
        xAxis: { ...categoryAxis, data: dates, axisLabel: { color: text, hideOverlap: true } },
        yAxis: valuesAxis,
        series: selected.map(({ id, name, points }) => {
          const counts = new Map(points);
          const ink = color(id);
          return { name, type: 'line', data: dates.map((date) => counts.get(date) ?? null), itemStyle: { color: ink },
            lineStyle: { width: 2 }, areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
              colorStops: [{ offset: 0, color: ink }, { offset: 1, color: 'transparent' }] }, opacity: .16 } };
        }),
      };
    } else return;
    chart.setOption({ ...option, animation: false }, { notMerge: true });
    if (fallback) fallback.open = false;
  }

  form?.addEventListener('submit', (event) => event.preventDefault());
  form?.addEventListener('input', draw);
  const resize = new ResizeObserver(() => chart.resize());
  resize.observe(target);
  const themeObserver = new MutationObserver(draw);
  themeObserver.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  draw();
}
