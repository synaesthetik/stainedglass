import json, os, pty, re, select, sys, time
import pyte

COLS, ROWS = 150, 320
CWD = sys.argv[1]
OUT = sys.argv[2]
STEPS = json.load(open(sys.argv[3]))

screen = pyte.Screen(COLS, ROWS)
stream = pyte.ByteStream(screen)
env = dict(os.environ, COLUMNS=str(COLS), LINES=str(ROWS), TERM='xterm-256color', COLORTERM='truecolor')
pid, fd = pty.fork()
if pid == 0:
    os.chdir(CWD)
    os.execvpe('claude', ['claude', '--allowedTools', 'Bash(python3 *)', 'Bash(claude plugin test *)', 'Read', 'Grep', 'Glob', 'Agent'], env)
import fcntl, termios, struct
fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack('HHHH', ROWS, COLS, 0, 0))

def pump(secs):
    end = time.time() + secs
    while time.time() < end:
        r, _, _ = select.select([fd], [], [], 0.1)
        if r:
            try:
                data = os.read(fd, 65536)
            except OSError:
                return
            stream.feed(data)

def text():
    return '\n'.join(screen.display)

def wait_for(pattern, timeout):
    end = time.time() + timeout
    while time.time() < end:
        pump(0.5)
        if re.search(pattern, text()):
            return True
    print('TIMEOUT waiting for', pattern, file=sys.stderr)
    return False

def snapshot(name):
    rows = []
    for y in range(ROWS):
        line = screen.buffer[y]
        rows.append([[line[x].data, line[x].fg, line[x].bg, line[x].bold, line[x].reverse] for x in range(COLS)])
    json.dump(rows, open(os.path.join(OUT, name + '.json'), 'w'))
    open(os.path.join(OUT, name + '.txt'), 'w').write(text())

pump(4)
if re.search(r'trust', text(), re.I):
    os.write(fd, b'\x1b[B'); pump(0.5); os.write(fd, b'\r'); pump(4)
wait_for(r'[>❯]', 30)
pump(2)
for step in STEPS:
    if 'send' in step:
        for chunk in [step['send'][i:i + 200] for i in range(0, len(step['send']), 200)]:
            os.write(fd, chunk.encode()); pump(0.2)
        pump(0.8)
        os.write(fd, b'\r')
    if 'wait' in step:
        wait_for(step['wait'], step.get('timeout', 240))
    pump(step.get('settle', 4))
    if 'snap' in step:
        snapshot(step['snap'])
        print('snap', step['snap'], file=sys.stderr)
os.write(fd, b'\x03'); pump(0.5); os.write(fd, b'\x03'); pump(1)
