#!/data/user/0/ai.antigem/files/usr/bin/bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DATA_DIR="$PROJECT_DIR/data"
PID_FILE="$DATA_DIR/omnipost.pid"
LOG_FILE="$DATA_DIR/omnipost.log"

HOST="${HOST:-127.0.0.1}"
PORT="${PORT:-7979}"
URL="http://localhost:${PORT}"
IP_URL="http://127.0.0.1:${PORT}"

mkdir -p "$DATA_DIR"

is_running() {
  if [[ -f "$PID_FILE" ]]; then
    local pid
    pid="$(cat "$PID_FILE" 2>/dev/null || true)"
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
      return 0
    fi
  fi
  if curl -sf "http://127.0.0.1:${PORT}/api/health" >/dev/null 2>&1; then
    return 0
  fi
  return 1
}

start_server() {
  if is_running; then
    echo "OmniPost is already running -> $URL (or $IP_URL)"
    return 0
  fi

  if command -v termux-wake-lock >/dev/null 2>&1; then
    termux-wake-lock >/dev/null 2>&1 || true
  fi

  cd "$PROJECT_DIR"
  if command -v setsid >/dev/null 2>&1; then
    OMNIPOST_REQUEST_LOG=1 HOST="$HOST" PORT="$PORT" setsid nohup node server/index.mjs </dev/null >"$LOG_FILE" 2>&1 &
  else
    OMNIPOST_REQUEST_LOG=1 HOST="$HOST" PORT="$PORT" nohup node server/index.mjs </dev/null >"$LOG_FILE" 2>&1 &
  fi
  local pid=$!
  echo "$pid" >"$PID_FILE"

  for _ in $(seq 1 35); do
    if ! kill -0 "$pid" 2>/dev/null; then
      echo "OmniPost failed to start. Recent logs:"
      cat "$LOG_FILE" || true
      rm -f "$PID_FILE"
      exit 1
    fi
    if curl -sf "http://127.0.0.1:${PORT}/api/health" >/dev/null 2>&1; then
      echo "OmniPost started (PID $pid) -> $URL (or $IP_URL)"
      return 0
    fi
    sleep 0.2
  done

  echo "OmniPost started (PID $pid) -> $URL"
}

stop_server() {
  if [[ -f "$PID_FILE" ]]; then
    local pid
    pid="$(cat "$PID_FILE" 2>/dev/null || true)"
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || true
      rm -f "$PID_FILE"
      echo "OmniPost stopped (PID $pid)."
    else
      rm -f "$PID_FILE"
      echo "OmniPost stale PID cleaned."
    fi
  else
    echo "OmniPost was not running."
  fi

  if command -v termux-wake-unlock >/dev/null 2>&1; then
    termux-wake-unlock >/dev/null 2>&1 || true
  fi
}

open_ui() {
  local open_url="${URL}/?v=7"
  if command -v termux-open-url >/dev/null 2>&1; then
    termux-open-url "$open_url" || termux-open-url "$IP_URL/?v=7" || echo "Open in phone Chrome: $open_url"
  elif command -v am >/dev/null 2>&1; then
    am start --user 0 -a android.intent.action.VIEW -d "$open_url" >/dev/null 2>&1 || echo "Open in phone Chrome: $open_url"
  else
    echo "Open in browser: $open_url (or $IP_URL)"
  fi
}

case "${1:-start-open}" in
  start)
    start_server
    ;;
  autostart)
    start_server >/dev/null 2>&1 || true
    ;;
  open)
    open_ui
    ;;
  start-open)
    start_server
    open_ui
    ;;
  stop)
    stop_server
    ;;
  restart)
    stop_server
    start_server
    ;;
  status)
    if is_running; then
      echo "RUNNING -> $URL (or $IP_URL)"
    else
      echo "STOPPED"
    fi
    ;;
  logs)
    tail -n 60 "$LOG_FILE" 2>/dev/null || echo "No logs yet."
    ;;
  *)
    echo "Usage: $0 {start|autostart|stop|restart|status|open|start-open|logs}"
    exit 1
    ;;
esac
