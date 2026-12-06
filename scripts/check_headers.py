"""Check the live security headers (Block 15). Usage: python3 scripts/check_headers.py https://localhost"""
import ssl
import sys
import urllib.request

REQUIRED = {
    "strict-transport-security": "max-age=",
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "strict-origin-when-cross-origin",
    "cross-origin-opener-policy": "same-origin",
    "permissions-policy": "camera=(self)",
    "content-security-policy": "frame-ancestors 'none'",
}
CSP_MUST = ["default-src 'self'", "object-src 'none'", "base-uri 'self'", "connect-src 'self';"]
CSP_MUST_NOT = ["'unsafe-eval'", "http:", "*"]


def main(base: str) -> int:
    ctx = ssl.create_default_context()
    ctx.check_hostname, ctx.verify_mode = False, ssl.CERT_NONE  # local Caddy CA
    bad = []
    for path in ("/", "/api/v1/auth/session"):
        try:
            r = urllib.request.urlopen(urllib.request.Request(base + path, method="GET"), context=ctx)
            h = {k.lower(): v for k, v in r.headers.items()}
        except urllib.error.HTTPError as e:
            h = {k.lower(): v for k, v in e.headers.items()}
        for k, want in REQUIRED.items():
            if want not in h.get(k, ""):
                bad.append(f"{path}: {k} missing or without {want!r}")
        csp = h.get("content-security-policy", "")
        bad += [f"{path}: CSP lacks {m!r}" for m in CSP_MUST if m not in csp]
        bad += [f"{path}: CSP allows {m!r}" for m in CSP_MUST_NOT if m in csp]
        if "server" in h:
            bad.append(f"{path}: Server header present ({h['server']})")
    print("\n".join(bad) or "security headers OK")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "https://localhost"))
