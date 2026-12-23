/** One thing wrong with a manifest, with where it is, in words an author or an operator can act on. */
export type Problem = { at: string; message: string };

/** How an app is signed in through core (`contracts/app-manifest.md` §2.1). */
export type SignIn = {
  redirect: string[];
  postLogout?: string[];
  backChannel?: string;
  accountDeleted?: string;
  /** Manifest 5 only: where core asks for a person's part of their export (core-app §4.7.2). */
  export?: string;
  /** Manifest 6 only: the app can show its own sign-in page for core's accounts, if the operator allows it (core-app §3.6.7). */
  direct?: boolean;
  /** Manifest 6 only: its page that core's emailed links lead to, for an app with its own sign-in page. */
  directReturn?: string;
  scopes: string[];
};

type Common = {
  name: string;
  description?: string;
  icon?: string;
  port: number;
  health: string;
  launch?: string;
  database?: boolean | { pooling?: 'transaction' };
  data?: string[];
};

/** Manifest 1 as the document has it (`contracts/app-manifest.md` §5.1): an upper-case prefix, a sign-in and a core range always. */
export type Manifest1 = Common & {
  manifest: 1;
  prefix: string;
  signIn: SignIn;
  generate?: string[];
  core: string;
};

/** A secret the server makes: a name, or a name with its size in bytes (§2.5). */
export type GenerateEntry = string | { name: string; bytes?: number };

/** Manifest 2 (§2): a lower-case prefix, and a sign-in and a core range only if the app signs people in through core. */
export type Manifest2 = Common & {
  manifest: 2;
  prefix: string;
  signIn?: SignIn;
  generate?: GenerateEntry[];
  core?: string;
};

/** Manifest 3 (§2): manifest 2, and `storage`, which says the app keeps people's files the suite's way (RFC 0004). */
export type Manifest3 = Omit<Manifest2, 'manifest'> & {
  manifest: 3;
  storage?: boolean;
};

/**
 * Manifest 4 (§2): manifest 3, and `encryption`, which says the app keeps what people give it encrypted so the server cannot read it,
 * and where core returns a person with the app's key (§2.8, core-app §5.6).
 */
export type Manifest4 = Omit<Manifest3, 'manifest'> & {
  manifest: 4;
  encryption?: { return: string };
};

/** Manifest 5 (§5.4): manifest 4, and `export` in `signIn`, where core asks for a person's part of their export (core-app §4.7.2). */
export type Manifest5 = Omit<Manifest4, 'manifest'> & {
  manifest: 5;
};

/** Manifest 6 (§5.5): manifest 5, and `direct` in `signIn`, which asks for the app's own sign-in page (core-app §3.6.7). */
export type Manifest6 = Omit<Manifest5, 'manifest'> & {
  manifest: 6;
};

/** A manifest, of any version this package reads. */
export type Manifest = Manifest1 | Manifest2 | Manifest3 | Manifest4 | Manifest5 | Manifest6;
