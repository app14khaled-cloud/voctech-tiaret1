#!/data/data/com.termux/files/usr/bin/bash
set -e
export NEXUS_PORT=8787
export NEXUS_TOKEN="$(python3 -c 'import secrets; print(secrets.token_urlsafe(24))')"
echo "Nexus Token: $NEXUS_TOKEN"
python3 nexus_termux_server.py
