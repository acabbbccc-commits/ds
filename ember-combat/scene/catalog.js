const files = import.meta.glob('./data/*.json', {
  eager: true,
  import: 'default'
});
export const cutsceneCatalog = Object.entries(files).sort(([a], [b]) => a.localeCompare(b)).map(([, scene]) => scene);
