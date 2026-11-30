export function patch11PreviewEntry() {
  return {
    name: 'patch11-preview-entry',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((request, _response, next) => {
        const url = new URL(request.url, 'http://localhost');
        if (url.pathname === '/index.html' && url.searchParams.get('patch11Preview') === '1') {
          request.url = `/game.html${url.search}`;
        }
        next();
      });
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html, context) {
        if (context.path !== '/game.html') return html;
        return html.replace(/<script>if\(location\.pathname\.endsWith\('\/game\.html'\).*?<\/script>/, '');
      }
    }
  };
}
