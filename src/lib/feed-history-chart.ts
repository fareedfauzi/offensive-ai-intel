import { init, use } from 'echarts/core';
import { LineChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';

use([LineChart, GridComponent, LegendComponent, TooltipComponent, SVGRenderer]);

export function drawFeedHistory(
  { target, form, empty }: { target: HTMLElement; form: HTMLFormElement; empty: HTMLElement },
  series: { name: string; points: [string, number][] }[],
) {
  const chart = init(target, undefined, { renderer: 'svg' });
  const resize = new ResizeObserver(() => chart.resize());
  resize.observe(target);
  function draw() {
    const { source, from, through } = Object.fromEntries(new FormData(form));
    const selected = series.filter(({ name }) => !source || name === source);
    const dates = [...new Set(selected.flatMap(({ points }) => points.map(([date]) => date)))]
      .filter((date) => (!from || date >= String(from)) && (!through || date <= String(through))).sort();
    empty.hidden = dates.length > 0;
    if (!dates.length) { chart.clear(); return; }
    const css = getComputedStyle(document.documentElement);
    const textStyle = { color: css.getPropertyValue('--muted').trim() };
    chart.setOption({
      animation: false, color: ['#9375e7', '#1da79b', '#378ed4', '#da7da7'],
      tooltip: { trigger: 'axis', renderMode: 'richText', confine: true },
      legend: { type: 'scroll', top: 0, textStyle }, grid: { top: 46, left: 54, right: 20, bottom: 34 },
      xAxis: { type: 'category', data: dates, axisLabel: { ...textStyle, hideOverlap: true } },
      yAxis: { type: 'value', minInterval: 1, axisLabel: textStyle },
      series: selected.map(({ name, points }) => {
        const counts = new Map(points);
        return { name, type: 'line', data: dates.map((date) => counts.get(date) ?? null) };
      }),
    }, { notMerge: true });
  }
  form.addEventListener('submit', (event) => event.preventDefault());
  form.addEventListener('input', draw);
  draw();
}
