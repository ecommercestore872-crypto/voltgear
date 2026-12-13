// LOCAL ONLY. Run against the throwaway stack: k6 run qa/load.k6.js
// Never point BASE at the live site.
import http from "k6/http";
import { check, sleep } from "k6";

const BASE = __ENV.QA_BASE_URL || "http://127.0.0.1:3000";
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(BASE)) throw new Error("Refusing to load test a non-local URL: " + BASE);

export const options = {
  stages: [
    { duration: "30s", target: 20 },
    { duration: "60s", target: 40 },
    { duration: "20s", target: 0 },
  ],
  thresholds: {
    "http_req_failed{kind:page}": ["rate<0.01"],
    "http_req_duration{kind:page}": ["p(95)<2000"],
    "http_req_failed{kind:order}": ["rate<0.02"],
  },
};

const pages = ["/", "/products/earbuds", "/product/qa-earbuds", "/product/qa-power-bank", "/search?q=earbuds", "/cart", "/contact"];

export default function () {
  const p = pages[Math.floor(Math.random() * pages.length)];
  const r = http.get(BASE + p, { tags: { kind: "page" } });
  check(r, { "page 200": (x) => x.status === 200 });
  sleep(1 + Math.random() * 2);

  // about 1 visitor in 10 places an order (unique key, phone and IP so rate limits do not hide real problems)
  if (Math.random() < 0.1) {
    const n = `${__VU}${__ITER}${Date.now()}`;
    const body = JSON.stringify({
      idempotencyKey: `k6-${n}`,
      payment: { method: "cod" },
      customer: { name: "K6 Load", phone: `0300${String(Math.floor(1000000 + Math.random() * 8999999))}`, address: "House 1 Street 2 Gulberg", province: "PB", city: "Lahore" },
      items: [{ slug: "qa-earbuds", quantity: 1 }],
    });
    const o = http.post(BASE + "/api/checkout", body, {
      headers: { "content-type": "application/json", "x-forwarded-for": `10.${__VU % 250}.${__ITER % 250}.${Math.floor(Math.random() * 250)}` },
      tags: { kind: "order" },
    });
    check(o, { "order 2xx or clean refusal": (x) => x.status < 500 });
  }
}
