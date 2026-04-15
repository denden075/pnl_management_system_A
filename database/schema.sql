PRAGMA foreign_keys = ON;

BEGIN TRANSACTION;

CREATE TABLE roles (
    role_id INTEGER PRIMARY KEY,
    role_code TEXT NOT NULL UNIQUE,
    role_name TEXT NOT NULL,
    sort_order INTEGER NOT NULL
);

CREATE TABLE departments (
    department_id INTEGER PRIMARY KEY,
    department_code TEXT NOT NULL UNIQUE,
    department_name TEXT NOT NULL,
    sort_order INTEGER NOT NULL,
    is_active INTEGER NOT NULL CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE users (
    user_id INTEGER PRIMARY KEY,
    login_id TEXT NOT NULL UNIQUE,
    user_name TEXT NOT NULL,
    email TEXT,
    role_id INTEGER NOT NULL,
    department_id INTEGER,
    is_active INTEGER NOT NULL CHECK (is_active IN (0, 1)),
    last_login_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (role_id) REFERENCES roles(role_id),
    FOREIGN KEY (department_id) REFERENCES departments(department_id)
);

CREATE TABLE organizations (
    organization_id INTEGER PRIMARY KEY,
    organization_name TEXT NOT NULL,
    organization_kana TEXT,
    organization_type TEXT NOT NULL,
    postal_code TEXT,
    address TEXT,
    phone TEXT,
    email TEXT,
    remarks TEXT,
    is_active INTEGER NOT NULL CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE project_statuses (
    project_status_id INTEGER PRIMARY KEY,
    status_code TEXT NOT NULL UNIQUE,
    status_name TEXT NOT NULL,
    sort_order INTEGER NOT NULL,
    is_active INTEGER NOT NULL CHECK (is_active IN (0, 1))
);

CREATE TABLE expense_categories (
    expense_category_id INTEGER PRIMARY KEY,
    category_code TEXT NOT NULL UNIQUE,
    category_name TEXT NOT NULL,
    sort_order INTEGER NOT NULL,
    is_active INTEGER NOT NULL CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE expense_statuses (
    expense_status_id INTEGER PRIMARY KEY,
    status_code TEXT NOT NULL UNIQUE,
    status_name TEXT NOT NULL,
    sort_order INTEGER NOT NULL,
    is_active INTEGER NOT NULL CHECK (is_active IN (0, 1))
);

CREATE TABLE projects (
    project_id INTEGER PRIMARY KEY,
    project_no TEXT NOT NULL UNIQUE,
    project_name TEXT NOT NULL,
    customer_organization_id INTEGER NOT NULL,
    due_date TEXT,
    inspection_date TEXT,
    person_in_charge_user_id INTEGER NOT NULL,
    project_status_id INTEGER NOT NULL,
    estimated_amount NUMERIC,
    ordered_amount NUMERIC,
    target_direct_cost NUMERIC,
    description TEXT,
    created_date TEXT NOT NULL,
    created_by INTEGER NOT NULL,
    is_deleted INTEGER NOT NULL DEFAULT 0 CHECK (is_deleted IN (0, 1)),
    updated_at TEXT NOT NULL,
    FOREIGN KEY (customer_organization_id) REFERENCES organizations(organization_id),
    FOREIGN KEY (person_in_charge_user_id) REFERENCES users(user_id),
    FOREIGN KEY (project_status_id) REFERENCES project_statuses(project_status_id),
    FOREIGN KEY (created_by) REFERENCES users(user_id)
);

CREATE TABLE project_parties (
    project_party_id INTEGER PRIMARY KEY,
    project_id INTEGER NOT NULL,
    party_role TEXT NOT NULL,
    organization_id INTEGER,
    party_name TEXT,
    remarks TEXT,
    FOREIGN KEY (project_id) REFERENCES projects(project_id),
    FOREIGN KEY (organization_id) REFERENCES organizations(organization_id)
);

CREATE TABLE expense_items (
    expense_item_id INTEGER PRIMARY KEY,
    project_id INTEGER NOT NULL,
    expense_category_id INTEGER NOT NULL,
    expense_status_id INTEGER NOT NULL,
    amount NUMERIC NOT NULL,
    purchase_organization_id INTEGER NOT NULL,
    added_date TEXT NOT NULL,
    settlement_date TEXT,
    expense_date TEXT,
    description TEXT,
    created_by INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (project_id) REFERENCES projects(project_id),
    FOREIGN KEY (expense_category_id) REFERENCES expense_categories(expense_category_id),
    FOREIGN KEY (expense_status_id) REFERENCES expense_statuses(expense_status_id),
    FOREIGN KEY (purchase_organization_id) REFERENCES organizations(organization_id),
    FOREIGN KEY (created_by) REFERENCES users(user_id)
);

CREATE TABLE project_documents (
    project_document_id INTEGER PRIMARY KEY,
    project_id INTEGER NOT NULL,
    document_type TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    uploaded_at TEXT NOT NULL,
    uploaded_by INTEGER NOT NULL,
    remarks TEXT,
    FOREIGN KEY (project_id) REFERENCES projects(project_id),
    FOREIGN KEY (uploaded_by) REFERENCES users(user_id)
);

CREATE TABLE expense_documents (
    expense_document_id INTEGER PRIMARY KEY,
    expense_item_id INTEGER NOT NULL,
    document_type TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    uploaded_at TEXT NOT NULL,
    uploaded_by INTEGER NOT NULL,
    remarks TEXT,
    FOREIGN KEY (expense_item_id) REFERENCES expense_items(expense_item_id),
    FOREIGN KEY (uploaded_by) REFERENCES users(user_id)
);

CREATE INDEX idx_users_role_id ON users(role_id);
CREATE INDEX idx_users_department_id ON users(department_id);
CREATE INDEX idx_projects_customer_organization_id ON projects(customer_organization_id);
CREATE INDEX idx_projects_person_in_charge_user_id ON projects(person_in_charge_user_id);
CREATE INDEX idx_projects_project_status_id ON projects(project_status_id);
CREATE INDEX idx_projects_is_deleted ON projects(is_deleted);
CREATE INDEX idx_project_parties_project_id ON project_parties(project_id);
CREATE INDEX idx_project_parties_organization_id ON project_parties(organization_id);
CREATE INDEX idx_expense_items_project_id ON expense_items(project_id);
CREATE INDEX idx_expense_items_expense_category_id ON expense_items(expense_category_id);
CREATE INDEX idx_expense_items_expense_status_id ON expense_items(expense_status_id);
CREATE INDEX idx_expense_items_purchase_organization_id ON expense_items(purchase_organization_id);
CREATE INDEX idx_project_documents_project_id ON project_documents(project_id);
CREATE INDEX idx_expense_documents_expense_item_id ON expense_documents(expense_item_id);

INSERT INTO roles (role_id, role_code, role_name, sort_order) VALUES
    (1, 'ADMIN', '管理者', 1),
    (2, 'USER', '利用者', 2);

INSERT INTO project_statuses (project_status_id, status_code, status_name, sort_order, is_active) VALUES
    (1, 'ESTIMATING', '見積り', 1, 1),
    (2, 'IN_PROGRESS', '進行中', 2, 1),
    (3, 'COMPLETED', '完了', 3, 1),
    (4, 'LOST', '失注', 4, 1);

INSERT INTO expense_statuses (expense_status_id, status_code, status_name, sort_order, is_active) VALUES
    (1, 'WAITING_FOR_ARRIVAL', '入着待ち', 1, 1),
    (2, 'WAITING_FOR_REIMBURSEMENT', '経費精算待ち', 2, 1),
    (3, 'SETTLED', '清算済み', 3, 1);

COMMIT;
