const JSON_HEADERS = {
  Accept: "application/json",
};

async function request(path) {
  const response = await fetch(path, {
    headers: JSON_HEADERS,
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.message || "API request failed");
  }

  return response.json();
}

async function sendJson(path, method, payload) {
  const response = await fetch(path, {
    method,
    headers: {
      ...JSON_HEADERS,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || "API request failed");
  }

  return data;
}

async function sendWithoutBody(path, method) {
  const response = await fetch(path, {
    method,
    headers: JSON_HEADERS,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || "API request failed");
  }

  return data;
}

export function getDashboard() {
  return request("/api/dashboard");
}

export function getProjects(filters = {}) {
  const params = new URLSearchParams();
  if (filters.project_no) params.set("project_no", filters.project_no);
  if (filters.project_name) params.set("project_name", filters.project_name);
  if (filters.customer_organization_id) {
    params.set("customer_organization_id", filters.customer_organization_id);
  }
  if (Array.isArray(filters.project_status_ids)) {
    filters.project_status_ids
      .filter(Boolean)
      .forEach((statusId) => params.append("project_status_id", statusId));
  }
  if (filters.due_date_from) params.set("due_date_from", filters.due_date_from);
  if (filters.due_date_to) params.set("due_date_to", filters.due_date_to);
  const suffix = params.toString() ? `?${params.toString()}` : "";
  return request(`/api/projects${suffix}`);
}

export function getProjectDetail(projectId) {
  return request(`/api/projects/${projectId}`);
}

export function getExpenses() {
  return request("/api/expenses");
}

export function getProjectFormOptions() {
  return request("/api/project-form-options");
}

export function createOrganization(payload) {
  return sendJson("/api/organizations", "POST", payload);
}

export function createProject(payload) {
  return sendJson("/api/projects", "POST", payload);
}

export function updateProject(projectId, payload) {
  return sendJson(`/api/projects/${projectId}`, "PUT", payload);
}

export function deleteProject(projectId) {
  return sendWithoutBody(`/api/projects/${projectId}`, "DELETE");
}

export function getExpenseFormOptions() {
  return request("/api/expense-form-options");
}

export function createExpense(payload) {
  return sendJson("/api/expenses", "POST", payload);
}

export function updateExpense(expenseId, payload) {
  return sendJson(`/api/expenses/${expenseId}`, "PUT", payload);
}

export function deleteExpense(expenseId) {
  return sendWithoutBody(`/api/expenses/${expenseId}`, "DELETE");
}
