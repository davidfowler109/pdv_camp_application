-- Provider reference for reconciliation, separate from checkout session credentials.
-- Existing and simulated orders have no provider transaction ID.
ALTER TABLE yappy_order ADD COLUMN IF NOT EXISTS provider_transaction_id varchar(4096)
 CHECK (provider_transaction_id IS NULL OR length(btrim(provider_transaction_id)) > 0);
CREATE INDEX IF NOT EXISTS yappy_order_provider_transaction
 ON yappy_order(environment, provider_transaction_id)
 WHERE provider_transaction_id IS NOT NULL;
