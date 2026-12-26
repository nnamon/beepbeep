// Runs the whole-over search off the main thread, so re-reading an over never
// delays the handling of the key (see redecodeAsync). A search that fails is
// answered with its error, so only that request fails and the worker goes on.
import { Decoder, type DecoderModel } from './decoder';
import type { Kept } from './settle';

interface Request {
  id: number;
  model: DecoderModel;
  marks: { start: number; end: number }[];
  until?: number;
  keep?: Kept[];
  full?: boolean;
  prefer?: Kept[];
}

self.onmessage = (e: MessageEvent<Request>) => {
  const { id, model, marks, until, keep, full, prefer } = e.data;
  try {
    self.postMessage({ id, outputs: Decoder.redecode(model, marks, until, keep, full, prefer) });
  } catch (err) {
    self.postMessage({ id, error: err instanceof Error ? err.message : String(err) });
  }
};
