// One URL in front of Auth and PostgREST, like Supabase's own gateway. Local tests only (qa/stack.sh).
import http from "node:http";
import { createHmac } from "node:crypto";
import { writeFileSync } from "node:fs";

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const sign = (role) => {
  const head = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ role, iss: "local", exp: 4102444800 })}`;
  return `${head}.${createHmac("sha256", process.env.JWT_SECRET).update(head).digest("base64url")}`;
};
const anon = sign("anon");
writeFileSync(
  process.argv[2],
  `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321\nNEXT_PUBLIC_SUPABASE_ANON_KEY=${anon}\nSUPABASE_SERVICE_ROLE_KEY=${sign("service_role")}\n`,
);

http
  .createServer((req, res) => {
    const cors = {
      "access-control-allow-origin": req.headers.origin ?? "*",
      "access-control-allow-headers": req.headers["access-control-request-headers"] ?? "*",
      "access-control-allow-methods": "*",
      "access-control-expose-headers": "*",
    };
    if (req.method === "OPTIONS") return res.writeHead(204, cors).end();
    const m = /^\/(auth|rest)\/v1(\/.*|\?.*|$)/.exec(req.url);
    if (!m) return res.writeHead(404, cors).end();
    const headers = { ...req.headers };
    if (!headers.authorization) headers.authorization = `Bearer ${headers.apikey ?? anon}`;
    const up = http.request(
      { host: "127.0.0.1", port: m[1] === "auth" ? 9999 : 54330, path: m[2] || "/", method: req.method, headers },
      (r) => {
        res.writeHead(r.statusCode, { ...r.headers, ...cors });
        r.pipe(res);
      },
    );
    up.on("error", () => res.writeHead(502, cors).end());
    req.pipe(up);
  })
  .listen(54321, "127.0.0.1");
