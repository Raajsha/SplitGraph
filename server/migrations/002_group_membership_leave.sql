
ALTER TABLE group_members
ADD COLUMN left_at TIMESTAMPTZ;

CREATE INDEX idx_group_members_active_user
ON group_members(user_id)
WHERE left_at IS NULL;
