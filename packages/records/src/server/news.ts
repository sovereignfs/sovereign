/**
 * **Hearing of a change at once.** Each device keeps one connection open for all books of its person, and is told that something is new: not in which book, not by whom, and
 * not how much. It then syncs as it always does. Nothing rests on being told, so what is lost here is found when the device next looks by itself.
 *
 * It is kept in this process. An app that runs as several processes tells only the devices that are connected to the same one.
 */
export interface NewsHub {
  /** The answer to a device that wants to be told: a stream that stays open until either side ends it. */
  open(person: string, signal?: AbortSignal): Response;
  /** Something is new for these people. Also for the app, when something changed that is in no book, such as who is in one. */
  tell(people: Iterable<string>): void;
  /** Ends what is open for a person, as when they sign out everywhere. */
  close(person: string): void;
}

/** So that nothing on the way takes the connection for a dead one. */
const PING_MS = 25_000;
/** Then the device asks again, and the app looks again at who is asking: a session that ended hears nothing for longer than this. */
const LIFE_MS = 10 * 60_000;
/** Of one person. The oldest gives way. */
const MOST = 20;

export function newsHub({
  pingMs = PING_MS,
  lifeMs = LIFE_MS,
  most = MOST,
}: { pingMs?: number; lifeMs?: number; most?: number } = {}): NewsHub {
  interface Line {
    readonly say: (text: string) => void;
    readonly end: () => void;
  }
  const lines = new Map<string, Set<Line>>();
  const utf8 = new TextEncoder();
  return {
    open(person, signal) {
      let line: Line | undefined;
      const body = new ReadableStream<Uint8Array>({
        start(stream) {
          const theirs = lines.get(person) ?? new Set<Line>();
          const say = (text: string) => {
            // Somebody who reads nothing is not written to without end.
            if ((stream.desiredSize ?? 0) < -100) made.end();
            else stream.enqueue(utf8.encode(text));
          };
          const end = () => {
            if (!theirs.delete(made)) return;
            if (theirs.size === 0 && lines.get(person) === theirs) lines.delete(person);
            clearInterval(ping);
            clearTimeout(life);
            signal?.removeEventListener('abort', end);
            try {
              stream.close();
            } catch {
              // The device ended it first.
            }
          };
          const made: Line = { say, end };
          line = made;
          const ping = setInterval(() => say(':\n\n'), pingMs);
          const life = setTimeout(end, lifeMs);
          for (const old of [...theirs].slice(0, Math.max(0, theirs.size + 1 - most))) old.end();
          theirs.add(made);
          lines.set(person, theirs);
          signal?.addEventListener('abort', end);
          // At once, so that the device knows it is heard.
          say(':\n\n');
          if (signal?.aborted) end();
        },
        cancel: () => line?.end(),
      });
      return new Response(body, {
        headers: {
          'content-type': 'text/event-stream; charset=utf-8',
          // No proxy may hold it back, or wait for more to compress it.
          'cache-control': 'no-store, no-transform',
          'x-accel-buffering': 'no',
        },
      });
    },
    tell(people) {
      for (const person of new Set(people))
        for (const line of [...(lines.get(person) ?? [])]) line.say('data: new\n\n');
    },
    close(person) {
      for (const line of [...(lines.get(person) ?? [])]) line.end();
    },
  };
}
