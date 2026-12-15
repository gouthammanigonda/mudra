#!/usr/bin/env bash
set -euo pipefail

if [[ "${RENEWED_LINEAGE:-}" != /etc/letsencrypt/live/mudra-goutham.duckdns.org ]]; then
  exit 0
fi
if ! systemctl is-active --quiet mudra-auth-release.service; then
  exit 0
fi

systemctl is-active --quiet mudra-preview-ingress.service
systemctl reload mudra-auth-release.service
