-- Executed once, on first start of an empty data volume.
CREATE DATABASE calepin_test OWNER calepin;
\connect calepin
CREATE EXTENSION IF NOT EXISTS pg_trgm;
\connect calepin_test
CREATE EXTENSION IF NOT EXISTS pg_trgm;
