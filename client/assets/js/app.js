import {
  createOrganization,
  createExpense,
  createProject,
  deleteExpense,
  deleteProject,
  getDashboard,
  getExpenseFormOptions,
  getExpenses,
  getProjectDetail,
  getProjectFormOptions,
  getProjects,
  updateExpense,
  updateProject,
} from "./api.js";
import { setActiveView } from "./router.js";
import { store } from "./store.js";
import { escapeHtml, formatCurrency } from "./utils.js";

const PARTY_ROLE_LABELS = {
  END_USER: "エンドユーザー",
  TRADING_COMPANY: "商社",
  SALES_REP: "営業担当",
};

function showNotification(message) {
  const node = document.getElementById("notification");
  node.textContent = message;
  node.classList.remove("is-hidden");
}

function hideNotification() {
  document.getElementById("notification").classList.add("is-hidden");
}

function toggleProjectModal(show) {
  document.getElementById("project-create-modal").classList.toggle("is-hidden", !show);
}

function toggleCustomerModal(show) {
  document.getElementById("customer-create-modal").classList.toggle("is-hidden", !show);
}

function toggleExpenseModal(show) {
  document.getElementById("expense-create-modal").classList.toggle("is-hidden", !show);
}

function toggleProjectDetailSection(show) {
  document.getElementById("project-detail-section").classList.toggle("is-hidden", !show);
}

function scrollToProjectDetail() {
  const detailSection = document.getElementById("project-detail-section");
  if (!detailSection || detailSection.classList.contains("is-hidden")) {
    return;
  }
  detailSection.scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderOptions(selectId, rows, placeholder) {
  const select = document.getElementById(selectId);
  select.innerHTML = [
    `<option value="">${escapeHtml(placeholder)}</option>`,
    ...rows.map(
      (row) => `<option value="${escapeHtml(row.id)}">${escapeHtml(row.name)}</option>`
    ),
  ].join("");
}

function setProjectFormMode(isEdit) {
  document.getElementById("project-form-title").textContent = isEdit
    ? "案件編集フォーム"
    : "案件登録フォーム";
  document.getElementById("project-form-submit").textContent = isEdit
    ? "案件を更新"
    : "案件を登録";
}

function setExpenseFormMode(isEdit) {
  document.getElementById("expense-form-title").textContent = isEdit
    ? "費用編集フォーム"
    : "費用登録フォーム";
  document.getElementById("expense-form-submit").textContent = isEdit
    ? "費用を更新"
    : "費用を登録";
}

function resetProjectForm() {
  document.getElementById("project-create-form").reset();
  store.editingProjectId = null;
  setProjectFormMode(false);
}

function resetCustomerForm() {
  document.getElementById("customer-create-form").reset();
}

function resetExpenseForm() {
  document.getElementById("expense-create-form").reset();
  store.editingExpenseId = null;
  setExpenseFormMode(false);
}

function populateProjectForm(project) {
  const form = document.getElementById("project-create-form");
  form.elements.project_no.value = project.project_no ?? "";
  form.elements.project_name.value = project.project_name ?? "";
  form.elements.customer_organization_id.value = project.customer_organization_id ?? "";
  form.elements.person_in_charge_user_id.value = project.person_in_charge_user_id ?? "";
  form.elements.project_status_id.value = project.project_status_id ?? "";
  form.elements.due_date.value = project.due_date ?? "";
  form.elements.inspection_date.value = project.inspection_date ?? "";
  form.elements.estimated_amount.value = project.estimated_amount ?? "";
  form.elements.ordered_amount.value = project.ordered_amount ?? "";
  form.elements.target_direct_cost.value = project.target_direct_cost ?? "";
  form.elements.description.value = project.description ?? "";
}

function populateExpenseForm(expense) {
  const form = document.getElementById("expense-create-form");
  form.elements.project_id.value = expense.project_id ?? "";
  form.elements.expense_category_id.value = expense.expense_category_id ?? "";
  form.elements.expense_status_id.value = expense.expense_status_id ?? "";
  form.elements.amount.value = expense.amount ?? "";
  form.elements.purchase_organization_id.value = expense.purchase_organization_id ?? "";
  form.elements.created_by.value = expense.created_by ?? "";
  form.elements.added_date.value = expense.added_date ?? "";
  form.elements.settlement_date.value = expense.settlement_date ?? "";
  form.elements.expense_date.value = expense.expense_date ?? "";
  form.elements.description.value = expense.description ?? "";
}

function renderProjectFormOptions() {
  const options = store.projectFormOptions;
  renderOptions("project-form-customer", options.organizations, "顧客を選択");
  renderOptions("project-form-user", options.users, "担当者を選択");
  renderOptions("project-form-status", options.statuses, "ステータスを選択");
  renderOptions("project-search-customer", options.organizations, "すべての顧客");
  document.getElementById("project-search-statuses").innerHTML = options.statuses
    .map(
      (status) => `
        <label>
          <input type="checkbox" name="project_status_id" value="${escapeHtml(status.id)}">
          <span>${escapeHtml(status.name)}</span>
        </label>
      `
    )
    .join("");
  syncProjectSearchForm();
}

function renderExpenseFormOptions() {
  const options = store.expenseFormOptions;
  renderOptions("expense-form-project", options.projects, "案件を選択");
  renderOptions("expense-form-category", options.categories, "費目を選択");
  renderOptions("expense-form-status", options.statuses, "清算状況を選択");
  renderOptions("expense-form-organization", options.organizations, "購入先を選択");
  renderOptions("expense-form-user", options.users, "登録者を選択");
}

function renderDashboard() {
  const dashboard = store.dashboard ?? { projectCount: 0, expenseCount: 0, recentProjects: [] };
  document.getElementById("dashboard-project-count").textContent = dashboard.projectCount;
  document.getElementById("dashboard-expense-count").textContent = dashboard.expenseCount;
  document.getElementById("dashboard-recent-projects").innerHTML = dashboard.recentProjects
    .map(
      (project) => `
        <tr>
          <td>${escapeHtml(project.project_no)}</td>
          <td>${escapeHtml(project.project_name)}</td>
          <td>${escapeHtml(project.customer_name)}</td>
          <td><span class="status-badge">${escapeHtml(project.status_name)}</span></td>
          <td>${escapeHtml(project.updated_at)}</td>
        </tr>
      `
    )
    .join("");
}

function renderProjects() {
  const tbody = document.getElementById("projects-table-body");
  tbody.innerHTML = store.projects
    .map((project) => {
      const isSelected = Number(store.selectedProjectId) === Number(project.project_id);
      return `
        <tr class="${isSelected ? "is-selected" : ""}" data-project-row="${project.project_id}">
          <td>${escapeHtml(project.project_no)}</td>
          <td>${escapeHtml(project.project_name)}</td>
          <td>${escapeHtml(project.customer_name)}</td>
          <td>${escapeHtml(project.person_in_charge)}</td>
          <td><span class="status-badge">${escapeHtml(project.status_name)}</span></td>
          <td>${escapeHtml(project.due_date || "-")}</td>
          <td>${escapeHtml(project.inspection_date || "-")}</td>
          <td>${formatCurrency(project.target_direct_cost)}</td>
          <td>${formatCurrency(project.expense_total)}</td>
          <td class="table-actions">
            <button class="link-button ${isSelected ? "is-current" : ""}" data-project-id="${project.project_id}" data-project-action="detail">
              ${isSelected ? "表示中" : "詳細"}
            </button>
            <button class="link-button" data-project-id="${project.project_id}" data-project-action="edit">編集</button>
            <button class="link-button" data-project-id="${project.project_id}" data-project-action="delete">削除</button>
          </td>
        </tr>
      `;
    })
    .join("");
}

function renderExpenses() {
  const tbody = document.getElementById("expenses-table-body");
  tbody.innerHTML = store.expenses
    .map(
      (expense) => `
        <tr>
          <td>${expense.expense_item_id}</td>
          <td>${escapeHtml(expense.project_no)}</td>
          <td>${escapeHtml(expense.project_name)}</td>
          <td>${escapeHtml(expense.category_name)}</td>
          <td><span class="status-badge">${escapeHtml(expense.status_name)}</span></td>
          <td>${formatCurrency(expense.amount)}</td>
          <td>${escapeHtml(expense.vendor_name)}</td>
          <td>${escapeHtml(expense.added_date)}</td>
          <td class="table-actions">
            <button class="link-button" data-expense-id="${expense.expense_item_id}" data-expense-action="edit">編集</button>
            <button class="link-button" data-expense-id="${expense.expense_item_id}" data-expense-action="delete">削除</button>
          </td>
        </tr>
      `
    )
    .join("");
}

function renderProjectDetail() {
  if (!store.projectDetail) {
    document.getElementById("project-detail-summary").innerHTML = "";
    document.getElementById("project-detail-parties").innerHTML = "";
    document.getElementById("project-detail-expenses").innerHTML = "";
    return;
  }

  const { project, parties, expenses } = store.projectDetail;
  document.getElementById("project-detail-summary").innerHTML = `
    <dt>案件番号</dt><dd>${escapeHtml(project.project_no)}</dd>
    <dt>案件名</dt><dd>${escapeHtml(project.project_name)}</dd>
    <dt>顧客</dt><dd>${escapeHtml(project.customer_name)}</dd>
    <dt>担当者</dt><dd>${escapeHtml(project.person_in_charge)}</dd>
    <dt>ステータス</dt><dd>${escapeHtml(project.status_name)}</dd>
    <dt>期限</dt><dd>${escapeHtml(project.due_date || "-")}</dd>
    <dt>検収日</dt><dd>${escapeHtml(project.inspection_date || "-")}</dd>
    <dt>見積金額</dt><dd>${formatCurrency(project.estimated_amount)}</dd>
    <dt>受注金額</dt><dd>${formatCurrency(project.ordered_amount)}</dd>
    <dt>目標直材</dt><dd>${formatCurrency(project.target_direct_cost)}</dd>
    <dt>費用総額</dt><dd>${formatCurrency(project.expense_total)}</dd>
    <dt>説明</dt><dd>${escapeHtml(project.description || "-")}</dd>
  `;

  document.getElementById("project-detail-parties").innerHTML = parties.length
    ? parties
        .map(
          (party) =>
            `<li>${escapeHtml(PARTY_ROLE_LABELS[party.party_role] || party.party_role)}: ${escapeHtml(
              party.display_name || "-"
            )}</li>`
        )
        .join("")
    : "<li>関係先は未登録です</li>";

  document.getElementById("project-detail-expenses").innerHTML = expenses.length
    ? expenses
        .map(
          (expense) => `
            <tr>
              <td>${expense.expense_item_id}</td>
              <td>${escapeHtml(expense.category_name)}</td>
              <td><span class="status-badge">${escapeHtml(expense.status_name)}</span></td>
              <td>${formatCurrency(expense.amount)}</td>
              <td>${escapeHtml(expense.vendor_name)}</td>
              <td>${escapeHtml(expense.added_date)}</td>
              <td>${escapeHtml(expense.description || "-")}</td>
              <td class="table-actions">
                <button class="link-button" data-expense-id="${expense.expense_item_id}" data-expense-action="edit">編集</button>
                <button class="link-button" data-expense-id="${expense.expense_item_id}" data-expense-action="delete">削除</button>
              </td>
            </tr>
          `
        )
        .join("")
    : `
        <tr>
          <td colspan="8">費用はまだ登録されていません。</td>
        </tr>
      `;
}

async function loadDashboard() {
  store.dashboard = await getDashboard();
  renderDashboard();
}

function syncProjectSearchForm() {
  const form = document.getElementById("project-search-form");
  if (!form) {
    return;
  }

  form.elements.project_no.value = store.currentProjectFilters.project_no ?? "";
  form.elements.project_name.value = store.currentProjectFilters.project_name ?? "";
  form.elements.customer_organization_id.value =
    store.currentProjectFilters.customer_organization_id ?? "";
  form.elements.due_date_from.value = store.currentProjectFilters.due_date_from ?? "";
  form.elements.due_date_to.value = store.currentProjectFilters.due_date_to ?? "";

  const selectedStatusIds = new Set(
    (store.currentProjectFilters.project_status_ids ?? []).map((value) => String(value))
  );
  form.querySelectorAll('input[name="project_status_id"]').forEach((checkbox) => {
    checkbox.checked = selectedStatusIds.has(checkbox.value);
  });
}

async function loadProjects(filters = store.currentProjectFilters) {
  store.currentProjectFilters = {
    project_no: filters.project_no ?? "",
    project_name: filters.project_name ?? "",
    customer_organization_id: filters.customer_organization_id ?? "",
    project_status_ids: [...(filters.project_status_ids ?? [])].map(String),
    due_date_from: filters.due_date_from ?? "",
    due_date_to: filters.due_date_to ?? "",
  };
  syncProjectSearchForm();
  store.projects = await getProjects(store.currentProjectFilters);
  renderProjects();
}

async function loadExpenses() {
  store.expenses = await getExpenses();
  renderExpenses();
}

async function loadProjectDetail(projectId) {
  store.selectedProjectId = Number(projectId);
  renderProjects();
  store.projectDetail = await getProjectDetail(projectId);
  renderProjectDetail();
  toggleProjectDetailSection(true);
  scrollToProjectDetail();
}

async function loadProjectFormOptions() {
  store.projectFormOptions = await getProjectFormOptions();
  renderProjectFormOptions();
}

async function loadExpenseFormOptions() {
  store.expenseFormOptions = await getExpenseFormOptions();
  renderExpenseFormOptions();
}

function normalizeNullable(value) {
  return value === "" ? null : value;
}

async function refreshAllLists() {
  await Promise.all([loadDashboard(), loadProjects(store.currentProjectFilters), loadExpenses()]);
}

function closeProjectDetail() {
  store.selectedProjectId = null;
  store.projectDetail = null;
  toggleProjectDetailSection(false);
  renderProjectDetail();
  renderProjects();
}

async function beginProjectCreate() {
  await loadProjectFormOptions();
  resetProjectForm();
  toggleProjectModal(true);
}

async function handleCustomerSubmit(event) {
  event.preventDefault();
  hideNotification();

  const formData = new FormData(event.currentTarget);
  const payload = {
    organization_name: formData.get("organization_name"),
    organization_kana: normalizeNullable(formData.get("organization_kana")),
    postal_code: normalizeNullable(formData.get("postal_code")),
    address: normalizeNullable(formData.get("address")),
    phone: normalizeNullable(formData.get("phone")),
    email: normalizeNullable(formData.get("email")),
    remarks: normalizeNullable(formData.get("remarks")),
  };

  const organization = await createOrganization(payload);
  await loadProjectFormOptions();
  document.getElementById("project-form-customer").value = String(organization.id);
  resetCustomerForm();
  toggleCustomerModal(false);
  showNotification(`顧客 ${organization.name} を登録しました。`);
}

async function beginProjectEdit(projectId) {
  const detail = await getProjectDetail(projectId);
  await loadProjectFormOptions();
  store.editingProjectId = Number(projectId);
  setProjectFormMode(true);
  populateProjectForm(detail.project);
  toggleProjectModal(true);
}

async function beginExpenseCreate(projectId = null) {
  await loadExpenseFormOptions();
  resetExpenseForm();
  if (projectId) {
    document.getElementById("expense-form-project").value = String(projectId);
  }
  const addedDateInput = document.querySelector('#expense-create-form [name="added_date"]');
  if (addedDateInput && !addedDateInput.value) {
    addedDateInput.value = new Date().toISOString().slice(0, 10);
  }
  toggleExpenseModal(true);
}

async function beginExpenseEdit(expenseId) {
  const expense =
    store.expenses.find((item) => Number(item.expense_item_id) === Number(expenseId)) ||
    store.projectDetail?.expenses.find((item) => Number(item.expense_item_id) === Number(expenseId));
  if (!expense) {
    throw new Error("費用データが見つかりません。");
  }

  await loadExpenseFormOptions();
  store.editingExpenseId = Number(expenseId);
  setExpenseFormMode(true);
  populateExpenseForm(expense);
  toggleExpenseModal(true);
}

async function handleProjectSubmit(event) {
  event.preventDefault();
  hideNotification();

  const formData = new FormData(event.currentTarget);
  const payload = {
    project_no: formData.get("project_no"),
    project_name: formData.get("project_name"),
    customer_organization_id: Number(formData.get("customer_organization_id")),
    person_in_charge_user_id: Number(formData.get("person_in_charge_user_id")),
    project_status_id: Number(formData.get("project_status_id")),
    due_date: normalizeNullable(formData.get("due_date")),
    inspection_date: normalizeNullable(formData.get("inspection_date")),
    estimated_amount: normalizeNullable(formData.get("estimated_amount")),
    ordered_amount: normalizeNullable(formData.get("ordered_amount")),
    target_direct_cost: normalizeNullable(formData.get("target_direct_cost")),
    description: normalizeNullable(formData.get("description")),
  };

  const editingProjectId = store.editingProjectId;
  const result = editingProjectId
    ? await updateProject(editingProjectId, payload)
    : await createProject(payload);

  resetProjectForm();
  toggleProjectModal(false);
  setActiveView("projects");
  await refreshAllLists();
  showNotification(
    `案件 ${result.project.project_no} を${editingProjectId ? "更新" : "登録"}しました。`
  );
  await loadProjectDetail(result.project.project_id);
}

async function handleExpenseSubmit(event) {
  event.preventDefault();
  hideNotification();

  const formData = new FormData(event.currentTarget);
  const payload = {
    project_id: Number(formData.get("project_id")),
    expense_category_id: Number(formData.get("expense_category_id")),
    expense_status_id: Number(formData.get("expense_status_id")),
    amount: formData.get("amount"),
    purchase_organization_id: Number(formData.get("purchase_organization_id")),
    created_by: Number(formData.get("created_by")),
    added_date: formData.get("added_date"),
    settlement_date: normalizeNullable(formData.get("settlement_date")),
    expense_date: normalizeNullable(formData.get("expense_date")),
    description: normalizeNullable(formData.get("description")),
  };

  const editingExpenseId = store.editingExpenseId;
  const result = editingExpenseId
    ? await updateExpense(editingExpenseId, payload)
    : await createExpense(payload);

  resetExpenseForm();
  toggleExpenseModal(false);
  setActiveView("expenses");
  await refreshAllLists();
  showNotification(
    `費用 ${result.expense_item_id} を${editingExpenseId ? "更新" : "登録"}しました。`
  );
  if (store.selectedProjectId && Number(store.selectedProjectId) === Number(result.project_id)) {
    setActiveView("projects");
    await loadProjectDetail(result.project_id);
  }
}

async function handleProjectDelete(projectId) {
  if (!window.confirm("この案件を削除しますか？")) {
    return;
  }
  await deleteProject(projectId);
  if (Number(store.selectedProjectId) === Number(projectId)) {
    closeProjectDetail();
  }
  await refreshAllLists();
  showNotification(`案件 ${projectId} を削除しました。`);
}

async function handleExpenseDelete(expenseId) {
  if (!window.confirm("この費用を削除しますか？")) {
    return;
  }
  const result = await deleteExpense(expenseId);
  await refreshAllLists();
  if (store.selectedProjectId && Number(store.selectedProjectId) === Number(result.project_id)) {
    await loadProjectDetail(result.project_id);
    setActiveView("projects");
  }
  showNotification(`費用 ${expenseId} を削除しました。`);
}

function bindNavigation() {
  document.querySelectorAll(".nav-link").forEach((button) => {
    button.addEventListener("click", async () => {
      const view = button.dataset.view;
      setActiveView(view);
      hideNotification();

      if (view === "dashboard") {
        await loadDashboard();
      }
      if (view === "projects") {
        await loadProjects();
      }
      if (view === "expenses") {
        await loadExpenses();
      }
    });
  });
}

function bindProjectEvents() {
  document.getElementById("project-search-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    closeProjectDetail();
    await loadProjects({
      project_no: formData.get("project_no"),
      project_name: formData.get("project_name"),
      customer_organization_id: formData.get("customer_organization_id"),
      project_status_ids: formData.getAll("project_status_id"),
      due_date_from: formData.get("due_date_from"),
      due_date_to: formData.get("due_date_to"),
    });
  });

  document.getElementById("project-search-reset").addEventListener("click", async () => {
    document.getElementById("project-search-form").reset();
    closeProjectDetail();
    await loadProjects({
      project_no: "",
      project_name: "",
      customer_organization_id: "",
      project_status_ids: [],
      due_date_from: "",
      due_date_to: "",
    });
  });

  document.getElementById("open-project-create-modal").addEventListener("click", async () => {
    try {
      await beginProjectCreate();
    } catch (error) {
      showNotification(error.message);
    }
  });

  document.getElementById("close-project-create-modal").addEventListener("click", () => {
    toggleProjectModal(false);
  });

  document.getElementById("open-customer-create-modal").addEventListener("click", () => {
    resetCustomerForm();
    toggleCustomerModal(true);
  });

  document.getElementById("close-customer-create-modal").addEventListener("click", () => {
    toggleCustomerModal(false);
  });

  document.getElementById("customer-create-modal").addEventListener("click", (event) => {
    if (event.target.id === "customer-create-modal") {
      toggleCustomerModal(false);
    }
  });

  document.getElementById("customer-create-reset").addEventListener("click", () => {
    resetCustomerForm();
    hideNotification();
  });

  document.getElementById("customer-create-form").addEventListener("submit", async (event) => {
    try {
      await handleCustomerSubmit(event);
    } catch (error) {
      showNotification(error.message);
    }
  });

  document.getElementById("project-create-modal").addEventListener("click", (event) => {
    if (event.target.id === "project-create-modal") {
      toggleProjectModal(false);
    }
  });

  document.getElementById("project-create-reset").addEventListener("click", () => {
    resetProjectForm();
    hideNotification();
  });

  document.getElementById("project-create-form").addEventListener("submit", async (event) => {
    try {
      await handleProjectSubmit(event);
    } catch (error) {
      showNotification(error.message);
    }
  });

  document.getElementById("projects-table-body").addEventListener("click", async (event) => {
    const button = event.target.closest("[data-project-id]");
    if (!button) {
      return;
    }

    const projectId = Number(button.dataset.projectId);
    const action = button.dataset.projectAction;

    try {
      if (action === "detail") {
        setActiveView("projects");
        await loadProjectDetail(projectId);
      } else if (action === "edit") {
        await beginProjectEdit(projectId);
      } else if (action === "delete") {
        await handleProjectDelete(projectId);
      }
    } catch (error) {
      showNotification(error.message);
    }
  });

  document.getElementById("edit-project-from-detail").addEventListener("click", async () => {
    if (!store.selectedProjectId) {
      return;
    }
    try {
      await beginProjectEdit(store.selectedProjectId);
    } catch (error) {
      showNotification(error.message);
    }
  });

  document.getElementById("delete-project-from-detail").addEventListener("click", async () => {
    if (!store.selectedProjectId) {
      return;
    }
    try {
      await handleProjectDelete(store.selectedProjectId);
    } catch (error) {
      showNotification(error.message);
    }
  });

  document.getElementById("close-project-detail").addEventListener("click", () => {
    closeProjectDetail();
  });
}

function bindExpenseEvents() {
  document.getElementById("open-expense-create-modal").addEventListener("click", async () => {
    try {
      await beginExpenseCreate();
    } catch (error) {
      showNotification(error.message);
    }
  });

  document
    .getElementById("open-expense-create-from-detail")
    .addEventListener("click", async () => {
      if (!store.selectedProjectId) {
        showNotification("先に案件詳細を表示してください。");
        return;
      }
      try {
        await beginExpenseCreate(store.selectedProjectId);
      } catch (error) {
        showNotification(error.message);
      }
    });

  document.getElementById("close-expense-create-modal").addEventListener("click", () => {
    toggleExpenseModal(false);
  });

  document.getElementById("expense-create-modal").addEventListener("click", (event) => {
    if (event.target.id === "expense-create-modal") {
      toggleExpenseModal(false);
    }
  });

  document.getElementById("expense-create-reset").addEventListener("click", () => {
    resetExpenseForm();
    hideNotification();
  });

  document.getElementById("expense-create-form").addEventListener("submit", async (event) => {
    try {
      await handleExpenseSubmit(event);
    } catch (error) {
      showNotification(error.message);
    }
  });

  document.getElementById("expenses-table-body").addEventListener("click", async (event) => {
    const button = event.target.closest("[data-expense-id]");
    if (!button) {
      return;
    }

    const expenseId = Number(button.dataset.expenseId);
    const action = button.dataset.expenseAction;

    try {
      if (action === "edit") {
        await beginExpenseEdit(expenseId);
      } else if (action === "delete") {
        await handleExpenseDelete(expenseId);
      }
    } catch (error) {
      showNotification(error.message);
    }
  });

  document.getElementById("project-detail-expenses").addEventListener("click", async (event) => {
    const button = event.target.closest("[data-expense-id]");
    if (!button) {
      return;
    }

    const expenseId = Number(button.dataset.expenseId);
    const action = button.dataset.expenseAction;

    try {
      if (action === "edit") {
        await beginExpenseEdit(expenseId);
      } else if (action === "delete") {
        await handleExpenseDelete(expenseId);
      }
    } catch (error) {
      showNotification(error.message);
    }
  });
}

async function bootstrap() {
  hideNotification();
  toggleProjectModal(false);
  toggleCustomerModal(false);
  toggleExpenseModal(false);
  toggleProjectDetailSection(false);
  setProjectFormMode(false);
  setExpenseFormMode(false);

  bindNavigation();
  bindProjectEvents();
  bindExpenseEvents();

  document.getElementById("refresh-button").addEventListener("click", async () => {
    try {
      if (store.activeView === "dashboard") {
        await loadDashboard();
      }
      if (store.activeView === "projects") {
        await loadProjects();
        if (store.selectedProjectId) {
          await loadProjectDetail(store.selectedProjectId);
        }
      }
      if (store.activeView === "expenses") {
        await loadExpenses();
      }
    } catch (error) {
      showNotification(error.message);
    }
  });

  try {
    await Promise.all([
      loadDashboard(),
      loadProjects(),
      loadExpenses(),
      loadProjectFormOptions(),
      loadExpenseFormOptions(),
    ]);
    setActiveView("dashboard");
  } catch (error) {
    showNotification(error.message);
  }
}

bootstrap();
