CREATE TABLE meta_oauth_states (
    state_hash VARCHAR(43) PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    consumed_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX meta_oauth_states_expiry_idx ON meta_oauth_states(expires_at);

CREATE TABLE meta_oauth_pending (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    encrypted_user_token TEXT NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX meta_oauth_pending_expiry_idx ON meta_oauth_pending(expires_at);

CREATE TABLE meta_pages (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    external_page_id VARCHAR(128) NOT NULL UNIQUE,
    page_name VARCHAR(200) NOT NULL,
    encrypted_page_token TEXT NOT NULL,
    token_expires_at TIMESTAMP WITH TIME ZONE,
    connected_by UUID NOT NULL REFERENCES users(id),
    connected_at TIMESTAMP WITH TIME ZONE NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX meta_pages_tenant_idx ON meta_pages(tenant_id, enabled);

CREATE TABLE meta_webhook_deliveries (
    id UUID PRIMARY KEY,
    encrypted_payload TEXT,
    status VARCHAR(16) NOT NULL CHECK (status IN ('PENDING', 'PROCESSING', 'PROCESSED', 'FAILED')),
    attempts INTEGER NOT NULL DEFAULT 0,
    received_at TIMESTAMP WITH TIME ZONE NOT NULL,
    claimed_at TIMESTAMP WITH TIME ZONE,
    processed_at TIMESTAMP WITH TIME ZONE,
    last_error VARCHAR(300)
);

CREATE INDEX meta_webhook_deliveries_queue_idx ON meta_webhook_deliveries(status, received_at);

CREATE TABLE meta_webhook_events (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    external_page_id VARCHAR(128) NOT NULL,
    external_event_key VARCHAR(300) NOT NULL UNIQUE,
    external_item_id VARCHAR(200) NOT NULL,
    sender_id VARCHAR(128) NOT NULL,
    event_type VARCHAR(16) NOT NULL CHECK (event_type IN ('messenger', 'comment')),
    body_text VARCHAR(8000) NOT NULL,
    canonical_xml TEXT NOT NULL,
    occurred_at TIMESTAMP WITH TIME ZONE NOT NULL,
    reply_window_expires_at TIMESTAMP WITH TIME ZONE,
    received_at TIMESTAMP WITH TIME ZONE NOT NULL,
    reply_claimed_at TIMESTAMP WITH TIME ZONE,
    reply_sent_at TIMESTAMP WITH TIME ZONE,
    reply_external_id VARCHAR(200)
);

CREATE INDEX meta_webhook_events_tenant_idx ON meta_webhook_events(tenant_id, occurred_at DESC);
