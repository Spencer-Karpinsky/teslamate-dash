-- Run once against TeslaMate's database as its admin user.
-- Creates a login that can only read the tables teslamate-dash needs.
-- Tesla tokens live in the "private" schema, which this role cannot reach.
CREATE ROLE teslamate_dash LOGIN PASSWORD 'change-me';
ALTER ROLE teslamate_dash SET default_transaction_read_only = on;
ALTER ROLE teslamate_dash SET statement_timeout = '10s';
GRANT CONNECT ON DATABASE teslamate TO teslamate_dash;
GRANT USAGE ON SCHEMA public TO teslamate_dash;
GRANT SELECT ON cars, settings, car_settings, positions, states, drives,
  charging_processes, charges, addresses, geofences, updates TO teslamate_dash;
