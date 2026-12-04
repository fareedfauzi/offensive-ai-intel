import { articleBreakdowns, countArticleValues } from './article-analytics';
import type { Article } from './article-filters';
import { countryName } from './countries';
import { categories, evidence } from './schemas';
import { dateLabel, options } from './utils';

export function articleFilterOptions(articles: Article[]) {
  const months = [...new Set(articles.map(({ date }) => date.slice(0, 7)))].sort().reverse();
  const years = [...new Set(months.map((month) => month.slice(0, 4)))];
  const countries = [...countArticleValues(articles, 'affected_countries').keys()]
    .map((code): [string, string] => [code, countryName(code)])
    .sort((a, b) => a[1].localeCompare(b[1]));

  return [
    { key: 'year', label: 'Year', options: years.map((year): [string, string] => [year, year]) },
    { key: 'month', label: 'Month', options: months.map((month): [string, string] => [month, dateLabel(`${month}-01`, true)]) },
    { key: 'category', label: 'Classification', options: Object.entries(categories) },
    { key: 'country', label: 'Country affected', options: countries },
    { key: 'evidence', label: 'Evidence', options: Object.entries(evidence) },
    ...articleBreakdowns.map(({ field, filter, label }) => ({
      key: filter, label, options: options(articles.flatMap((article) => article[field])),
    })),
  ];
}
