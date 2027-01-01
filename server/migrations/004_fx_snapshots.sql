
-- ==========================================
-- SPLITGRAPH: FX SNAPSHOTS
-- ==========================================

-- Stores the latest successful rate for each currency pair.
CREATE TABLE fx_rate_cache (
    source_currency CHAR(3) NOT NULL,
    target_currency CHAR(3) NOT NULL,
    rate NUMERIC(24, 12) NOT NULL CHECK (rate > 0),
    rate_date DATE NOT NULL,
    fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    provider VARCHAR(50) NOT NULL DEFAULT 'Frankfurter',

    PRIMARY KEY (source_currency, target_currency)
);


-- Ensure existing records really use their group's base currency.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM expenses e
        INNER JOIN groups g ON g.id = e.group_id
        WHERE UPPER(TRIM(e.currency)) <> UPPER(TRIM(g.base_currency))
    ) THEN
        RAISE EXCEPTION
            'Existing expenses contain currencies different from their group base currency.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM settlements s
        INNER JOIN groups g ON g.id = s.group_id
        WHERE UPPER(TRIM(s.currency)) <> UPPER(TRIM(g.base_currency))
    ) THEN
        RAISE EXCEPTION
            'Existing settlements contain currencies different from their group base currency.';
    END IF;
END $$;


-- Expense FX snapshots.
ALTER TABLE expenses
ADD COLUMN fx_base_currency CHAR(3),
ADD COLUMN fx_rate NUMERIC(24, 12),
ADD COLUMN fx_rate_source VARCHAR(30),
ADD COLUMN fx_provider VARCHAR(50),
ADD COLUMN fx_rate_date DATE,
ADD COLUMN fx_snapshot_at TIMESTAMPTZ,
ADD COLUMN fx_status VARCHAR(20) NOT NULL DEFAULT 'pending',
ADD COLUMN base_amount_minor BIGINT;


-- Existing expenses are already in their group's base currency.
UPDATE expenses e
SET
    fx_base_currency = g.base_currency,
    fx_rate = 1,
    fx_rate_source = 'same_currency',
    fx_provider = 'identity',
    fx_rate_date = CURRENT_DATE,
    fx_snapshot_at = NOW(),
    fx_status = 'same_currency',
    base_amount_minor = e.amount_minor
FROM groups g
WHERE g.id = e.group_id;


ALTER TABLE expenses
ADD CONSTRAINT valid_expense_fx_status
CHECK (
    fx_status IN (
        'provider',
        'cached',
        'manual',
        'same_currency',
        'pending'
    )
);


ALTER TABLE expenses
ADD CONSTRAINT valid_expense_fx_snapshot
CHECK (
    (
        fx_status = 'pending'
        AND base_amount_minor IS NULL
    )
    OR
    (
        fx_status <> 'pending'
        AND base_amount_minor IS NOT NULL
        AND base_amount_minor >= 0
        AND fx_rate IS NOT NULL
        AND fx_rate > 0
        AND fx_base_currency IS NOT NULL
    )
);


-- Converted participant shares.
ALTER TABLE expense_splits
ADD COLUMN base_amount_minor BIGINT;

UPDATE expense_splits es
SET base_amount_minor = es.amount_minor;


-- Settlement FX snapshots.
ALTER TABLE settlements
ADD COLUMN fx_base_currency CHAR(3),
ADD COLUMN fx_rate NUMERIC(24, 12),
ADD COLUMN fx_rate_source VARCHAR(30),
ADD COLUMN fx_provider VARCHAR(50),
ADD COLUMN fx_rate_date DATE,
ADD COLUMN fx_snapshot_at TIMESTAMPTZ,
ADD COLUMN fx_status VARCHAR(20) NOT NULL DEFAULT 'pending',
ADD COLUMN base_amount_minor BIGINT;


-- Existing settlements are already in their group's base currency.
UPDATE settlements s
SET
    fx_base_currency = g.base_currency,
    fx_rate = 1,
    fx_rate_source = 'same_currency',
    fx_provider = 'identity',
    fx_rate_date = CURRENT_DATE,
    fx_snapshot_at = NOW(),
    fx_status = 'same_currency',
    base_amount_minor = s.amount_minor
FROM groups g
WHERE g.id = s.group_id;


ALTER TABLE settlements
ADD CONSTRAINT valid_settlement_fx_status
CHECK (
    fx_status IN (
        'provider',
        'cached',
        'manual',
        'same_currency',
        'pending'
    )
);


ALTER TABLE settlements
ADD CONSTRAINT valid_settlement_fx_snapshot
CHECK (
    (
        fx_status = 'pending'
        AND base_amount_minor IS NULL
    )
    OR
    (
        fx_status <> 'pending'
        AND base_amount_minor IS NOT NULL
        AND base_amount_minor >= 0
        AND fx_rate IS NOT NULL
        AND fx_rate > 0
        AND fx_base_currency IS NOT NULL
    )
);


CREATE INDEX idx_expenses_fx_status
ON expenses(group_id, fx_status);

CREATE INDEX idx_settlements_fx_status
ON settlements(group_id, fx_status);
