// Executed by the SSH user. Only the manager command runs under sudo.
const worker = String.raw`
import datetime, fcntl, json, os, pathlib, re, subprocess, sys, tempfile

os.umask(0o077)
root = pathlib.Path.home() / ".bedrock-panel"
root.mkdir(exist_ok=True)
current = root / "current"

def save(path, data):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data))
    tmp.replace(path)

def read(path):
    return json.loads(path.read_text())

def run(job, lock, command):
    # Keep the lock until the manager exits, even if SSH disconnects.
    try:
        print("Iniciando atualização", flush=True)
        code = subprocess.call(command)
        print("Código de saída:", code, flush=True)
        save(job / "result", code)
    except Exception as error:
        print(error, flush=True)
        save(job / "result", 1)

def main():
    action = sys.argv[1]
    if action == "worker":
        run(pathlib.Path(sys.argv[2]), int(sys.argv[3]), sys.argv[4:])
        return
    lock = (root / "lock").open("a")
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        busy = False
    except BlockingIOError:
        busy = True
    if action == "start":
        if busy:
            return {"status": "busy"}
        job = pathlib.Path(tempfile.mkdtemp(prefix="update-", dir=root))
        meta = {"id": job.name, "startedAt": datetime.datetime.now(datetime.timezone.utc).isoformat()}
        save(current, meta)
        with (job / "log").open("wb") as log:
            fd = lock.fileno()
            subprocess.Popen([sys.executable, "-c", sys.argv[2], "worker", str(job), str(fd)] + sys.argv[3:],
                stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT,
                start_new_session=True, pass_fds=(fd,))
        return dict(meta, status="running")
    if not current.exists():
        return {"status": "idle"}
    meta = read(current)
    job = root / meta["id"]
    result = job / "result"
    code = read(result) if result.exists() else None
    status = ("success" if code == 0 else "error") if code is not None else ("running" if busy else "interrupted")
    output = ""
    if (job / "log").exists():
        with (job / "log").open("rb") as log:
            log.seek(max(0, os.fstat(log.fileno()).st_size - 65536))
            output = log.read(65536).decode(errors="replace")
    return dict(meta, status=status, exitCode=code, output=re.sub(r"https?://\S+", "[URL]", output, flags=re.I))

response = main()
if response is not None:
    print(json.dumps(response))
`;

function quote(value: string) {
    return "'" + value.replace(/'/g, "'\\''") + "'";
}

export function updateCommand(manager?: string[]) {
    const args = manager ? ['start', worker, ...manager] : ['status'];
    return ['python3', '-c', worker, ...args].map(quote).join(' ');
}
