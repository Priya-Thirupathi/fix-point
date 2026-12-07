#!/bin/sh
# Runs once, when the pgdata volume is first created. Creates the database Vitest uses: the main database's
# name + "_test", owned by the same account, both from .env (POSTGRES_DB, POSTGRES_USER).
# Works whether the Postgres entrypoint runs this file (executable) or sources it (mode lost on checkout).
# The names reach SQL as psql variables (:"name" quotes an identifier), never pasted into the SQL text.
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v test_db="${POSTGRES_DB}_test" -v owner="$POSTGRES_USER" <<'SQL'
CREATE DATABASE :"test_db" OWNER :"owner";
SQL
