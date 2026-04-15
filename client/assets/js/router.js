import { store } from "./store.js";

const TITLES = {
  dashboard: "ダッシュボード",
  projects: "案件一覧",
  expenses: "費用一覧",
};

export function setActiveView(viewName) {
  store.activeView = viewName;

  document.querySelectorAll(".view").forEach((view) => {
    view.classList.toggle("is-active", view.id === `view-${viewName}`);
  });

  document.querySelectorAll(".nav-link").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.view === viewName);
  });

  const title = document.getElementById("page-title");
  title.textContent = TITLES[viewName] || "案件・費用管理システム";
}
