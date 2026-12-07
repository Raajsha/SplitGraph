
-- ==========================================
-- SPLITGRAPH: INITIAL DATABASE SCHEMA
-- ==========================================

-- 1. USERS
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- 2. GROUPS
CREATE TABLE groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    description TEXT,
    base_currency CHAR(3) NOT NULL DEFAULT 'INR',
    created_by UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- 3. GROUP MEMBERS
CREATE TABLE group_members (
    group_id UUID NOT NULL REFERENCES groups(id),
    user_id UUID NOT NULL REFERENCES users(id),
    role VARCHAR(20) NOT NULL DEFAULT 'member',
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    PRIMARY KEY (group_id, user_id),

    CONSTRAINT valid_member_role
    CHECK (role IN ('admin', 'member'))
);


-- 4. EXPENSES
CREATE TABLE expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES groups(id),
    paid_by UUID NOT NULL REFERENCES users(id),

    description VARCHAR(255) NOT NULL,
    amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
    currency CHAR(3) NOT NULL DEFAULT 'INR',

    expense_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (id, group_id),

    FOREIGN KEY (group_id, paid_by)
        REFERENCES group_members(group_id, user_id)
);


-- 5. EXPENSE SPLITS
CREATE TABLE expense_splits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    expense_id UUID NOT NULL,
    group_id UUID NOT NULL,
    user_id UUID NOT NULL,

    amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    FOREIGN KEY (expense_id, group_id)
        REFERENCES expenses(id, group_id),

    FOREIGN KEY (group_id, user_id)
        REFERENCES group_members(group_id, user_id),

    UNIQUE (expense_id, user_id)
);


-- 6. SETTLEMENTS
CREATE TABLE settlements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    group_id UUID NOT NULL REFERENCES groups(id),
    from_user_id UUID NOT NULL,
    to_user_id UUID NOT NULL,

    amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
    currency CHAR(3) NOT NULL DEFAULT 'INR',

    created_by UUID NOT NULL REFERENCES users(id),
    settled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    FOREIGN KEY (group_id, from_user_id)
        REFERENCES group_members(group_id, user_id),

    FOREIGN KEY (group_id, to_user_id)
        REFERENCES group_members(group_id, user_id),

    CHECK (from_user_id <> to_user_id)
);


-- ==========================================
-- INDEXES
-- ==========================================

CREATE INDEX idx_group_members_user
ON group_members(user_id);

CREATE INDEX idx_expenses_group
ON expenses(group_id);

CREATE INDEX idx_expenses_paid_by
ON expenses(paid_by);

CREATE INDEX idx_expense_splits_user
ON expense_splits(user_id);

CREATE INDEX idx_settlements_group
ON settlements(group_id);

CREATE INDEX idx_settlements_from_user
ON settlements(from_user_id);

CREATE INDEX idx_settlements_to_user
ON settlements(to_user_id);
