/**
 * Where an app's page keeps its app key and the signing keys it remembers (sdk §9.2, §9.4): named once, because `appKeys` reads what
 * `directVault` puts there, from an entry of its own.
 */
export const APP_KEYS_DATABASE = 'sovereign-app-keys';
export const SIGNER = (sub: string) => `signer:${sub}`;
