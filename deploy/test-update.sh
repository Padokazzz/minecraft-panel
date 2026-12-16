#!/usr/bin/env bash
# Run on Linux with a fake server, download, screen and cloud.
set -euo pipefail
export HOME="$(mktemp -d)"
trap 'rm -rf -- "$HOME"' EXIT
cd "$HOME"
mkdir -p minecraft/{worlds,resource_packs,behavior_packs,development_behavior_packs,development_resource_packs,world_templates,config}
touch minecraft/{server.properties,permissions.json,allowlist.json,start.sh}
echo world > minecraft/worlds/test
echo 1.26.20.5 > minecraft/.bedrock_version
cp /bin/true minecraft/bedrock_server
sed 's|^LOCK_FILE=.*|LOCK_FILE="$HOME/lock"|' "$1" > minecraft/bedrock_manager.sh
cat > mocks <<'MOCK'
screen() { :; }
timeout() {
  [[ "$1" == -k && "$2" == 5s && "$4" == rclone ]] || exit 99
  echo "$3 $5 $6" >> "$HOME/cloud"
  echo "NOTICE: 48 MiB / 96 MiB, 50%"
  case "$MODE" in
    quota) echo RATE_LIMIT_EXCEEDED; return 1 ;;
    slow) return 124 ;;
  esac
  return 0
}
curl() {
  if [[ "$MODE" == invalid ]]; then echo invalid > "${!#}"; return; fi
  python3 - "${!#}" <<'PY'
import zipfile,sys
with zipfile.ZipFile(sys.argv[1],"w") as z:
    z.write("/bin/false","bedrock_server")
    z.writestr("permissions.json","bad")
    z.writestr("worlds/test","bad")
PY
}
stop_for_update() { echo stop >> "$HOME/events"; }
start_server() { echo start >> "$HOME/events"; }
game_running() { return 1; }
screen_running() { return 1; }
verify_game() { [[ "$MODE" != fail || "$(local_version)" == 1.26.20.5 ]]; }
MOCK
sed -i '/^require_cmd curl/i source "$HOME/mocks"' minecraft/bedrock_manager.sh
run() {
  MODE="$1" bash minecraft/bedrock_manager.sh update "${2:-}"
}
url=https://www.minecraft.net/bedrockdedicatedserver/bin-linux/bedrock-server
run auto
run same "$url-1.26.20.5.zip"
if run older "$url-1.26.9.8.zip"; then exit 1; fi
if run invalid "$url-1.26.100.1.zip"; then exit 1; fi
mv minecraft/worlds minecraft/missing
if run broken "$url-1.26.100.1.zip"; then exit 1; fi
mv minecraft/missing minecraft/worlds
test ! -e cloud
test ! -e events
if run fail "$url-1.26.100.1.zip"; then exit 1; fi
test "$(cat minecraft/.bedrock_version)" = 1.26.20.5
cmp minecraft/bedrock_server /bin/true
test "$(grep -c start events)" = 2
sleep 1
run quota "$url-1.26.100.1.zip"
grep -q "Drive: limite" bedrock_manager.log
grep -q "Drive: .*50%" bedrock_manager.log
pending=(minecraft-backups/*.pending)
test -f "${pending[0]}"
sleep 1
MODE=ok bash minecraft/bedrock_manager.sh backup
test ! -e "${pending[0]}"
grep -Fq "120s copy $HOME/${pending[0]%.pending}" cloud
sleep 1
MODE=slow bash minecraft/bedrock_manager.sh backup
grep -q "Drive pendente (código 124)" bedrock_manager.log
test "$(cat minecraft/.bedrock_version)" = 1.26.100.1
test "$(cat minecraft/worlds/test)" = world
test ! -s minecraft/permissions.json
cmp minecraft/bedrock_server /bin/false
cmp .bedrock-previous/bedrock_server /bin/true
echo PASS
