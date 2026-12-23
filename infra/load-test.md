# 100+ Participant Load Testing & Scaling Guide

## 1. Local / Staging Cluster
Start Redis, PostgreSQL, LiveKit, and Coturn TURN relay:
```bash
docker compose -f infra/docker-compose.yml up -d
```

Then point `.env.local` at your self-hosted node (no frontend code changes needed):
```env
LIVEKIT_URL=ws://localhost:7880
LIVEKIT_API_KEY=API_KEY_REPLACE_ME
LIVEKIT_API_SECRET=API_SECRET_REPLACE_ME_MIN_32_CHARACTERS_LONG
DATABASE_URL=postgresql://meetat:change_me_strong_password@localhost:5432/meetat
```

## 2. Simulate 120 Concurrent Participants
Using the official [LiveKit CLI](https://docs.livekit.io/home/cli/cli-setup/):
```bash
lk load-test \
  --url ws://localhost:7880 \
  --api-key API_KEY_REPLACE_ME \
  --api-secret API_SECRET_REPLACE_ME_MIN_32_CHARACTERS_LONG \
  --room load-test-120 \
  --video-publishers 8 \
  --audio-publishers 12 \
  --subscribers 100 \
  --duration 5m
```

## 3. Horizontal Scaling Checklist
- Run 2+ stateless LiveKit nodes connected to the same **Redis** instance.
- Place an HTTPS/WSS load balancer (Caddy, Nginx, or Cloudflare) in front of port `7880`.
- Keep **Webinar Mode** enabled for 100+ listener town halls so dynacast minimizes egress bandwidth.
- Store LiveKit Egress recordings on **Cloudflare R2** for \$0 video egress fees.
