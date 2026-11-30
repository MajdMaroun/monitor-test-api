# monitor-test-api

A tiny service used by the PulseOps end-to-end acceptance test (PRD §6). It has no database and no login.

| Endpoint | Method | Behaviour |
|---|---|---|
| `/healthy` | GET, HEAD | Always `200` `{"status":"ok"}` |
| `/slow` | GET, HEAD | `200` after 3 s. Change with `?delay=<ms>` (max 30000) |
| `/flaky` | GET, HEAD | `200` when working, `503` when failing |
| `/flaky/state` | GET | Shows `working` or `failing` |
| `/flaky/fail` | POST | Switch `/flaky` to failing (needs token) |
| `/flaky/recover` | POST | Switch `/flaky` back to working (needs token) |

## Switching the failing endpoint

The switch is held in memory, so it takes effect immediately and needs no redeploy. It resets to **working** if the service restarts or is redeployed.

Replace `<URL>` with the public URL and `<TOKEN>` with the `ADMIN_TOKEN` value.

**Make it fail** (PRD step 4):

```
curl -X POST -H "Authorization: Bearer <TOKEN>" <URL>/flaky/fail
```

**Make it work again** (PRD step 5):

```
curl -X POST -H "Authorization: Bearer <TOKEN>" <URL>/flaky/recover
```

**Check the current state:**

```
curl <URL>/flaky/state
```

PowerShell (Windows):

```
Invoke-RestMethod -Method Post -Headers @{Authorization="Bearer <TOKEN>"} -Uri <URL>/flaky/fail
```

## Run locally

```
npm ci
ADMIN_TOKEN=secret npm start        # PowerShell: $env:ADMIN_TOKEN="secret"; npm start
```

Runs on port 3000 (or `PORT`). PulseOps will not accept `localhost` URLs, so local use is only for testing the service itself.

## Environment variables

| Name | Required | Default | Purpose |
|---|---|---|---|
| `ADMIN_TOKEN` | yes | none | Secret for `/flaky/fail` and `/flaky/recover` |
| `PORT` | no | 3000 | Set automatically by most hosts |
| `DEFAULT_SLOW_DELAY_MS` | no | 3000 | Delay for `/slow` when `?delay` is not given |
| `MAX_SLOW_DELAY_MS` | no | 30000 | Upper limit for `?delay` |

## Deploy on Render

1. Push this folder to its own GitHub repo.
2. In Render: **New > Blueprint**, pick the repo. `render.yaml` creates the service and generates `ADMIN_TOKEN`.
3. After the deploy, open the service's **Environment** tab and copy `ADMIN_TOKEN`. Share it privately, never in the repo or a ticket.
4. Check `https://<your-service>.onrender.com/healthy` returns `{"status":"ok"}`.

(No Blueprint? Create a Web Service manually: build command `npm ci`, start command `npm start`, and add `ADMIN_TOKEN` yourself.)

## Using it in PulseOps

Add these three URLs as monitors, using **https**:

- `https://<host>/healthy`
- `https://<host>/slow`
- `https://<host>/flaky`

Notes:

- The PulseOps URL policy accepts public http/https hosts. It rejects `localhost`, private and internal addresses.
- **Slow vs timeout:** the default monitor timeout is 10 s and the default slow delay is 3 s, so `/slow` is recorded as up with a visibly higher response time. If `?delay` is set above the monitor's `timeout_ms`, `/slow` is recorded as a `timeout` instead.
- **Restarts reset the switch:** a restart or redeploy sets `/flaky` back to working. Check `/flaky/state` right before PRD step 4, so a silent reset doesn't confuse the "exactly one incident" result.
- **Sleeping:** the Render free plan sleeps after about 15 minutes idle, and the first request after that can take around a minute. Open `/healthy` in a browser a minute before the test. Regular PulseOps checks keep it awake during the test itself.