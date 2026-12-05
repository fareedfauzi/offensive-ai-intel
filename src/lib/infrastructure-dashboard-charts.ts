import { init, use } from 'echarts/core';
import { BarChart, LineChart } from 'echarts/charts';
import { GraphicComponent, GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';
import type { z } from 'zod';
import type { timelineSchema } from './agency-analytics';

use([BarChart, LineChart, GraphicComponent, GridComponent, LegendComponent, TooltipComponent, SVGRenderer]);

const palette = ['#27ab9d', '#8e72ed', '#36a9de', '#dc77a8', '#dd9e44', '#787be8', '#8abc6d'];
const dayFormat = (value: string) => value.slice(5);
export function charts(
  trendElement: HTMLElement, changeElement: HTMLElement, timeline: z.infer<typeof timelineSchema>,
  names: Record<string, string | undefined>, priority: string[], movements: { date: string; value: number }[],
) {
  const trends = init(trendElement, undefined, { renderer: 'svg' });
  const changes = init(changeElement, undefined, { renderer: 'svg' });
  const resize = new ResizeObserver(() => { trends.resize(); changes.resize(); });
  resize.observe(trendElement);
  resize.observe(changeElement);
  const ranked = [...new Set([...priority, ...Object.keys(timeline.frameworks)])].filter((id) => id in timeline.frameworks);

  return ({ framework, from, to }: { framework: string; from: string; to: string }) => {
    const within = (date: string) => (!from || date >= from) && (!to || date <= to);
    const style = getComputedStyle(document.documentElement);
    const text = style.getPropertyValue('--muted').trim();
    const border = style.getPropertyValue('--border').trim();
    const axisLabel = { color: text, formatter: dayFormat, hideOverlap: true };
    const tooltip = { trigger: 'axis', renderMode: 'richText', confine: true, textStyle: { color: '#edf4ff' }, backgroundColor: '#17263c', borderWidth: 0 };
    const yAxis = { type: 'value', minInterval: 1, axisLabel: { color: text }, splitLine: { lineStyle: { color: border } } };
    const noData = (chart: typeof trends, message: string) => chart.setOption({
      graphic: { type: 'text', left: 'center', top: 'middle', style: { text: message, fill: text } },
    }, { notMerge: true });
    const indices = timeline.days.flatMap((day, index) => within(day) ? [index] : []);
    const selected = framework ? [framework].filter((id) => id in timeline.frameworks) : ranked.slice(0, 5);
    if (indices.length && selected.length) {
      trends.setOption({
        animation: false, tooltip, legend: { type: 'scroll', top: 0, textStyle: { color: text } },
        grid: { left: 48, right: 18, top: 45, bottom: 32 },
        xAxis: { type: 'category', boundaryGap: false, data: indices.map((i) => timeline.days[i]), axisLabel },
        yAxis,
        series: selected.map((id) => {
          const color = palette[ranked.indexOf(id) % palette.length];
          return { type: 'line', name: names[id] ?? id, data: indices.map((i) => timeline.frameworks[id][i]),
            itemStyle: { color }, showSymbol: indices.length === 1, lineStyle: { width: 2 } };
        }),
      }, { notMerge: true });
    } else noData(trends, 'No framework sightings in this range');
    const visible = movements.filter(({ date }) => within(date));
    if (visible.length) {
      changes.setOption({
        animation: false, tooltip, grid: { left: 48, right: 18, top: 12, bottom: 32 },
        xAxis: { type: 'category', data: visible.map(({ date }) => date), axisLabel: { ...axisLabel, margin: 12 } },
        yAxis,
        series: [{ type: 'bar', data: visible.map(({ value }) => ({
          value, itemStyle: { color: value >= 0 ? '#27ab9d' : '#c47a98' },
        })) }],
      }, { notMerge: true });
    } else noData(changes, 'No consecutive observations in this range');
  };
}
