#!/usr/bin/env bash
set -Eeuo pipefail

SERVER_DIR="$HOME/minecraft"
BACKUP_DIR="$HOME/minecraft-backups"
SCREEN_NAME="minecraft"
START_CMD="./start.sh"


KEEP_BACKUPS=14
SAVE_HOLD_WAIT=10
STOP_WAIT=30
START_WAIT=8

LOCK_FILE="/tmp/bedrock_manager.lock"
LOG_FILE="$HOME/bedrock_manager.log"

log() {
  echo "[$(date '+%F %T')] $*" | tee -a "$LOG_FILE"
}

require_cmd() {
  command -v "$1" >/dev/null 2>&1 || {
    log "ERRO: comando '$1' não encontrado."
    exit 1
  }
}

ensure_dirs() {
  mkdir -p "$BACKUP_DIR"
}

screen_targets() {
  { screen -list || [[ $? == 1 ]]; } | awk '/[0-9]+\.'"$SCREEN_NAME"'[[:space:]]/ {print $1}'
}

screen_count() {
  local count
  count="$(screen_targets | wc -l | tr -d ' ')"
  [[ -n "$count" ]] && echo "$count" || echo "0"
}

screen_single_target() {
  local count target
  count="$(screen_count)"

  if [[ "$count" -eq 0 ]]; then
    return 1
  fi

  if [[ "$count" -gt 1 ]]; then
    log "ERRO: existem múltiplas sessões '$SCREEN_NAME'. Limpe manualmente antes de continuar."
    exit 1
  fi

  target="$(screen_targets | head -n 1)"
  [[ -n "$target" ]] || return 1
  echo "$target"
}

screen_running() {
  [[ "$(screen_count)" -ge 1 ]]
}

screen_stuff() {
  local cmd="$1"

  screen -S "$SCREEN_NAME" -p 0 -X stuff "${cmd}"$'\r'
}

wait_for_shutdown() {
  local seconds="${1:-30}"
  for ((i=0; i<seconds; i++)); do
    if ! screen_running; then
      return 0
    fi
    sleep 1
  done
  return 1
}

local_version() {
  if [[ -f "$SERVER_DIR/.bedrock_version" ]]; then
    cat "$SERVER_DIR/.bedrock_version"
  else
    echo "unknown"
  fi
}

make_backup() {
  ensure_dirs

  local ts backup_file
  ts="$(date '+%F_%H-%M-%S')"
  backup_file="$BACKUP_DIR/minecraft-backup-${ts}.tar.gz"

  log "Criando backup: $backup_file"

  tar -czf "$backup_file.partial" \
    -C "$SERVER_DIR" \
    worlds \
    server.properties \
    permissions.json \
    allowlist.json \
    resource_packs \
    behavior_packs \
    development_behavior_packs \
    development_resource_packs \
    world_templates \
    config
  tar -tzf "$backup_file.partial" >/dev/null
  mv "$backup_file.partial" "$backup_file"

  log "Backup local validado: $(du -h "$backup_file" | awk '{print $1}')."
  latest_backup="$backup_file"
  touch "$backup_file.pending"
  upload_backup "$backup_file"
}

upload_backup() {
  local file="$1" line code
  log "Enviando ${file##*/} ao Google Drive (limite de 120 s)..."
  if timeout -k 5s 120s rclone copy "$file" Drive:minecraft-backups \
      --retries 1 --low-level-retries 2 --stats 5s --stats-one-line --stats-log-level NOTICE 2>&1 |
      while IFS= read -r line; do
        case "$line" in
          *rateLimitExceeded*|*RATE_LIMIT_EXCEEDED*|*"Quota exceeded"*) log "Drive: limite de requisições atingido." ;;
          *%*) log "Drive: $line" ;;
        esac
      done; then
    rm -f -- "$file.pending"
    log "Backup enviado para a nuvem."
  else
    code=$?
    log "AVISO: Drive pendente (código $code). Backup local preservado. Nova tentativa em backup agendado."
  fi
}

maintain_cloud() {
  local marker
  # Retry one earlier archive per scheduled run, never the one just created.
  for marker in "$BACKUP_DIR"/minecraft-backup-*.tar.gz.pending; do
    [[ -f "$marker" && -f "${marker%.pending}" && "${marker%.pending}" != "$latest_backup" ]] || continue
    upload_backup "${marker%.pending}"
    break
  done
  if [[ ! -e "$latest_backup.pending" ]]; then
    timeout -k 5s 60s rclone delete Drive:minecraft-backups --min-age 15d --retries 1 ||
      log "AVISO: limpeza do Drive adiada."
  fi
}

prune_backups() {
  local file count=0
  # Names sort chronologically. Keep the newest 14, including pending uploads.
  local files=("$BACKUP_DIR"/minecraft-backup-*.tar.gz)
  for file in "${files[@]}"; do
    if (( ++count <= ${#files[@]} - KEEP_BACKUPS )); then
      [[ ! -f "$file.pending" ]] || log "AVISO: retenção local expirou para ${file##*/} sem confirmação do Drive."
      rm -f -- "$file" "$file.pending"
    fi
  done
}

start_server() {
  local count
  count="$(screen_count)"

  if [[ "$count" -gt 1 ]]; then
    log "ERRO: existem múltiplas sessões '$SCREEN_NAME'. Limpe manualmente antes de iniciar."
    exit 1
  fi

  if [[ "$count" -eq 1 ]]; then
    log "Servidor já está rodando."
    return 0
  fi

  log "Iniciando servidor..."
  cd "$SERVER_DIR"
  chmod +x "$SERVER_DIR/start.sh" "$SERVER_DIR/bedrock_server" || true
  screen -dmS "$SCREEN_NAME" bash -lc "cd '$SERVER_DIR' && $START_CMD" 9>&-
  sleep "$START_WAIT"

  count="$(screen_count)"
  if [[ "$count" -eq 1 ]]; then
    log "Servidor iniciado com sucesso."
  else
    log "ERRO: falha ao iniciar servidor."
    exit 1
  fi
}

graceful_stop() {
  local count target
  count="$(screen_count)"

  if [[ "$count" -eq 0 ]]; then
    log "Servidor já está parado."
    return 0
  fi

  if [[ "$count" -gt 1 ]]; then
    log "ERRO: existem múltiplas sessões '$SCREEN_NAME'. Limpe manualmente antes de parar."
    exit 1
  fi

  log "Aplicando save hold..."
  screen_stuff "save hold"
  sleep "$SAVE_HOLD_WAIT"

  log "Aplicando save query..."
  screen_stuff "save query"
  sleep 2

  log "Parando servidor..."
  screen_stuff "stop"

  if wait_for_shutdown "$STOP_WAIT"; then
    log "Servidor parado com sucesso."
    return 0
  fi

  log "Servidor não desligou a tempo. Encerrando sessão screen."
  target="$(screen_single_target || true)"
  [[ -n "${target:-}" ]] && screen -S "$target" -X quit || true
  sleep 2
}

# start.sh loops every five seconds. Close screen during its sleep, never
# while the server is still saving a world.
game_running() {
  pgrep -u "$UID" -x bedrock_server >/dev/null
}

stop_for_update() {
  if ! screen_running; then
    if game_running; then log "ERRO: processo fora da sessão Minecraft."; return 1; fi
    return 0
  fi
  local target
  target="$(screen_single_target)" || return 1
  log "Salvando mundos e parando servidor..."
  if game_running; then screen_stuff "stop" || return 1; fi
  for ((i=0; i<STOP_WAIT*4; i++)); do
    if ! game_running; then
      screen -S "$target" -X quit || true
      if wait_for_shutdown 5 && ! game_running; then
        log "Servidor parado com sucesso."
        return 0
      fi
      break
    fi
    sleep 0.25
  done
  log "ERRO: parada não confirmada. Instalação cancelada."
  return 1
}

# Both directories live on the same filesystem. No interval without the
# manager at its normal path, even if the VPS restarts during activation.
exchange_dirs() {
  python3 - "$SERVER_DIR" "$1" <<'PY'
import ctypes, os, sys
rename = ctypes.CDLL(None, use_errno=True).renameat2
if rename(-100, os.fsencode(sys.argv[1]), -100, os.fsencode(sys.argv[2]), 2):
    raise OSError(ctypes.get_errno(), "Falha ao trocar diretórios")
PY
}

verify_game() {
  local pid
  pid="$(pgrep -u "$UID" -x bedrock_server)" || return 1
  [[ "$pid" =~ ^[0-9]+$ ]] || return 1
  for ((i=0; i<15; i++)); do
    sleep 1
    [[ "$(pgrep -u "$UID" -x bedrock_server)" == "$pid" ]] || return 1
  done
  # Confirm that the same process owns a bound UDP socket.
  python3 - "$pid" <<'PY'
import os, sys
fds = "/proc/" + sys.argv[1] + "/fd"
sockets = set()
for fd in os.listdir(fds):
    try:
        sockets.add(os.readlink(fds + "/" + fd))
    except FileNotFoundError:
        pass
for table in ("/proc/net/udp", "/proc/net/udp6"):
    if os.path.exists(table):
        for line in open(table).readlines()[1:]:
            if "socket:[" + line.split()[9] + "]" in sockets:
                sys.exit(0)
sys.exit(1)
PY
}

recover_update() {
  local previous="$HOME/.bedrock-previous"
  if [[ -f "$SERVER_DIR/.pending-update" ]]; then
    log "Recuperando versão anterior e mundos originais..."
    [[ -x "$previous/bedrock_server" ]] || return 1
    stop_for_update || return 1
    if game_running; then return 1; fi
    exchange_dirs "$previous" || return 1
    log "Versão anterior restaurada."
  fi
  if ! screen_running && ! game_running; then
    start_server
    verify_game || return 1
  fi
}

finish_update() {
  local code=$?
  trap - EXIT
  if (( code != 0 )); then
    log "ERRO: atualização interrompida (código $code)." || true
    if [[ "$needs_recovery" == yes ]]; then
      recover_update || log "ERRO: recuperação não confirmada. Verifique a VPS."
    fi
  fi
  rm -rf -- "$work"
  exit "$code"
}

prepare_zip() {
  log "Baixando atualização $remote_version..."
  curl -fLsS --proto-redir '=https' --proto '=https' --max-time 600 --connect-timeout 20 --retry 2 \
    -A "Mozilla/5.0" "$zip_url" -o "$work/update.zip"
  log "Validando integridade do ZIP e preparando arquivos..."
  python3 - "$work/update.zip" "$work/package" <<'PY'
import pathlib, stat, sys, zipfile
dest = pathlib.Path(sys.argv[2])
dest.mkdir()
protected = set("worlds server.properties permissions.json allowlist.json config development_behavior_packs development_resource_packs development_skin_packs bedrock_manager.sh start.sh .bedrock_version .pending-update".split())
with zipfile.ZipFile(sys.argv[1]) as archive:
    if sum(f.file_size for f in archive.infolist()) > 4 * 1024**3:
        sys.exit("ZIP excede o limite de 4 GiB")
    for item in archive.infolist():
        name = pathlib.PurePosixPath(item.filename)
        if name.is_absolute() or ".." in name.parts or stat.S_ISLNK(item.external_attr >> 16):
            sys.exit("Caminho inválido no ZIP")
        if name.parts and name.parts[0] not in protected:
            archive.extract(item, dest)
        elif not item.is_dir():
            with archive.open(item) as source:
                while source.read(1024*1024):
                    pass
binary = dest / "bedrock_server"
if not binary.is_file() or binary.open("rb").read(4) != b"\x7fELF":
    sys.exit("Binário Bedrock ausente ou inválido")
binary.chmod(0o755)
PY
  log "ZIP validado."
}

update_if_needed() {
  local zip_url="${1:-}" remote_version local_ver
  if [[ -z "$zip_url" ]]; then
    # The scheduled task must never reinstall a hard-coded release.
    if [[ ! -s "$HOME/.bedrock-update-url" ]]; then
      log "Sem URL automática configurada. Versão mantida."
      return 0
    fi
    zip_url="$(cat "$HOME/.bedrock-update-url")"
  fi
  if [[ ! "$zip_url" =~ ^https://(www\.)?minecraft\.net/bedrockdedicatedserver/bin-linux/bedrock-server-([0-9]+\.[0-9]+\.[0-9]+\.[0-9]+)\.zip$ ]]; then
    log "ERRO: use o link oficial do ZIP Linux do Minecraft com a versão."
    return 1
  fi
  remote_version="${BASH_REMATCH[2]}"
  local_ver="$(local_version)"
  log "Versão local: $local_ver. Versão solicitada: $remote_version."
  if [[ ! "$local_ver" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
    log "ERRO: versão local desconhecida."
    return 1
  fi
  local comparison
  comparison="$(python3 -c 'import sys; a,b=[tuple(map(int,v.split("."))) for v in sys.argv[1:]]; print((a>b)-(a<b))' "$remote_version" "$local_ver")"
  if [[ "$comparison" == 0 ]]; then log "Nenhuma atualização necessária."; return 0; fi
  if [[ "$comparison" != 1 ]]; then log "ERRO: downgrade bloqueado."; return 1; fi

  work="$(mktemp -d "$HOME/.bedrock-stage.XXXXXXXX")"
  needs_recovery=no
  trap finish_update EXIT
  prepare_zip
  make_backup
  prune_backups
  local previous="$HOME/.bedrock-previous"
  log "Preparando cópia para recuperação..."
  if [[ -L "$SERVER_DIR" || -n "$(find "$SERVER_DIR" -type l -print -quit)" ]]; then
    log "ERRO: links simbólicos na instalação. Revise antes de continuar."
    return 1
  fi
  if [[ -e "$previous" && ! -f "$previous/bedrock_manager.sh" ]]; then
    log "ERRO: diretório de recuperação não reconhecido."
    return 1
  fi
  rm -rf -- "$previous"
  needs_recovery=yes
  stop_for_update
  log "Instalando atualização em diretório separado..."
  cp -a "$SERVER_DIR" "$previous"
  cp -a "$work/package/." "$previous/"
  echo "$remote_version" > "$previous/.bedrock_version"
  touch "$previous/.pending-update"
  cd "$HOME"
  exchange_dirs "$previous"
  start_server
  log "Verificando estabilidade do processo e porta UDP..."
  verify_game
  rm "$SERVER_DIR/.pending-update"
  needs_recovery=no
  if [[ -f "$latest_backup.pending" ]]; then
    log "Update concluído com sucesso: $remote_version. Backup local validado, envio ao Drive pendente."
  else
    log "Update concluído com sucesso: $remote_version."
  fi
}

watchdog() {
  local count
  count="$(screen_count)"

  if [[ "$count" -gt 1 ]]; then
    log "ERRO: watchdog detectou múltiplas sessões '$SCREEN_NAME'. Não vou iniciar outra."
    exit 1
  fi

  if [[ "$count" -eq 0 ]]; then
    log "Watchdog detectou servidor parado. Reiniciando..."
    start_server
  else
    log "Watchdog: servidor está rodando."
  fi
}

full_cycle() {
  make_backup
  prune_backups
  update_if_needed
  watchdog
}

require_cmd curl
require_cmd grep
require_cmd sed
require_cmd tar
require_cmd python3
require_cmd pgrep
require_cmd screen
require_cmd flock
require_cmd awk
require_cmd wc
require_cmd xargs

ensure_dirs

exec 9>"$LOCK_FILE"
flock -n 9 || {
  log "Outra execução já está em andamento. Saindo."
  exit 1
}

if [[ -f "$SERVER_DIR/.pending-update" ]]; then
  log "Instalação anterior não confirmada."
  recover_update
  exit 1
fi

case "${1:-}" in
  backup)
    make_backup
    maintain_cloud
    prune_backups
    ;;
  update)
    update_if_needed "${2:-}"
    ;;
  start)
    start_server
    ;;
  stop)
    graceful_stop
    ;;
  restart)
    graceful_stop
    start_server
    ;;
  watchdog)
    watchdog
    ;;
  full_cycle)
    full_cycle
    ;;
  *)
    echo "Uso: $0 {backup|update [url_zip]|start|stop|restart|watchdog|full_cycle}"
    exit 1
    ;;
esac
