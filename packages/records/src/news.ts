/** As much of `EventSource` as is used here. */
export interface NewsSource {
  onopen: ((event: Event) => unknown) | null;
  onmessage: ((event: MessageEvent) => unknown) | null;
  onerror: ((event: Event) => unknown) | null;
  close(): void;
}
/** When it broke off. Spread out, so that not all devices come back at once after the server was started again. */
const FIRST_MS = 1_000;
const MOST_MS = 60_000;

/**
 * **Hears at once that something is new in one of the person's books,** over one connection (`server/news.ts`). `onNews` is for the app to sync, and is also called each time
 * the connection is there again, since what happened meanwhile was not told. An app goes on looking by itself now and then: on some networks no connection stays open.
 *
 * It rests while the page is hidden. What is given back ends it.
 */
export function listenForNews(
  onNews: () => void,
  {
    path = '/api/books/news',
    connect = (to) => new EventSource(to),
    page = document,
    random = Math.random,
  }: {
    path?: string;
    connect?: (path: string) => NewsSource;
    page?: Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>;
    random?: () => number;
  } = {},
): () => void {
  let source: NewsSource | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let failed = 0;
  const stop = () => {
    clearTimeout(timer);
    timer = undefined;
    source?.close();
    source = undefined;
  };
  const start = () => {
    stop();
    const now = connect(path);
    source = now;
    now.onopen = () => {
      failed = 0;
      onNews();
    };
    now.onmessage = () => onNews();
    // Some browsers try again by themselves and some never do, so it is always done here.
    now.onerror = () => {
      if (source !== now) return;
      stop();
      const wait = Math.min(MOST_MS, FIRST_MS * 2 ** failed);
      failed += 1;
      timer = setTimeout(start, wait * (0.5 + random() / 2));
    };
  };
  const look = () => {
    if (page.visibilityState === 'hidden') stop();
    else if (!source) start();
  };
  page.addEventListener('visibilitychange', look);
  look();
  return () => {
    page.removeEventListener('visibilitychange', look);
    stop();
  };
}
