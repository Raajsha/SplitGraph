ALTER TABLE expenses
ADD COLUMN category VARCHAR(30) NOT NULL DEFAULT 'Other';

ALTER TABLE expenses
ADD CONSTRAINT valid_expense_category
CHECK (
    category IN (
        'Food',
        'Groceries',
        'Transport',
        'Accommodation',
        'Shopping',
        'Entertainment',
        'Utilities',
        'Health',
        'Other'
    )
);