import http from "http";

const TARGET_BASE = (process.env.TARGET_DOMAIN || "").replace(/\/$/, "");

const STRIP_HEADERS = new Set([
  "host",
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "forwarded",
  "x-forwarded-host",
  "x-forwarded-proto",
  "x-forwarded-port",
]);

http.createServer(async (req, res) => {
  if (!TARGET_BASE) {
    res.writeHead(500);
    return res.end("Misconfigured: TARGET_DOMAIN is not set");
  }

  try {
    const url = new URL(req.url, TARGET_BASE);
    const targetUrl = TARGET_BASE + url.pathname + url.search;

    const headers = {};
    for (const [k, v] of Object.entries(req.headers)) {
      if (STRIP_HEADERS.has(k.toLowerCase())) continue;
      headers[k] = v;
    }

    const response = await fetch(targetUrl, {
      method: req.method,
      headers,
      body: req.method === "GET" || req.method === "HEAD" ? undefined : req,
    });

    res.writeHead(response.status, Object.fromEntries(response.headers));
    response.body.pipe(res);

  } catch (err) {
    console.error(err);
    res.writeHead(502);
    res.end("Bad Gateway: Tunnel Failed");
  }
}).listen(process.env.PORT || 10000);
