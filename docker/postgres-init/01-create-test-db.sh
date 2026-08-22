#!/bin/bash
# Runs on first boot of the postgres container (docker-entrypoint-initdb.d).
# Creates the database used by the e2e suite alongside the dev one.
set -euo pipefail

psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" <<-EOSQL
  SELECT 'CREATE DATABASE transport_test'
  WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'transport_test')\gexec
EOSQL
