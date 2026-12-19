// Lazily imported chart renderers for the Infrastructure and Feed intelligence views.
// Every input comes from a JSON payload embedded at build time; nothing here performs network requests.
import { whenInView } from './visible';
import { init, use, type EChartsCoreOption, type EChartsType } from 'echarts/core';
import { BarChart, HeatmapChart, LineChart, PieChart, ScatterChart, TreemapChart } from 'echarts/charts';
import { GraphicComponent, GridComponent, LegendComponent, TooltipComponent, VisualMapComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';

use([BarChart, HeatmapChart, LineChart, PieChart, ScatterChart, TreemapChart, GraphicComponent, GridComponent, LegendComponent,
  TooltipComponent, VisualMapComponent, SVGRenderer]);

type Rank = { label: string; count: number; href?: string };
export type IntelPayload = {
  kind?: Rank[];
  level?: Rank[];
  levelHosts?: number;
  asns?: Rank[];
  c2?: { frameworks: { id: string; name: string }[]; rows: { name: string; hosts: number; cells: number[] }[] };
  clusters?: { name: string; framework: string; hosts: number; firstSeen?: string }[];
  iocFrameworks?: Rank[];
  frameworkShare?: Rank[];
  hostRows?: { id: string; name: string; count: number; scope: string }[];
  coverage?: { id: string; name: string; rows: { id: string; name: string; count: number; scope: string }[] }[];
  history?: { id: string; name: string; unit: string; points: [string, number][] }[];
  changes?: { id: string; name: string; unit: string; points: [string, number][] }[];
  indicators?: { id: string; name: string; total?: number; types: { type: string; count: number }[] }[];
  detection?: {
    languages: Rank[];
    kindByLanguage: { label: string; href?: string; values: Record<string, number> }[];
    frameworks: { label: string; total: number; href?: string; values: Record<string, number> }[];
    matrix: { rows: { id: string; label: string; href?: string }[]; cols: { id: string; label: string }[]; cells: [number, number, number][] };
    scatter: { name: string; hosts: number; detections: number; href?: string }[];
    tactics: Rank[];
    techniques: Rank[];
    telemetry: Rank[];
    sources: Rank[];
    growth: { date: string; unique: number; rules: number; hunts: number; signatures: number }[];
  };
};

const palette = ['#8e72ed', '#27ab9d', '#36a9de', '#dc77a8', '#dd9e44', '#787be8', '#8abc6d', '#c47a98', '#5fb6c9', '#b58de0'];
// Detection Intelligence uses an amber primary so defensive analytics read differently from infrastructure views.
const amber = ['#e0b055', '#c9903f', '#27ab9d', '#36a9de', '#8e72ed', '#dc77a8', '#8abc6d', '#c47a98'];
const detectionKinds: { key: string; name: string; color: string }[] = [
  { key: 'rule', name: 'Detection rules', color: amber[0] },
  { key: 'hunt', name: 'Hunting queries', color: amber[2] },
  { key: 'signature', name: 'Network and file signatures', color: amber[3] },
  { key: 'endpoint', name: 'Endpoint queries', color: amber[4] },
  { key: 'converted', name: 'Converted copies', color: amber[1] },
];
const clickable = new Set(['det-languages', 'det-frameworks', 'det-matrix', 'det-scatter']);
const format = new Intl.NumberFormat('en');

function theme() {
  const style = getComputedStyle(document.documentElement);
  const css = (key: string) => style.getPropertyValue(key).trim();
  return { css, text: css('--muted'), heading: css('--heading'), border: css('--border'), panel: css('--panel'),
    provider: (id: string) => css(`--provider-${id}`) || css('--accent') };
}

function option(kind: string, data: IntelPayload, form?: FormData, width = 0): EChartsCoreOption | string {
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
      data: rows.map(({ label, count, href }, index) => ({ name: label, value: count, href,
        itemStyle: { color: typeof color === 'string' ? color : color(index), borderRadius: [0, 4, 4, 0] } })) }],
  });
  const donut = (rows: Rank[], unit: string, labels = true) => ({
    tooltip: { ...tooltip, trigger: 'item', formatter: ({ name, value, percent }: { name: string; value: number; percent: number }) =>
      `${name}\n${format.format(value)} ${unit} (${percent}%)` },
    legend: { ...legend, bottom: 0 },
    series: [{ type: 'pie', radius: ['48%', '74%'], center: ['50%', '45%'], avoidLabelOverlap: true,
      itemStyle: { borderColor: panel, borderWidth: 2 }, label: { show: labels, color: heading, formatter: '{d}%', fontSize: 12 },
      data: rows.map(({ label, count, href }, index) => ({ name: label, value: count, href, itemStyle: { color: palette[index % palette.length] } })) }],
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
    case 'ioc-frameworks': {
      const rows = data.iocFrameworks ?? [];
      if (!rows.length) return 'No framework matches in the daily feed';
      return {
        tooltip: { ...tooltip, trigger: 'item', formatter: '{b}\n{c} IPs' },
        series: [{ type: 'treemap', roam: false, nodeClick: false, breadcrumb: { show: false }, top: 4, left: 4, right: 4, bottom: 4,
          label: { show: true, color: '#fff', fontSize: 12, lineHeight: 15, overflow: 'truncate', formatter: '{b}\n{c}' },
          itemStyle: { borderColor: panel, borderWidth: 2, gapWidth: 2 },
          data: rows.map(({ label, count }, index) => ({ name: label, value: count, itemStyle: { color: palette[index % palette.length] } })) }],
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
    case 'det-languages': {
      const rows = data.detection?.languages ?? [];
      if (!rows.length) return 'No detection language data';
      const chart = donut(rows, 'imported entries', width >= 480);
      return typeof chart === 'string' ? chart : { ...chart, legend: { ...chart.legend, type: 'scroll', pageIconSize: 9 } };
    }
    case 'det-kinds':
    case 'det-frameworks': {
      const rows = kind === 'det-kinds'
        ? (data.detection?.kindByLanguage ?? []).map(({ label, href, values }) => ({ label, href, total: Object.values(values).reduce((sum, value) => sum + value, 0), values }))
        : (data.detection?.frameworks ?? []);
      if (!rows.length) return kind === 'det-kinds' ? 'No detection language data' : 'No framework coverage data';
      const axes = rows.map(({ label }) => label);
      return {
        tooltip: { ...tooltip, trigger: 'axis', axisPointer: { type: 'shadow' } },
        legend: { ...legend, data: detectionKinds.map(({ name }) => name) },
        grid: { top: 8, left: 8, right: 40, bottom: 34, containLabel: true },
        xAxis: valueAxis,
        yAxis: { ...categoryAxis, inverse: true, data: axes, axisLabel: { color: text, fontSize: 11, width: 148, overflow: 'truncate' } },
        series: detectionKinds.map(({ key: id, name, color }) => ({
          name, type: 'bar', stack: 'detections', barMaxWidth: 22, itemStyle: { color },
          emphasis: { focus: 'series' },
          data: rows.map((row) => {
            const value = row.values[id] ?? 0;
            return value ? { value, href: row.href } : 0;
          }),
        })),
      };
    }
    case 'det-matrix': {
      const matrix = data.detection?.matrix;
      if (!matrix?.cells.length) return 'No framework and language combinations to compare';
      /* Filtering hides rows and columns; it never recalculates a value. */
      const wantedFramework = String(form?.get('framework') ?? '');
      const wantedLanguage = String(form?.get('language') ?? '');
      const rowOrder = matrix.rows.map((row, index) => ({ row, index })).filter(({ row }) => !wantedFramework || row.id === wantedFramework);
      const colOrder = matrix.cols.map((col, index) => ({ col, index })).filter(({ col }) => !wantedLanguage || col.id === wantedLanguage);
      const rowPosition = new Map(rowOrder.map(({ index }, position) => [index, position]));
      const colPosition = new Map(colOrder.map(({ index }, position) => [index, position]));
      const cells = matrix.cells.flatMap(([x, y, value]) => {
        const column = colPosition.get(x);
        const row = rowPosition.get(y);
        return column === undefined || row === undefined ? [] : [[column, row, value] as [number, number, number]];
      });
      if (!cells.length) return 'No entries for this framework and language combination';
      const rows = rowOrder.map(({ row }) => row);
      const cols = colOrder.map(({ col }) => col);
      const max = Math.max(...cells.map(([, , value]) => value));
      return {
        tooltip: { ...tooltip, trigger: 'item', formatter: ({ value }: { value: [number, number, number] }) =>
          `${rows[value[1]].label} × ${cols[value[0]].label}\n${format.format(value[2])} entries` },
        grid: { top: 8, left: 8, right: 28, bottom: 96, containLabel: true },
        xAxis: { ...categoryAxis, data: cols.map(({ label }) => label), splitArea: { show: false },
          axisLabel: { color: text, fontSize: 12, interval: 0, hideOverlap: false, rotate: cols.length > 5 ? 40 : 0 } },
        yAxis: { ...categoryAxis, inverse: true, data: rows.map(({ label }) => label),
          axisLabel: { color: text, fontSize: 12, width: 140, overflow: 'truncate' } },
        visualMap: { min: 1, max, calculable: false, show: true, orient: 'horizontal', left: 'center', bottom: 4,
          itemWidth: 10, itemHeight: 120, text: [`${format.format(max)} entries`, '1 entry'], textGap: 10,
          textStyle: { color: text, fontSize: 11 }, inRange: { color: ['#3b3324', '#a8832f', '#e0b055'] } },
        series: [{ type: 'heatmap', data: cells.map(([x, y, value]) => ({ value: [x, y, value], href: rows[y].href })),
          label: { show: true, color: '#fff', fontSize: 11 },
          itemStyle: { borderColor: panel, borderWidth: 2, borderRadius: 3 } }],
      };
    }
    case 'det-scatter': {
      const rows = data.detection?.scatter ?? [];
      if (!rows.length) return 'No framework has both upstream exposure and detection content';
      return {
        tooltip: { ...tooltip, trigger: 'item', formatter: ({ data: row }: { data: { name: string; value: [number, number] } }) =>
          `${row.name}\n${format.format(row.value[0])} active hosts upstream\n${format.format(row.value[1])} unique detections` },
        grid: { top: 16, left: 16, right: 24, bottom: 40, containLabel: true },
        xAxis: { ...valueAxis, name: 'Active hosts', nameLocation: 'middle', nameGap: 26, nameTextStyle: { color: text, fontSize: 11 },
          min: (extent: { min: number; max: number }) => extent.min - (extent.max - extent.min) * .06,
          max: (extent: { min: number; max: number }) => extent.max + (extent.max - extent.min) * .04,
          /* The padded minimum can be negative; it exists only to keep markers off the axis line. */
          axisLabel: { color: text, formatter: (value: number) => value < 0 ? '' : value >= 1000 ? `${value / 1000}k` : String(Math.round(value)) } },
        yAxis: { ...valueAxis, name: 'Unique detections', nameLocation: 'middle', nameGap: 34, nameTextStyle: { color: text, fontSize: 11 },
          min: (extent: { min: number; max: number }) => extent.min - (extent.max - extent.min) * .08 },
        series: [{
          type: 'scatter', symbolSize: (value: [number, number]) => Math.max(9, Math.min(34, Math.sqrt(value[1]) * 2)),
          label: { show: true, position: 'top', color: text, fontSize: 10, formatter: ({ data }: { data: { name: string } }) => data.name },
          labelLayout: { hideOverlap: true },
          itemStyle: { color: amber[0], opacity: .82, borderColor: panel, borderWidth: 1 },
          data: rows.map(({ name, hosts, detections, href }) => ({
            name, href, value: [hosts, detections],
            /* Only the largest points keep a permanent label; the rest reveal theirs on hover. */
            label: { show: hosts >= 400 },
          })),
        }],
      };
    }
    case 'det-tactics':
    case 'det-techniques':
    case 'det-telemetry':
    case 'det-sources': {
      const rows = kind === 'det-tactics' ? data.detection?.tactics
        : kind === 'det-techniques' ? data.detection?.techniques
          : kind === 'det-telemetry' ? data.detection?.telemetry : data.detection?.sources;
      const unit = kind === 'det-sources' ? 'imported entries' : 'unique detections';
      if (!rows?.length) return 'Nothing to chart yet';
      return ranked(rows, unit, (index) => amber[index % amber.length]);
    }
    case 'det-growth': {
      const rows = data.detection?.growth ?? [];
      if (rows.length < 2) return 'Growth chart appears once two collection days are recorded';
      const dates = rows.map(({ date }) => date);
      return {
        tooltip: { ...tooltip, trigger: 'axis' }, legend, grid: { top: 12, left: 8, right: 16, bottom: 40, containLabel: true },
        xAxis: { ...categoryAxis, boundaryGap: false, data: dates, axisLabel: { color: text, hideOverlap: true, formatter: (value: string) => value.slice(5) } },
        yAxis: valueAxis,
        series: [
          { name: 'Unique detections', type: 'line', showSymbol: rows.length < 12, data: rows.map(({ unique }) => unique),
            itemStyle: { color: amber[0] }, lineStyle: { width: 2 }, areaStyle: { opacity: .14, color: amber[0] } },
          { name: 'Detection rules', type: 'line', showSymbol: rows.length < 12, data: rows.map(({ rules }) => rules),
            itemStyle: { color: amber[2] }, lineStyle: { width: 2 } },
          { name: 'Hunting queries', type: 'line', showSymbol: rows.length < 12, data: rows.map(({ hunts }) => hunts),
            itemStyle: { color: amber[3] }, lineStyle: { width: 2 } },
        ],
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
    const kind = target.dataset.intelChart ?? '';
    const result = option(kind, data, form ? new FormData(form) : undefined, target.clientWidth);
    target.classList.toggle('det-linked', clickable.has(kind));
    let chart = charts.get(target);
    if (!chart) {
      chart = init(target, undefined, { renderer: 'svg' });
      charts.set(target, chart);
      new ResizeObserver(() => chart!.resize()).observe(target);
    }
    if (typeof result === 'string') {
      chart.setOption({ graphic: { type: 'text', left: 'center', top: 'middle', style: { text: result, fill: theme().text, fontSize: 13 } } }, { notMerge: true });
    } else chart.setOption({ ...result, animation: false }, { notMerge: true });
    chart.off('click');
    chart.on('click', (params) => {
      const item = params.data as { href?: string } | undefined;
      if (item && typeof item === 'object' && item.href) location.assign(item.href);
    });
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
