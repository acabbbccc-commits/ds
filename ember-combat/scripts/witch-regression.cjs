exports.isolateWitchRegression = () => ({
  name: 'witch-regression',
  transform(source, id) {
    if (id.replaceAll('\\', '/').endsWith('/src/main.js')) {
      return source.replace(/^import\('\.\.\/patch5\.js'\).*$/m, '');
    }
  }
});
