/**
 * Dev-server proxy so the browser talks to one origin and CORS never enters
 * the picture in development (the API still runs separately on port 3000).
 *
 * The API paths (/posts, /users) double as SPA routes (/posts/:id, /users/:id),
 * so `bypass` keeps full-page browser loads (Accept: text/html) on the dev
 * server's SPA fallback while HttpClient traffic (Accept: application/json)
 * reaches the API.
 */
const API_PATHS = ['/auth', '/posts', '/users', '/register', '/profile'];

function serveSpaForBrowserNavigation(req) {
  const accept = req.headers && req.headers.accept ? req.headers.accept : '';
  return accept.includes('text/html') ? req.url : undefined;
}

module.exports = Object.fromEntries(
  API_PATHS.map((path) => [
    path,
    {
      target: 'http://localhost:3000',
      secure: false,
      changeOrigin: true,
      bypass: serveSpaForBrowserNavigation,
    },
  ]),
);
