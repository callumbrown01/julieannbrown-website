// Runs an existing Lambda-style handler ({ statusCode, headers, body }) as a
// modern Netlify Function (Request -> Response). Modern functions are given
// the Netlify Database connection automatically; Lambda-compatible
// `exports.handler` functions are not, which made every database call fail
// with MissingDatabaseConnectionError.
export function fromLambda(handler) {
  return async (req) => {
    const url = new URL(req.url);
    const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
    const event = {
      httpMethod: req.method,
      path: url.pathname,
      headers: Object.fromEntries(req.headers),
      queryStringParameters: Object.fromEntries(url.searchParams),
      body: hasBody ? await req.text() : null,
      isBase64Encoded: false
    };
    const result = (await handler(event)) || {};
    return new Response(result.body ?? '', {
      status: result.statusCode || 200,
      headers: result.headers || {}
    });
  };
}
