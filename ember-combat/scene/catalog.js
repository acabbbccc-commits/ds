const files = import.meta.glob('./data/*.json', {
  eager: true,
  import: 'default'
});
export const cutsceneCatalog = Object.entries(files).sort(([a, first], [b, second]) => (first.order ?? 0) - (second.order ?? 0) || a.localeCompare(b)).map(([, scene]) => scene);
