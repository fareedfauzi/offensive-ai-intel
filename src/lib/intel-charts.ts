// Lazily imported chart renderers for the Infrastructure and Feed intelligence views.
// Every input comes from a JSON payload embedded at build time; nothing here performs network requests.
import { whenInView } from './visible';
import { init, use, type EChartsCoreOption, type EChartsType } from 'echarts/core';
import { BarChart, HeatmapChart, LineChart, PieChart, TreemapChart } from 'echarts/charts';
import { GraphicComponent, GridComponent, LegendComponent, TooltipComponent, VisualMapComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';

use([BarChart, HeatmapChart, LineChart, PieChart, TreemapChart, GraphicComponent, GridComponent, LegendComponent,
  TooltipComponent, VisualMapComponent, SVGRenderer]);

type Rank = { label: string; count: number };
export type IntelPayload = {
  kind?: Rank[];
  level?: Rank[];
  levelHosts?: number;
  asns?: Rank[];
  c2?: { frameworks: { id: string; name: string }[]; rows: { name: string; hosts: number; cells: number[] }[] };
  clusters?: { name: string; framework: string; hosts: number; firstSeen?: string }[];
  frameworkShare?: Rank[];
  hostRows?: { id: string; name: string; count: number; scope: string }[];
  coverage?: { id: string; name: string; rows: { id: string; name: string; count: number; scope: string }[] }[];
  history?: { id: string; name: string; unit: string; points: [string, number][] }[];
  changes?: { id: string; name: string; unit: string; points: [string, number][] }[];
  indicators?: { id: string; name: string; total?: number; types: { type: string; count: number }[] }[];
};

const palette = ['#8e72ed', '#27ab9d', '#36a9de', '#dc77a8', '#dd9e44', '#787be8', '#8abc6d', '#c47a98', '#5fb6c9', '#b58de0'];
const format = new Intl.NumberFormat('en');

function theme() {
  const style = getComputedStyle(document.documentElement);
  const css = (key: string) => style.getPropertyValue(key).trim();
  return { css, text: css('--muted'), heading: css('--heading'), border: css('--border'), panel: css('--panel'),
    provider: (id: string) => css(`--provider-${id}`) || css('--accent') };
}

function option(kind: string, data: IntelPayload, form?: FormData): EChartsCoreOption | string {
  const { text, heading, border, panel, provider } = theme();
  const tooltip = { renderMode: 'richText', confine: true, backgroundColor: panel, borderColor: border, textStyle: { color: heading, fontSize: 12 } };
  const valueAxis = { type: 'value', minInterval: 1, axisLabel: { color: text }, splitLine: { lineStyle: { color: border, opacity: .7 } } };
  const categoryAxis = { type: 'category', axisTick: { show: false }, axisLine: { lineStyle: { color: border } }, axisLabel: { color: text, fontSize: 11 } };
  const legend = { type: 'scroll', bottom: 0, textStyle: { color: text, fontSize: 11 }, pageTextStyle: { color: text } };
  const ranked = (rows: Rank[], unit: string, color: string | ((index: number) => string)) => ({
    tooltip: { ...tooltip, trigger: 'item', formatter: ({ name, value }: { name: string; value: number }) => `${name}\n${format.format(value)} ${unit}` },
    grid: { top: 6, left: 8, right: 56, bottom: 6, containLabel: true },
    xAxis: { ...valueAxis, show: false },
    yAxis: { ...categoryAxis, inverse: true, data: rows.map(({ label }) => label), axisLabel: { color: text, fontSize: 11, width: 120, overflow: 'truncate' } },
    series: [{ type: 'bar', barMaxWidth: 18, label: { show: true, position: 'right', color: heading, fontSize: 11, formatter: ({ value }: { value: number }) => format.format(value) },
      data: rows.map(({ label, count }, index) => ({ name: label, value: count,
        itemStyle: { color: typeof color === 'string' ? color : color(index), borderRadius: [0, 4, 4, 0] } })) }],
  });
  const donut = (rows: Rank[], unit: string) => ({
    tooltip: { ...tooltip, trigger: 'item', formatter: ({ name, value, percent }: { name: string; value: number; percent: number }) =>
      `${name}\n${format.format(value)} ${unit} (${percent}%)` },
    legend: { ...legend, bottom: 0 },
    series: [{ type: 'pie', radius: ['48%', '74%'], center: ['50%', '45%'], avoidLabelOverlap: true,
      itemStyle: { borderColor: panel, borderWidth: 2 }, label: { color: heading, formatter: '{d}%', fontSize: 12 },
      data: rows.map(({ label, count }, index) => ({ name: label, value: count, itemStyle: { color: palette[index % palette.length] } })) }],
  });

  switch (kind) {
    case 'network': return data.kind?.length ? donut(data.kind, 'active hosts') : 'Network classification unavailable';
    case 'confidence': return data.level?.length ? ranked(data.level, 'host-framework detections', (index) => palette[index + 1]) : 'Detection confidence unavailable';
    case 'asns': return data.asns?.length ? ranked(data.asns, 'active hosts', palette[2]) : 'ASN ranking unavailable';
    case 'framework-share': return data.frameworkShare?.length ? ranked(data.frameworkShare, 'active hosts', palette[0]) : 'Framework ranking unavailable';
    case 'c2': {
      const c2 = data.c2;
      if (!c2?.rows.length) return 'No C2 co-hosting observed';
      const values = c2.rows.flatMap((row, y) => row.cells.flatMap((value, x) => value ? [[x, y, value]] : []));
      return {
        tooltip: { ...tooltip, trigger: 'item', formatter: ({ value }: { value: [number, number, number] }) =>
          `${c2.rows[value[1]].name} × ${c2.frameworks[value[0]].name}\n${format.format(value[2])} co-hosted hosts` },
        grid: { top: 8, left: 8, right: 16, bottom: 96, containLabel: true },
        xAxis: { ...categoryAxis, data: c2.frameworks.map(({ name }) => name), splitArea: { show: false },
          axisLabel: { color: text, fontSize: 12, interval: 0, hideOverlap: false, rotate: c2.frameworks.length > 4 ? 40 : 0 } },
        yAxis: { ...categoryAxis, inverse: true, data: c2.rows.map(({ name }) => name), axisLabel: { color: text, fontSize: 12 } },
        visualMap: { min: 1, max: Math.max(...values.map((v) => v[2])), calculable: false, show: true, orient: 'horizontal', left: 'center', bottom: 4,
          itemWidth: 10, itemHeight: 120, text: [`${format.format(Math.max(...values.map((v) => v[2])))} hosts`, '1 host'],
          textGap: 10, textStyle: { color: text, fontSize: 11 }, inRange: { color: ['#2b3a63', '#8e72ed', '#27ab9d'] } },
        series: [{ type: 'heatmap', data: values, label: { show: true, color: '#fff', fontSize: 11 },
          itemStyle: { borderColor: panel, borderWidth: 2, borderRadius: 3 } }],
      };
    }
    case 'clusters': {
      const clusters = data.clusters ?? [];
      if (!clusters.length) return 'Deployment cluster data unavailable';
      const groups = [...new Set(clusters.map(({ framework }) => framework))];
      type Node = { name: string; value?: number; firstSeen?: string; itemStyle: { color: string }; label?: { show: boolean }; children?: Node[] };
      const leaf = (name: string, hosts: number, firstSeen: string | undefined, color: string): Node =>
        ({ name, value: hosts, firstSeen, itemStyle: { color }, label: { show: hosts >= 40 } });
      const nodes: Node[] = groups.length > 1
        ? groups.map((framework, index) => ({ name: framework, itemStyle: { color: palette[index % palette.length] },
          children: clusters.filter((row) => row.framework === framework).map(({ name, hosts, firstSeen }, child) =>
            leaf(name, hosts, firstSeen, palette[(index + child) % palette.length])) }))
        : clusters.map(({ name, hosts, firstSeen }, index) => leaf(name, hosts, firstSeen, palette[index % palette.length]));
      return {
        tooltip: { ...tooltip, trigger: 'item', formatter: ({ name, value, data: node }: { name: string; value: number; data: { firstSeen?: string } }) =>
          `${name}\n${format.format(value)} hosts (all history)${node?.firstSeen ? `\nFirst seen ${node.firstSeen}` : ''}` },
        series: [{ type: 'treemap', roam: false, nodeClick: false, breadcrumb: { show: false }, top: 4, left: 4, right: 4, bottom: 4,
          label: { show: true, color: '#fff', fontSize: 12, lineHeight: 15, overflow: 'truncate', width: 92,
            formatter: ({ name, value }: { name: string; value: number }) => `${name.length > 18 ? `${name.slice(0, 17)}…` : name}\n${format.format(value)}` },
          upperLabel: { show: groups.length > 1, color: '#fff', fontSize: 12 },
          itemStyle: { borderColor: panel, borderWidth: 2, gapWidth: 2 },
          data: nodes }],
      };
    }
    case 'hosts': {
      const rows = data.hostRows ?? [];
      if (!rows.length) return 'No cached host coverage';
      return {
        tooltip: { ...tooltip, trigger: 'item', formatter: ({ data: row }: { data: { name: string; value: number; scope: string } }) =>
          `${row.name}\n${format.format(row.value)} hosts\n${row.scope}` },
        grid: { top: 6, left: 8, right: 56, bottom: 6, containLabel: true },
        xAxis: { ...valueAxis, show: false },
        yAxis: { ...categoryAxis, inverse: true, data: rows.map(({ name }) => name), axisLabel: { color: text, fontSize: 11, width: 130, overflow: 'truncate' } },
        series: [{ type: 'bar', barMaxWidth: 22, label: { show: true, position: 'right', color: heading, formatter: ({ value }: { value: number }) => format.format(value) },
          data: rows.map((row) => ({ name: row.name, value: row.count, scope: row.scope, itemStyle: { color: provider(row.id), borderRadius: [0, 4, 4, 0] } })) }],
      };
    }
    case 'frameworks': {
      const coverage = data.coverage ?? [];
      if (!coverage.length) return 'No framework is reported by more than one source';
      const providers = [...new Map(coverage.flatMap(({ rows }) => rows.map(({ id, name }) => [id, name] as const)))];
      return {
        tooltip: { ...tooltip, trigger: 'item', formatter: ({ seriesName, name, data: cell }: { seriesName: string; name: string; data: { value: number; scope: string } }) =>
          `${name} · ${seriesName}\n${format.format(cell.value)} ${cell.scope.toLowerCase()} hosts` },
        legend, grid: { top: 12, left: 8, right: 10, bottom: 40, containLabel: true },
        yAxis: valueAxis,
        xAxis: { ...categoryAxis, data: coverage.map(({ name }) => name), axisLabel: { color: text, interval: 0, fontSize: 11 } },
        series: providers.map(([id, name]) => ({
          name, type: 'bar', barMaxWidth: 23, itemStyle: { color: provider(id), borderRadius: [4, 4, 0, 0] },
          data: coverage.map(({ rows }) => {
            const row = rows.find((entry) => entry.id === id);
            return row ? { value: row.count, scope: row.scope } : null;
          }),
        })),
      };
    }
    case 'trends':
    case 'changes': {
      const series = (kind === 'trends' ? data.history : data.changes) ?? [];
      const source = String(form?.get('source') ?? '');
      const from = String(form?.get('from') ?? '');
      const through = String(form?.get('through') ?? '');
      const selected = series.filter(({ id }) => !source || id === source);
      const dates = [...new Set(selected.flatMap(({ points }) => points.map(([date]) => date)))]
        .filter((date) => (!from || date >= from) && (!through || date <= through)).sort();
      if (!dates.length) return kind === 'trends' ? 'No snapshots in the selected range' : 'No consecutive daily snapshots in the selected range';
      return {
        tooltip: { ...tooltip, trigger: 'axis' }, legend, grid: { top: 12, left: 8, right: 16, bottom: 40, containLabel: true },
        xAxis: { ...categoryAxis, boundaryGap: kind === 'changes', data: dates, axisLabel: { color: text, hideOverlap: true, formatter: (v: string) => v.slice(5) } },
        yAxis: { ...valueAxis, minInterval: 1 },
        series: selected.map(({ id, name, unit, points }) => {
          const values = new Map(points);
          const ink = provider(id);
          return kind === 'trends'
            ? { name: `${name} (${unit})`, type: 'line', connectNulls: false, showSymbol: dates.length < 3, data: dates.map((d) => values.get(d) ?? null),
              itemStyle: { color: ink }, lineStyle: { width: 2 }, areaStyle: { opacity: .12, color: ink } }
            : { name: `${name} (${unit})`, type: 'bar', barMaxWidth: 14, data: dates.map((d) => values.has(d) ? { value: values.get(d),
              itemStyle: { color: ink, opacity: values.get(d)! < 0 ? .55 : 1 } } : null) };
        }),
      };
    }
    case 'indicators': {
      const rows = data.indicators?.flatMap(({ name, types }) => types.map(({ type, count }) => ({ label: `${type} · ${name}`, count }))) ?? [];
      return rows.length ? donut(rows, 'indicators') : 'No indicator breakdown published';
    }
  }
  return 'Chart unavailable';
}

const charts = new Map<HTMLElement, EChartsType>();
export function renderIntelChart(target: HTMLElement, data: IntelPayload, form?: HTMLFormElement) {
  const draw = () => {
    const result = option(target.dataset.intelChart ?? '', data, form ? new FormData(form) : undefined);
    let chart = charts.get(target);
    if (!chart) {
      chart = init(target, undefined, { renderer: 'svg' });
      charts.set(target, chart);
      new ResizeObserver(() => chart!.resize()).observe(target);
    }
    if (typeof result === 'string') {
      chart.setOption({ graphic: { type: 'text', left: 'center', top: 'middle', style: { text: result, fill: theme().text, fontSize: 13 } } }, { notMerge: true });
    } else chart.setOption({ ...result, animation: false }, { notMerge: true });
    target.closest('.dashboard-panel, .feed-plot')?.querySelector<HTMLDetailsElement>('[data-intel-values]')?.removeAttribute('open');
  };
  form?.addEventListener('input', draw);
  form?.addEventListener('reset', () => requestAnimationFrame(draw));
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  draw();
}

/** Render each [data-intel-chart] once it is within reach of the viewport, importing the renderer on first use. */
export function lazyIntelCharts(root: ParentNode, payloadId: string) {
  const raw = document.getElementById(payloadId)?.textContent;
  if (!raw) return;
  const data = JSON.parse(raw) as IntelPayload;
  whenInView(root.querySelectorAll<HTMLElement>('[data-intel-chart]'), (target) => {
    const form = target.dataset.intelForm ? document.querySelector<HTMLFormElement>(`[data-intel-filters="${target.dataset.intelForm}"]`) ?? undefined : undefined;
    renderIntelChart(target, data, form);
  }, 320);
}
