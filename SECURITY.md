# Security Policy

## Supported Versions

MeetAt is under active development. Security fixes are applied to the latest
version on the default branch.

## Reporting a Vulnerability

Please do **not** report security vulnerabilities through public GitHub issues,
discussions, or pull requests.

Report them privately using one of these channels:

- Open a private [GitHub Security Advisory](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability)
  for this repository (Security → Report a vulnerability), or
- Email the maintainer at **nareshv617@gmail.com** with the subject
  `MeetAt security report`.

Please include:

- A description of the vulnerability and its potential impact
- Steps to reproduce or a proof of concept
- Affected endpoints, files, or versions
- Any suggested remediation

You should receive an acknowledgement within a reasonable timeframe. We will
investigate, keep you informed of progress, and credit you when a fix is
released if you wish.

## Deployment Hardening Checklist

- Set a strong, random `AUTH_SECRET` (e.g. `openssl rand -hex 32`).
- Use a dedicated MongoDB user with least-privilege access and authentication
  enabled; do not expose MongoDB publicly.
- Set `ADMIN_EMAIL` to restrict admin access.
- Configure HTTPS and keep `NEXT_PUBLIC_SITE_URL` set to your canonical HTTPS
  origin.
- Restrict OAuth callback URLs to your production domain.
- Keep dependencies updated and never commit `.env.local` or credentials.
- Configure LiveKit API keys and recording storage credentials with minimal
  permissions.
