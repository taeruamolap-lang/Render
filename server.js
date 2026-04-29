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
    const targetUrl = TARGET_BASE + req.url;

    const headers = {};

    for (const [k, v] of Object.entries(req.headers)) {
      if (STRIP_HEADERS.has(k.toLowerCase())) continue;
      headers[k] = v;
    }

    const hasBody = req.method !== "GET" && req.method !== "HEAD";

    const response = await fetch(targetUrl, {
      method: req.method,
      headers,
      body: hasBody ? req : undefined,
    });

    // جلوگیری از ERR_HTTP_HEADERS_SENT
    if (!res.headersSent) {
      res.writeHead(response.status, Object.fromEntries(response.headers));
    }

    // جلوگیری از null body crash
    if (!response.body) {
      return res.end();
    }

    const reader = response.body.getReader();

    const pump = async () => {
      try {
        const { done, value } = await reader.read();

        if (done) return res.end();

        res.write(value);
        pump();

      } catch (e) {
        if (!res.headersSent) res.writeHead(502);
        res.end("Stream error");
      }
    };

    pump();

  } catch (err) {
    console.error("relay error:", err);

    if (!res.headersSent) {
      res.writeHead(502);
    }

    res.end("Bad Gateway: Tunnel Failed");
  }
}).listen(process.env.PORT || 10000);
