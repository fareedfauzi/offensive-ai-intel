import { init, use, type EChartsCoreOption, type EChartsType } from 'echarts/core';
import { BarChart, LineChart, PieChart } from 'echarts/charts';
import { GraphicComponent, GridComponent, TooltipComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';
import type { Filters } from './article-filters';

use([BarChart, LineChart, PieChart, GraphicComponent, GridComponent, TooltipComponent, SVGRenderer]);

export type PlotValue = { name: string; value: number; filters?: Filters; reveal?: string; itemStyle?: { color: string } };
type PlotOptions = EChartsCoreOption;
type ChartState = { options: PlotOptions; chart?: EChartsType };

const tooltip = {
  renderMode: 'richText',
  confine: true,
  backgroundColor: '#17263c',
  borderWidth: 0,
  textStyle: { color: '#fff', fontSize: 12 },
};
function chartColors() {
  const style = getComputedStyle(document.documentElement);
  return {
    text: style.getPropertyValue('--muted').trim(),
    heading: style.getPropertyValue('--heading').trim(),
    grid: style.getPropertyValue('--chart-grid').trim(),
    surface: style.getPropertyValue('--panel').trim(),
  };
}

export function setupCharts(root: HTMLElement, navigate: (filters: Filters) => void) {
  const states = new Map<HTMLElement, ChartState>();
  const visible = new Set<HTMLElement>();
  let advanced: Promise<unknown> | undefined;
  let advancedReady = false;
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const element = entry.target as HTMLElement;
      visible.add(element);
      observer.unobserve(element);
      draw(element);
    }
  }, { rootMargin: '160px' });
  const resize = new ResizeObserver((entries) => {
    for (const { target } of entries) states.get(target as HTMLElement)?.chart?.resize();
  });
  for (const element of root.querySelectorAll<HTMLElement>('[data-chart]')) observer.observe(element);

  function draw(element: HTMLElement) {
    const state = states.get(element);
    if (!state || element.hidden || !element.clientWidth) return;
    if ((element.dataset.chart === 'tools' || element.dataset.chart === 'relationships') && !advancedReady) {
      advanced ??= import('./dashboard-advanced-charts').then(() => { advancedReady = true; });
      void advanced.then(() => draw(element));
      return;
    }
    if (!state.chart) {
      state.chart = init(element, undefined, { renderer: 'svg' });
      state.chart.on('click', (event) => {
        const data = event.data as PlotValue | undefined;
        if (data?.filters) navigate(data.filters);
        if (data?.reveal) {
          const detail = root.querySelector<HTMLDetailsElement>(data.reveal);
          if (detail) {
            detail.open = true;
            detail.querySelector('a')?.focus();
          }
        }
      });
      resize.observe(element);
    } else {
      state.chart.resize();
    }
    state.chart.setOption({
      animation: !matchMedia('(prefers-reduced-motion: reduce)').matches,
      animationDuration: 250,
      animationDurationUpdate: 150,
      textStyle: { fontFamily: 'Plus Jakarta Sans Variable, system-ui, sans-serif', fontSize: 12, color: chartColors().text },
      ...state.options,
    }, { notMerge: true });
  }

  return (id: string, options: PlotOptions | null) => {
    const element = root.querySelector<HTMLElement>(`[data-chart="${id}"]`)!;
    element.hidden = options === null;
    if (!options) return;
    const current = states.get(element);
    states.set(element, { options, chart: current?.chart });
    if (visible.has(element)) draw(element);
  };
}

export function donut(values: PlotValue[], center: string, unit: string): PlotOptions {
  const colors = chartColors();
  return {
    tooltip: { ...tooltip, trigger: 'item', formatter: `{b}\n{c} ${unit} · {d}%` },
    graphic: [
      { type: 'text', left: 'center', top: 'middle', style: { text: center, fontSize: 24, fontWeight: 700, fill: colors.heading }, silent: true },
    ],
    series: [{
      type: 'pie', radius: ['54%', '82%'], data: values, label: { show: false },
      itemStyle: { borderColor: colors.surface, borderWidth: 2 },
      emphasis: { scaleSize: 5 },
    }],
  };
}

interface Series {
  name: string;
  color: string;
  values: PlotValue[];
}

export function bars(labels: string[], series: Series[], horizontal = false, stacked = false): PlotOptions {
  const colors = chartColors();
  const valueAxis = {
    type: 'value', minInterval: 1,
    axisLabel: { color: colors.text },
    splitLine: { lineStyle: { color: colors.grid } },
  };
  const labelAxis = {
    type: 'category',
    axisTick: { show: false },
    axisLine: { lineStyle: { color: colors.grid } },
    data: labels,
    ...(horizontal ? { inverse: true } : {}),
    axisLabel: { color: colors.text, hideOverlap: true, ...(horizontal ? { width: 86, overflow: 'truncate' } : { fontSize: 10 }) },
  };
  return {
    tooltip: { ...tooltip, trigger: 'axis', axisPointer: { type: 'shadow' } },
    grid: { top: 8, left: horizontal ? 100 : 38, right: 14, bottom: horizontal ? 30 : 38 },
    xAxis: horizontal ? valueAxis : labelAxis,
    yAxis: horizontal ? labelAxis : valueAxis,
    series: series.map(({ name, color, values }) => ({
      name, type: 'bar', data: values, ...(stacked ? { stack: 'total' } : {}),
      barMaxWidth: horizontal ? 22 : 34,
      itemStyle: { color, borderRadius: stacked ? 0 : horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0] },
      emphasis: { focus: 'series' },
    })),
  };
}

export function treemap(values: PlotValue[]): PlotOptions {
  return {
    tooltip: { ...tooltip, trigger: 'item', formatter: '{b}\n{c} articles' },
    series: [{
      type: 'treemap', data: values, nodeClick: false, roam: false, breadcrumb: { show: false },
      left: 0, right: 0, top: 0, bottom: 0,
      label: { show: true, color: '#fff', fontSize: 11, lineHeight: 15, overflow: 'truncate', formatter: '{b}\n{c}' },
      itemStyle: { borderColor: chartColors().surface, gapWidth: 2 },
    }],
  };
}

export interface FlowNode extends Omit<PlotValue, 'value'> { id: string; depth: number; value: number }
export interface FlowLink { source: string; target: string; name: string; value: number; filters: Filters }

export function sankey(nodes: FlowNode[], links: FlowLink[]): PlotOptions {
  const labels = new Map(nodes.map(({ id, name }) => [id, name]));
  return {
    tooltip: {
      ...tooltip,
      trigger: 'item',
      formatter: (event: { data?: FlowLink | (FlowNode & { count?: number }) }) =>
        event.data ? `${'count' in event.data ? (labels.get(event.data.name) ?? event.data.name) : event.data.name}\n${'count' in event.data ? event.data.count : event.data.value} articles` : '',
    },
    series: [{
      type: 'sankey', orient: 'horizontal', nodeAlign: 'left', draggable: false, top: 16,
      animationDuration: 220, animationDurationUpdate: 150,
      bottom: 12, left: 12, right: '28%', nodeWidth: 13, nodeGap: 12,
      data: nodes.map((node) => ({ ...node, count: node.value, value: undefined, name: node.id })),
      links, lineStyle: { color: 'gradient', opacity: 0.32, curveness: 0.48 },
      emphasis: { focus: 'trajectory' },
      label: { color: chartColors().text, fontSize: 10, width: 112, overflow: 'truncate', formatter: (params: { name: string }) => labels.get(params.name) ?? params.name },
    }],
  };
}

export function line(labels: string[], values: number[], color: string, unit = 'actors'): PlotOptions {
  const colors = chartColors();
  return {
    tooltip: { ...tooltip, trigger: 'axis', formatter: `{b}\n{c} ${unit}` },
    grid: { top: 12, left: 34, right: 16, bottom: 28 },
    xAxis: {
      type: 'category', data: labels, boundaryGap: false,
      axisTick: { show: false }, axisLine: { lineStyle: { color: colors.grid } },
      axisLabel: { color: colors.text, hideOverlap: true },
    },
    yAxis: {
      type: 'value', minInterval: 1,
      axisLabel: { color: colors.text },
      splitLine: { lineStyle: { color: colors.grid } },
    },
    series: [{
      type: 'line', data: values, smooth: 0.2, symbol: 'circle', symbolSize: 7,
      lineStyle: { color, width: 2 },
      itemStyle: { color, borderColor: colors.surface, borderWidth: 2 },
      areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
        colorStops: [{ offset: 0, color: `${color}59` }, { offset: 1, color: `${color}00` }] } },
    }],
  };
}
