# Security policy

Flux is a privacy tool and has **not been independently audited**. See [`docs/SECURITY.md`](docs/SECURITY.md) for the threat
model, assumptions and known limitations.

## Reporting a vulnerability

Please **do not open a public issue** for security problems. Report them privately through GitHub's
["Report a vulnerability"](../../security/advisories/new) form on this repository, or by contacting the author through
[rvrudro.me](https://www.rvrudro.me). Include steps to reproduce and the affected version or commit.

You can expect an acknowledgement, and a fix or mitigation plan for confirmed issues. Please allow time to fix before disclosing details.

## Scope

In scope: the website code, the signaling Worker, and the protocol described in `docs/CRYPTOGRAPHY.md`.
Out of scope: attacks that require a compromised user device or browser, and denial of service through raw traffic volume.
