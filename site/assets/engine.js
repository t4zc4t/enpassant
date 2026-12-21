// Stockfish running in the visitor's own browser, one position at a time
const PATH = '/assets/engine/stockfish-19-lite-single.js';

// the page's security policy lets this one script start a worker and nothing else
const script = window.trustedTypes
  ? window.trustedTypes.createPolicy('engine', { createScriptURL: () => PATH }).createScriptURL('')
  : PATH;

export class Engine {
  constructor({ depth = 16 } = {}) {
    this.depth = depth;
    this.cache = new Map();   // fen -> finished result
    this.busy = null;         // the job being searched
    this.next = null;         // the job waiting its turn
    this.ready = false;
    this.worker = new Worker(script);
    this.worker.onmessage = e => this.line(String(e.data));
    this.worker.onerror = () => { this.failed = true; };
    this.send('uci');
    this.send('setoption name Hash value 32');
    this.send('isready');
  }

  send(cmd) { this.worker.postMessage(cmd); }

  // asks for a position; onInfo gets the deepening search as it goes, the promise the final answer
  analyse(fen, onInfo) {
    const done = this.cache.get(fen);
    if (done) { onInfo && onInfo(done); return Promise.resolve(done); }
    return new Promise(resolve => {
      const job = { fen, onInfo, resolve, result: null };
      if (this.busy) {
        if (this.next) this.next.resolve(null);
        this.next = job;
        if (!this.busy.stopping) { this.busy.stopping = true; this.send('stop'); }
      } else {
        this.start(job);
      }
    });
  }

  start(job) {
    this.busy = job;
    if (!this.ready) return;    // "readyok" starts it
    this.send('position fen ' + job.fen);
    this.send('go depth ' + this.depth);
  }

  line(text) {
    if (text === 'readyok') {
      this.ready = true;
      if (this.busy) this.start(this.busy);
      return;
    }
    const job = this.busy;
    if (!job) return;
    if (text.startsWith('info') && text.includes(' pv ') && !text.includes('multipv 2')) {
      const depth = +(/ depth (\d+)/.exec(text) || [])[1];
      const cp = / score cp (-?\d+)/.exec(text);
      const mate = / score mate (-?\d+)/.exec(text);
      const pv = text.split(' pv ')[1].split(' ');
      // scores come from the side to move, turn them round to White's view
      const flip = job.fen.split(' ')[1] === 'b' ? -1 : 1;
      job.result = {
        fen: job.fen,
        depth,
        cp: cp ? flip * +cp[1] : null,
        mate: mate ? flip * +mate[1] : null,
        best: pv[0],
        pv,
      };
      if (!job.stopping && job.onInfo) job.onInfo(job.result);
    } else if (text.startsWith('bestmove')) {
      if (!job.stopping && job.result) {
        job.result.final = true;
        this.cache.set(job.fen, job.result);
      }
      job.resolve(job.stopping ? null : job.result);
      this.busy = null;
      const next = this.next;
      this.next = null;
      if (next) this.start(next);
    }
  }
}

// a score as a single number from White's view, mates pushed far out
export function points(r) {
  if (!r) return null;
  if (r.mate != null) return r.mate > 0 ? 10000 - r.mate : -10000 - r.mate;
  return r.cp;
}

// White's winning chances, 0 to 1, the same curve Lichess uses for its eval bar
export function chances(r) {
  const p = points(r);
  if (p == null) return 0.5;
  return 1 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, p))));
}

export function evalText(r) {
  if (!r) return '…';
  if (r.mate != null) return (r.mate > 0 ? '' : '−') + 'M' + Math.abs(r.mate);
  const v = r.cp / 100;
  return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1);
}
