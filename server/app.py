import json
import sqlite3
from datetime import datetime
from pathlib import Path
from urllib.parse import parse_qs, urlparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


ROOT_DIR = Path(__file__).resolve().parent.parent
CLIENT_DIR = ROOT_DIR / "client"
DB_PATH = ROOT_DIR / "database" / "pnl_management_system.db"
HOST = "127.0.0.1"
PORT = 8000


def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def fetch_dashboard():
    with get_connection() as conn:
        project_count = conn.execute(
            "SELECT COUNT(*) FROM projects WHERE is_deleted = 0"
        ).fetchone()[0]
        expense_count = conn.execute(
            """
            SELECT COUNT(*)
            FROM expense_items e
            JOIN projects p ON p.project_id = e.project_id
            WHERE p.is_deleted = 0
            """
        ).fetchone()[0]
        recent_projects = conn.execute(
            """
            SELECT
                p.project_id,
                p.project_no,
                p.project_name,
                o.organization_name AS customer_name,
                s.status_name,
                p.updated_at
            FROM projects p
            JOIN organizations o ON o.organization_id = p.customer_organization_id
            JOIN project_statuses s ON s.project_status_id = p.project_status_id
            WHERE p.is_deleted = 0
            ORDER BY p.updated_at DESC, p.project_id DESC
            LIMIT 5
            """
        ).fetchall()

    return {
        "projectCount": project_count,
        "expenseCount": expense_count,
        "recentProjects": [dict(row) for row in recent_projects],
    }


def fetch_projects(filters):
    sql = """
        SELECT
            p.project_id,
            p.project_no,
            p.project_name,
            p.customer_organization_id,
            p.person_in_charge_user_id,
            p.project_status_id,
            o.organization_name AS customer_name,
            u.user_name AS person_in_charge,
            s.status_name,
            p.due_date,
            p.inspection_date,
            p.estimated_amount,
            p.ordered_amount,
            p.target_direct_cost,
            COALESCE(SUM(e.amount), 0) AS expense_total
        FROM projects p
        JOIN organizations o ON o.organization_id = p.customer_organization_id
        JOIN users u ON u.user_id = p.person_in_charge_user_id
        JOIN project_statuses s ON s.project_status_id = p.project_status_id
        LEFT JOIN expense_items e ON e.project_id = p.project_id
        WHERE p.is_deleted = 0
    """
    params = []

    if filters.get("project_no"):
        sql += " AND p.project_no LIKE ?"
        params.append(f"%{filters['project_no']}%")
    if filters.get("project_name"):
        sql += " AND p.project_name LIKE ?"
        params.append(f"%{filters['project_name']}%")
    if filters.get("customer_organization_id"):
        sql += " AND p.customer_organization_id = ?"
        params.append(int(filters["customer_organization_id"]))
    if filters.get("project_status_ids"):
        placeholders = ", ".join("?" for _ in filters["project_status_ids"])
        sql += f" AND p.project_status_id IN ({placeholders})"
        params.extend(int(status_id) for status_id in filters["project_status_ids"])
    if filters.get("due_date_from"):
        sql += " AND p.due_date >= ?"
        params.append(filters["due_date_from"])
    if filters.get("due_date_to"):
        sql += " AND p.due_date <= ?"
        params.append(filters["due_date_to"])

    sql += """
        GROUP BY
            p.project_id,
            p.project_no,
            p.project_name,
            p.customer_organization_id,
            p.person_in_charge_user_id,
            p.project_status_id,
            o.organization_name,
            u.user_name,
            s.status_name,
            p.due_date,
            p.inspection_date,
            p.estimated_amount,
            p.ordered_amount,
            p.target_direct_cost
        ORDER BY p.project_no
    """

    with get_connection() as conn:
        rows = conn.execute(sql, params).fetchall()
    return [dict(row) for row in rows]


def fetch_project_detail(project_id):
    with get_connection() as conn:
        project = conn.execute(
            """
            SELECT
                p.project_id,
                p.project_no,
                p.project_name,
                p.customer_organization_id,
                p.person_in_charge_user_id,
                p.project_status_id,
                o.organization_name AS customer_name,
                u.user_name AS person_in_charge,
                s.status_name,
                p.due_date,
                p.inspection_date,
                p.estimated_amount,
                p.ordered_amount,
                p.target_direct_cost,
                p.description,
                p.created_date,
                p.updated_at,
                COALESCE(SUM(e.amount), 0) AS expense_total
            FROM projects p
            JOIN organizations o ON o.organization_id = p.customer_organization_id
            JOIN users u ON u.user_id = p.person_in_charge_user_id
            JOIN project_statuses s ON s.project_status_id = p.project_status_id
            LEFT JOIN expense_items e ON e.project_id = p.project_id
            WHERE p.project_id = ? AND p.is_deleted = 0
            GROUP BY
                p.project_id,
                p.project_no,
                p.project_name,
                p.customer_organization_id,
                p.person_in_charge_user_id,
                p.project_status_id,
                o.organization_name,
                u.user_name,
                s.status_name,
                p.due_date,
                p.inspection_date,
                p.estimated_amount,
                p.ordered_amount,
                p.target_direct_cost,
                p.description,
                p.created_date,
                p.updated_at
            """,
            (project_id,),
        ).fetchone()
        if project is None:
            return None

        parties = conn.execute(
            """
            SELECT
                project_party_id,
                party_role,
                COALESCE(o.organization_name, pp.party_name) AS display_name,
                pp.remarks
            FROM project_parties pp
            LEFT JOIN organizations o ON o.organization_id = pp.organization_id
            WHERE pp.project_id = ?
            ORDER BY pp.project_party_id
            """,
            (project_id,),
        ).fetchall()

        expenses = conn.execute(
            """
            SELECT
                e.expense_item_id,
                e.project_id,
                e.expense_category_id,
                e.expense_status_id,
                e.purchase_organization_id,
                e.created_by,
                c.category_name,
                s.status_name,
                e.amount,
                o.organization_name AS vendor_name,
                e.added_date,
                e.settlement_date,
                e.expense_date,
                e.description
            FROM expense_items e
            JOIN expense_categories c ON c.expense_category_id = e.expense_category_id
            JOIN expense_statuses s ON s.expense_status_id = e.expense_status_id
            JOIN organizations o ON o.organization_id = e.purchase_organization_id
            WHERE e.project_id = ?
            ORDER BY e.expense_item_id
            """,
            (project_id,),
        ).fetchall()

    return {
        "project": dict(project),
        "parties": [dict(row) for row in parties],
        "expenses": [dict(row) for row in expenses],
    }


def fetch_expense(expense_item_id):
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT
                e.expense_item_id,
                e.project_id,
                e.expense_category_id,
                e.expense_status_id,
                e.purchase_organization_id,
                e.created_by,
                p.project_no,
                p.project_name,
                c.category_name,
                s.status_name,
                e.amount,
                o.organization_name AS vendor_name,
                e.added_date,
                e.settlement_date,
                e.expense_date,
                e.description
            FROM expense_items e
            JOIN projects p ON p.project_id = e.project_id
            JOIN expense_categories c ON c.expense_category_id = e.expense_category_id
            JOIN expense_statuses s ON s.expense_status_id = e.expense_status_id
            JOIN organizations o ON o.organization_id = e.purchase_organization_id
            WHERE e.expense_item_id = ?
            """,
            (expense_item_id,),
        ).fetchone()
    if row is None:
        raise ValueError("expense not found")
    return dict(row)


def fetch_expenses():
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT
                e.expense_item_id,
                e.project_id,
                e.expense_category_id,
                e.expense_status_id,
                e.purchase_organization_id,
                e.created_by,
                p.project_no,
                p.project_name,
                c.category_name,
                s.status_name,
                e.amount,
                o.organization_name AS vendor_name,
                e.added_date,
                e.settlement_date,
                e.expense_date,
                e.description
            FROM expense_items e
            JOIN projects p ON p.project_id = e.project_id
            JOIN expense_categories c ON c.expense_category_id = e.expense_category_id
            JOIN expense_statuses s ON s.expense_status_id = e.expense_status_id
            JOIN organizations o ON o.organization_id = e.purchase_organization_id
            WHERE p.is_deleted = 0
            ORDER BY e.expense_item_id
            """
        ).fetchall()
    return [dict(row) for row in rows]


def fetch_project_form_options():
    with get_connection() as conn:
        organizations = conn.execute(
            """
            SELECT organization_id AS id, organization_name AS name
            FROM organizations
            WHERE is_active = 1
            ORDER BY organization_name
            """
        ).fetchall()
        users = conn.execute(
            """
            SELECT user_id AS id, user_name AS name
            FROM users
            WHERE is_active = 1
            ORDER BY user_name
            """
        ).fetchall()
        statuses = conn.execute(
            """
            SELECT project_status_id AS id, status_name AS name
            FROM project_statuses
            WHERE is_active = 1
            ORDER BY sort_order, project_status_id
            """
        ).fetchall()

    return {
        "organizations": [dict(row) for row in organizations],
        "users": [dict(row) for row in users],
        "statuses": [dict(row) for row in statuses],
    }


def fetch_expense_form_options():
    with get_connection() as conn:
        projects = conn.execute(
            """
            SELECT project_id AS id, project_no || ' / ' || project_name AS name
            FROM projects
            WHERE is_deleted = 0
            ORDER BY project_no
            """
        ).fetchall()
        categories = conn.execute(
            """
            SELECT expense_category_id AS id, category_name AS name
            FROM expense_categories
            WHERE is_active = 1
            ORDER BY sort_order, expense_category_id
            """
        ).fetchall()
        statuses = conn.execute(
            """
            SELECT expense_status_id AS id, status_name AS name
            FROM expense_statuses
            WHERE is_active = 1
            ORDER BY sort_order, expense_status_id
            """
        ).fetchall()
        organizations = conn.execute(
            """
            SELECT organization_id AS id, organization_name AS name
            FROM organizations
            WHERE is_active = 1
            ORDER BY organization_name
            """
        ).fetchall()
        users = conn.execute(
            """
            SELECT user_id AS id, user_name AS name
            FROM users
            WHERE is_active = 1
            ORDER BY user_name
            """
        ).fetchall()

    return {
        "projects": [dict(row) for row in projects],
        "categories": [dict(row) for row in categories],
        "statuses": [dict(row) for row in statuses],
        "organizations": [dict(row) for row in organizations],
        "users": [dict(row) for row in users],
    }


def create_organization(payload):
    if payload.get("organization_name") in (None, ""):
        raise ValueError("organization_name is required")

    now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    with get_connection() as conn:
        duplicate = conn.execute(
            """
            SELECT organization_id
            FROM organizations
            WHERE organization_name = ? AND organization_type = 'CUSTOMER'
            """,
            (payload["organization_name"],),
        ).fetchone()
        if duplicate:
            raise ValueError("organization already exists")

        organization_id = conn.execute(
            "SELECT COALESCE(MAX(organization_id), 0) + 1 FROM organizations"
        ).fetchone()[0]

        conn.execute(
            """
            INSERT INTO organizations (
                organization_id,
                organization_name,
                organization_kana,
                organization_type,
                postal_code,
                address,
                phone,
                email,
                remarks,
                is_active,
                created_at,
                updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                organization_id,
                payload["organization_name"],
                payload.get("organization_kana"),
                "CUSTOMER",
                payload.get("postal_code"),
                payload.get("address"),
                payload.get("phone"),
                payload.get("email"),
                payload.get("remarks"),
                1,
                now,
                now,
            ),
        )
        conn.commit()

        row = conn.execute(
            """
            SELECT organization_id AS id, organization_name AS name
            FROM organizations
            WHERE organization_id = ?
            """,
            (organization_id,),
        ).fetchone()

    return dict(row)


def create_project(payload):
    required_fields = [
        "project_no",
        "project_name",
        "customer_organization_id",
        "person_in_charge_user_id",
        "project_status_id",
    ]
    for field in required_fields:
        if payload.get(field) in (None, ""):
            raise ValueError(f"{field} is required")

    now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    created_date = datetime.now().strftime("%Y-%m-%d")

    with get_connection() as conn:
        exists = conn.execute(
            "SELECT 1 FROM projects WHERE project_no = ?",
            (payload["project_no"],),
        ).fetchone()
        if exists:
            raise ValueError("project_no already exists")

        project_id = conn.execute(
            "SELECT COALESCE(MAX(project_id), 0) + 1 FROM projects"
        ).fetchone()[0]

        estimated_amount = payload.get("estimated_amount")
        ordered_amount = payload.get("ordered_amount")
        target_direct_cost = payload.get("target_direct_cost")
        person_in_charge_user_id = int(payload["person_in_charge_user_id"])

        conn.execute(
            """
            INSERT INTO projects (
                project_id,
                project_no,
                project_name,
                customer_organization_id,
                due_date,
                inspection_date,
                person_in_charge_user_id,
                project_status_id,
                estimated_amount,
                ordered_amount,
                target_direct_cost,
                description,
                created_date,
                created_by,
                is_deleted,
                updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                project_id,
                payload["project_no"],
                payload["project_name"],
                int(payload["customer_organization_id"]),
                payload.get("due_date"),
                payload.get("inspection_date"),
                person_in_charge_user_id,
                int(payload["project_status_id"]),
                None if estimated_amount in (None, "") else float(estimated_amount),
                None if ordered_amount in (None, "") else float(ordered_amount),
                None if target_direct_cost in (None, "") else float(target_direct_cost),
                payload.get("description"),
                created_date,
                person_in_charge_user_id,
                0,
                now,
            ),
        )
        conn.commit()

    return fetch_project_detail(project_id)


def update_project(project_id, payload):
    required_fields = [
        "project_no",
        "project_name",
        "customer_organization_id",
        "person_in_charge_user_id",
        "project_status_id",
    ]
    for field in required_fields:
        if payload.get(field) in (None, ""):
            raise ValueError(f"{field} is required")

    now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    estimated_amount = payload.get("estimated_amount")
    ordered_amount = payload.get("ordered_amount")
    target_direct_cost = payload.get("target_direct_cost")

    with get_connection() as conn:
        exists = conn.execute(
            "SELECT 1 FROM projects WHERE project_id = ? AND is_deleted = 0",
            (project_id,),
        ).fetchone()
        if not exists:
            raise ValueError("project not found")

        duplicate = conn.execute(
            "SELECT 1 FROM projects WHERE project_no = ? AND project_id <> ?",
            (payload["project_no"], project_id),
        ).fetchone()
        if duplicate:
            raise ValueError("project_no already exists")

        conn.execute(
            """
            UPDATE projects
            SET
                project_no = ?,
                project_name = ?,
                customer_organization_id = ?,
                due_date = ?,
                inspection_date = ?,
                person_in_charge_user_id = ?,
                project_status_id = ?,
                estimated_amount = ?,
                ordered_amount = ?,
                target_direct_cost = ?,
                description = ?,
                updated_at = ?
            WHERE project_id = ?
            """,
            (
                payload["project_no"],
                payload["project_name"],
                int(payload["customer_organization_id"]),
                payload.get("due_date"),
                payload.get("inspection_date"),
                int(payload["person_in_charge_user_id"]),
                int(payload["project_status_id"]),
                None if estimated_amount in (None, "") else float(estimated_amount),
                None if ordered_amount in (None, "") else float(ordered_amount),
                None if target_direct_cost in (None, "") else float(target_direct_cost),
                payload.get("description"),
                now,
                project_id,
            ),
        )
        conn.commit()

    return fetch_project_detail(project_id)


def delete_project(project_id):
    now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_connection() as conn:
        exists = conn.execute(
            "SELECT 1 FROM projects WHERE project_id = ? AND is_deleted = 0",
            (project_id,),
        ).fetchone()
        if not exists:
            raise ValueError("project not found")

        conn.execute(
            "UPDATE projects SET is_deleted = 1, updated_at = ? WHERE project_id = ?",
            (now, project_id),
        )
        conn.commit()

    return {"project_id": project_id, "deleted": True}


def create_expense(payload):
    required_fields = [
        "project_id",
        "expense_category_id",
        "expense_status_id",
        "amount",
        "purchase_organization_id",
        "added_date",
        "created_by",
    ]
    for field in required_fields:
        if payload.get(field) in (None, ""):
            raise ValueError(f"{field} is required")

    amount = float(payload["amount"])
    if amount <= 0:
        raise ValueError("amount must be greater than 0")

    now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    with get_connection() as conn:
        expense_item_id = conn.execute(
            "SELECT COALESCE(MAX(expense_item_id), 0) + 1 FROM expense_items"
        ).fetchone()[0]

        conn.execute(
            """
            INSERT INTO expense_items (
                expense_item_id,
                project_id,
                expense_category_id,
                expense_status_id,
                amount,
                purchase_organization_id,
                added_date,
                settlement_date,
                expense_date,
                description,
                created_by,
                created_at,
                updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                expense_item_id,
                int(payload["project_id"]),
                int(payload["expense_category_id"]),
                int(payload["expense_status_id"]),
                amount,
                int(payload["purchase_organization_id"]),
                payload["added_date"],
                payload.get("settlement_date"),
                payload.get("expense_date"),
                payload.get("description"),
                int(payload["created_by"]),
                now,
                now,
            ),
        )
        conn.commit()

    return fetch_expense(expense_item_id)


def update_expense(expense_item_id, payload):
    required_fields = [
        "project_id",
        "expense_category_id",
        "expense_status_id",
        "amount",
        "purchase_organization_id",
        "added_date",
        "created_by",
    ]
    for field in required_fields:
        if payload.get(field) in (None, ""):
            raise ValueError(f"{field} is required")

    amount = float(payload["amount"])
    if amount <= 0:
        raise ValueError("amount must be greater than 0")

    now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    with get_connection() as conn:
        exists = conn.execute(
            "SELECT 1 FROM expense_items WHERE expense_item_id = ?",
            (expense_item_id,),
        ).fetchone()
        if not exists:
            raise ValueError("expense not found")

        conn.execute(
            """
            UPDATE expense_items
            SET
                project_id = ?,
                expense_category_id = ?,
                expense_status_id = ?,
                amount = ?,
                purchase_organization_id = ?,
                added_date = ?,
                settlement_date = ?,
                expense_date = ?,
                description = ?,
                created_by = ?,
                updated_at = ?
            WHERE expense_item_id = ?
            """,
            (
                int(payload["project_id"]),
                int(payload["expense_category_id"]),
                int(payload["expense_status_id"]),
                amount,
                int(payload["purchase_organization_id"]),
                payload["added_date"],
                payload.get("settlement_date"),
                payload.get("expense_date"),
                payload.get("description"),
                int(payload["created_by"]),
                now,
                expense_item_id,
            ),
        )
        conn.commit()

    return fetch_expense(expense_item_id)


def delete_expense(expense_item_id):
    with get_connection() as conn:
        row = conn.execute(
            "SELECT project_id FROM expense_items WHERE expense_item_id = ?",
            (expense_item_id,),
        ).fetchone()
        if row is None:
            raise ValueError("expense not found")

        conn.execute(
            "DELETE FROM expense_items WHERE expense_item_id = ?",
            (expense_item_id,),
        )
        conn.commit()

    return {"expense_item_id": expense_item_id, "project_id": row["project_id"], "deleted": True}


class AppHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(CLIENT_DIR), **kwargs)

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path

        if path.startswith("/api/"):
            self.handle_api_get(path, parse_qs(parsed.query))
            return

        if path == "/":
            self.path = "/index.html"
        super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)
        if not parsed.path.startswith("/api/"):
            self.send_json({"message": "Unknown endpoint"}, status=404)
            return

        try:
            content_length = int(self.headers.get("Content-Length", "0"))
            raw_body = self.rfile.read(content_length) if content_length else b"{}"
            payload = json.loads(raw_body.decode("utf-8"))
            self.handle_api_post(parsed.path, payload)
        except ValueError as exc:
            self.send_json({"message": str(exc)}, status=400)
        except Exception as exc:
            self.send_json({"message": str(exc)}, status=500)

    def do_PUT(self):
        parsed = urlparse(self.path)
        if not parsed.path.startswith("/api/"):
          self.send_json({"message": "Unknown endpoint"}, status=404)
          return

        try:
            content_length = int(self.headers.get("Content-Length", "0"))
            raw_body = self.rfile.read(content_length) if content_length else b"{}"
            payload = json.loads(raw_body.decode("utf-8"))
            self.handle_api_put(parsed.path, payload)
        except ValueError as exc:
            self.send_json({"message": str(exc)}, status=400)
        except Exception as exc:
            self.send_json({"message": str(exc)}, status=500)

    def do_DELETE(self):
        parsed = urlparse(self.path)
        if not parsed.path.startswith("/api/"):
            self.send_json({"message": "Unknown endpoint"}, status=404)
            return

        try:
            self.handle_api_delete(parsed.path)
        except ValueError as exc:
            self.send_json({"message": str(exc)}, status=400)
        except Exception as exc:
            self.send_json({"message": str(exc)}, status=500)

    def handle_api_get(self, path, query):
        if path == "/api/dashboard":
            self.send_json(fetch_dashboard())
            return
        if path == "/api/projects":
            filters = {
                "project_no": query.get("project_no", [""])[0],
                "project_name": query.get("project_name", [""])[0],
                "customer_organization_id": query.get("customer_organization_id", [""])[0],
                "project_status_ids": [value for value in query.get("project_status_id", []) if value],
                "due_date_from": query.get("due_date_from", [""])[0],
                "due_date_to": query.get("due_date_to", [""])[0],
            }
            self.send_json(fetch_projects(filters))
            return
        if path.startswith("/api/projects/"):
            project_id = int(path.rsplit("/", 1)[-1])
            detail = fetch_project_detail(project_id)
            if detail is None:
                self.send_json({"message": "Not found"}, status=404)
            else:
                self.send_json(detail)
            return
        if path == "/api/expenses":
            self.send_json(fetch_expenses())
            return
        if path == "/api/project-form-options":
            self.send_json(fetch_project_form_options())
            return
        if path == "/api/expense-form-options":
            self.send_json(fetch_expense_form_options())
            return

        self.send_json({"message": "Unknown endpoint"}, status=404)

    def handle_api_post(self, path, payload):
        if path == "/api/organizations":
            self.send_json(create_organization(payload), status=201)
            return
        if path == "/api/projects":
            self.send_json(create_project(payload), status=201)
            return
        if path == "/api/expenses":
            self.send_json(create_expense(payload), status=201)
            return

        self.send_json({"message": "Unknown endpoint"}, status=404)

    def handle_api_put(self, path, payload):
        if path.startswith("/api/projects/"):
            project_id = int(path.rsplit("/", 1)[-1])
            self.send_json(update_project(project_id, payload))
            return
        if path.startswith("/api/expenses/"):
            expense_item_id = int(path.rsplit("/", 1)[-1])
            self.send_json(update_expense(expense_item_id, payload))
            return

        self.send_json({"message": "Unknown endpoint"}, status=404)

    def handle_api_delete(self, path):
        if path.startswith("/api/projects/"):
            project_id = int(path.rsplit("/", 1)[-1])
            self.send_json(delete_project(project_id))
            return
        if path.startswith("/api/expenses/"):
            expense_item_id = int(path.rsplit("/", 1)[-1])
            self.send_json(delete_expense(expense_item_id))
            return

        self.send_json({"message": "Unknown endpoint"}, status=404)

    def send_json(self, payload, status=200):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    server = ThreadingHTTPServer((HOST, PORT), AppHandler)
    print(f"Serving on http://{HOST}:{PORT}")
    server.serve_forever()
