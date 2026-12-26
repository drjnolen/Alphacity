# Intel portfolio analysis

Deploy the Worker using the existing `Deploy OpenAI proxy` workflow or Wrangler 4
with `api/openai-proxy/wrangler.toml`. The Worker requires the encrypted
`OPENAI_API_KEY` secret and the `ANALYSIS_LIMITER` binding declared in that file.
The checked-in configuration sets six analyses per minute per connecting IP.
Requests fail closed with 503 if either binding is missing. Keep the deployed
origin in the Pages `OPENAI_PROXY_URL` variable. The Worker accepts requests at
the origin root. Set `ALLOWED_ORIGINS` to a comma-separated list of exact site
origins if additional deployments need access.

The Worker reads up to 32 KiB of JSON, extracts portfolio holdings, removes the
address header sent by older clients, and builds its own model request. It
limits output to 1,400 tokens. The existing page request format allows either
service to deploy first. The latest page omits the wallet address from the
portfolio summary. The provider still receives the holdings and position data.

The IP limit and CORS policy reduce unnecessary requests. The 1M CITY check
is client-side. The Worker does not authenticate wallet ownership or enforce
a global spending limit. Configure provider usage alerts and review usage
before increasing the rate limit.

Run `node --test tests/intel-data-worker.test.cjs` for local proxy and feed
checks. They use mock providers and require no API key.
