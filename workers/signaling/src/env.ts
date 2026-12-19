export interface Env {
  SESSIONS: DurableObjectNamespace;
  LIMITERS: DurableObjectNamespace;
  ALLOWED_ORIGIN?: string;
  SESSION_TTL_SECONDS?: string;
  TURN_KEY_ID?: string;
  TURN_API_TOKEN?: string;
  TURN_TTL_SECONDS?: string;
}
