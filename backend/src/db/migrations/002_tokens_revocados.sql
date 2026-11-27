-- Lista de revocación de tokens: al cerrar sesión, el identificador (jti) del token queda inválido hasta su expiración
CREATE TABLE tokens_revocados (
  jti    UUID PRIMARY KEY,
  expira TIMESTAMPTZ NOT NULL
);
CREATE INDEX tokens_revocados_expira_idx ON tokens_revocados (expira);
