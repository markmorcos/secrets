-- Variables you replace via psql -v:
--   :db_name
--   :db_user
--   :db_pass

-- Fail fast if variables are missing
\if :{?db_name} \else
  \echo 'ERROR: db_name is not set'
  \quit 1
\endif

\if :{?db_user} \else
  \echo 'ERROR: db_user is not set'
  \quit 1
\endif

\if :{?db_pass} \else
  \echo 'ERROR: db_pass is not set'
  \quit 1
\endif

-- Create role if it does not exist
SELECT format(
  'CREATE ROLE %I LOGIN PASSWORD %L',
  :'db_user',
  :'db_pass'
)
WHERE NOT EXISTS (
  SELECT 1 FROM pg_roles WHERE rolname = :'db_user'
)
\gexec

-- Create database if it does not exist (owned by user)
SELECT format(
  'CREATE DATABASE %I OWNER %I',
  :'db_name',
  :'db_user'
)
WHERE NOT EXISTS (
  SELECT 1 FROM pg_database WHERE datname = :'db_name'
)
\gexec

-- Grant CONNECT (idempotent)
SELECT format(
  'GRANT CONNECT ON DATABASE %I TO %I',
  :'db_name',
  :'db_user'
)
\gexec
