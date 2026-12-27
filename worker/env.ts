export interface Env {
  DB: D1Database;
  LOGIN_LIMIT?: RateLimit;
  /** Secret: what the owner signs in with. */
  PASSWORD: string;
}
