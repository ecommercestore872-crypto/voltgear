import http from "node:http";
http.createServer((req, res) => {
  const path = req.url.replace(/^\/rest\/v1/, "") || "/";
  const p = http.request({ host: "127.0.0.1", port: 3101, path, method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
  p.on("error", () => { res.statusCode = 502; res.end("proxy error"); });
  req.pipe(p);
}).listen(3100, "127.0.0.1");
