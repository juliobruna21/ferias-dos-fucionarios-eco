const MONTHS = [
  "Janeiro", "Fevereiro", "Marco", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
];

const defaultSettings = {
  company: "Eco Park Sao Joaquim",
  bannerTitle: "Equipe organizada, ferias sem surpresa.",
  bannerText: "Cadastre funcionarios, acompanhe periodos e ajuste datas quando a operacao precisar.",
  primary: "#075c2f",
  accent: "#f7b719",
  logo: "☀",
  bannerImage: "assets/banner-eco-park.jpeg"
};

const state = {
  user: readUser(),
  token: sessionStorage.getItem("ecoToken") || "",
  search: "",
  employees: [],
  settings: { ...defaultSettings }
};

if (!state.user || !state.token) {
  window.location.replace("index.html");
}

const $ = (selector) => document.querySelector(selector);
const appView = $("#appView");
const employeeForm = $("#employeeForm");
const settingsForm = $("#settingsForm");

boot();

async function boot() {
  try {
    await loadServerData();
    showApp();
  } catch {
    sessionStorage.removeItem("ecoToken");
    sessionStorage.removeItem("ecoUser");
    window.location.replace("index.html?erro=servidor");
  }
}

$("#logoutBtn").addEventListener("click", () => {
  sessionStorage.removeItem("ecoToken");
  sessionStorage.removeItem("ecoUser");
  window.location.href = "index.html";
});

document.querySelectorAll(".tab").forEach((button) => {
  button.addEventListener("click", () => setTab(button.dataset.tab));
});

document.querySelectorAll(".quick-actions [data-tab]").forEach((button) => {
  button.addEventListener("click", () => setTab(button.dataset.tab));
});

$("#refreshBtn").addEventListener("click", async () => {
  await loadServerData();
  applySettings();
  fillSettingsForm();
  render();
});

employeeForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!canEdit()) return;

  const employee = {
    id: $("#employeeId").value || createId(),
    name: $("#employeeName").value.trim(),
    hireDate: $("#hireDate").value,
    vacationStart: $("#vacationStart").value,
    vacationEnd: $("#vacationEnd").value,
    notes: $("#notes").value.trim()
  };

  if (new Date(employee.vacationEnd) < new Date(employee.vacationStart)) {
    alert("A data de volta precisa ser depois do inicio das ferias.");
    return;
  }

  const existingIndex = state.employees.findIndex((item) => item.id === employee.id);
  if (existingIndex >= 0) {
    state.employees[existingIndex] = employee;
  } else {
    state.employees.push(employee);
  }

  await saveServerData();
  resetEmployeeForm();
  render();
  setTab("calendar");
});

$("#cancelEditBtn").addEventListener("click", resetEmployeeForm);

$("#employeeSearch").addEventListener("input", (event) => {
  state.search = event.target.value.trim().toLowerCase();
  renderEmployees();
});

$("#exportBtn").addEventListener("click", () => {
  const backup = {
    createdAt: new Date().toISOString(),
    employees: state.employees,
    settings: state.settings
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `backup-ferias-eco-${today()}.json`;
  link.click();
  URL.revokeObjectURL(url);
});

$("#seedBtn").addEventListener("click", async () => {
  if (!canEdit()) return;
  state.employees = [
    makeEmployee("Ana Paula", "2021-02-10", 6, 1, 15, "Preferencia por primeira quinzena."),
    makeEmployee("Carlos Lima", "2020-07-22", 7, 5, 20, "Ajustado para cobrir escala."),
    makeEmployee("Marcos Silva", "2022-11-04", 10, 10, 25, "")
  ];
  await saveServerData();
  render();
});

settingsForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!isOwner()) return;

  state.settings = {
    company: $("#settingCompany").value.trim() || defaultSettings.company,
    bannerTitle: $("#settingBannerTitle").value.trim() || defaultSettings.bannerTitle,
    bannerText: $("#settingBannerText").value.trim() || defaultSettings.bannerText,
    primary: $("#settingPrimary").value,
    accent: $("#settingAccent").value,
    logo: $("#settingLogo").value.trim() || "☀",
    bannerImage: state.settings.bannerImage || defaultSettings.bannerImage
  };

  await saveServerData();
  applySettings();
  $("#settingsStatus").textContent = "Personalizacao aplicada.";
});

$("#settingBannerImage").addEventListener("change", (event) => {
  state.settings.bannerImage = event.target.value || defaultSettings.bannerImage;
  applySettings();
});

$("#customBannerFile").addEventListener("change", (event) => {
  if (!isOwner() || !event.target.files.length) return;
  const reader = new FileReader();
  reader.addEventListener("load", () => {
    state.settings.bannerImage = reader.result;
    $("#settingBannerImage").value = "";
    applySettings();
    $("#settingsStatus").textContent = "Banner carregado. Clique em aplicar personalizacao para salvar.";
  });
  reader.readAsDataURL(event.target.files[0]);
});

async function loadServerData() {
  const response = await fetch("/api/data", {
    headers: { Authorization: `Bearer ${state.token}` }
  });
  if (!response.ok) throw new Error("Nao foi possivel carregar os dados.");
  const data = await response.json();
  state.employees = Array.isArray(data.employees) ? data.employees : [];
  state.settings = { ...defaultSettings, ...(data.settings || {}) };
}

async function saveServerData() {
  const response = await fetch("/api/data", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${state.token}`
    },
    body: JSON.stringify({
      employees: state.employees,
      settings: state.settings
    })
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    alert(result.error || "Nao foi possivel salvar.");
  }
}

function showApp() {
  appView.classList.toggle("readonly", !canEdit());
  $("#settingsTab").hidden = !isOwner();
  $("#userRole").textContent = `${state.user.role}: ${state.user.username}`;
  applySettings();
  fillSettingsForm();
  resetEmployeeForm();
  render();
}

function render() {
  $("#yearTitle").textContent = new Date().getFullYear();
  renderSummary();
  renderMonths();
  renderEmployees();
}

function renderSummary() {
  const currentMonth = new Date().getMonth();
  const currentMonthCount = state.employees.filter((employee) => {
    return dateFromInput(employee.vacationStart).getMonth() === currentMonth;
  }).length;
  const upcoming = state.employees
    .filter((employee) => dateFromInput(employee.vacationStart) >= startOfToday())
    .sort((a, b) => dateFromInput(a.vacationStart) - dateFromInput(b.vacationStart))[0];

  $("#totalEmployees").textContent = state.employees.length;
  $("#currentMonthVacations").textContent = currentMonthCount;
  $("#nextVacation").textContent = upcoming ? formatShortDate(upcoming.vacationStart) : "--";
}

function renderMonths() {
  const grid = $("#monthGrid");
  const currentYear = new Date().getFullYear();
  const grouped = MONTHS.map((name, index) => ({
    name,
    employees: state.employees.filter((employee) => dateFromInput(employee.vacationStart).getMonth() === index)
  }));

  grid.innerHTML = grouped.map((month) => `
    <article class="month-card">
      <h4>${month.name}</h4>
      ${month.employees.length
        ? month.employees.map((employee) => vacationLine(employee)).join("")
        : `<p class="meta">Nenhuma ferias registrada para ${currentYear}.</p>`}
    </article>
  `).join("");
}

function renderEmployees() {
  const list = $("#employeeList");
  const filtered = filteredEmployees();
  if (!filtered.length) {
    list.innerHTML = `<div class="empty">Nenhum funcionario encontrado.</div>`;
    return;
  }

  list.innerHTML = filtered
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((employee) => `
      <article class="employee-card">
        <header>
          <div>
            <h4>${escapeHtml(employee.name)}</h4>
            <p class="meta">Entrou em ${formatDate(employee.hireDate)}</p>
          </div>
          <span class="pill">${MONTHS[dateFromInput(employee.vacationStart).getMonth()]}</span>
        </header>
        ${vacationLine(employee)}
        ${canEdit() ? `
          <div class="employee-actions">
            <button class="secondary" type="button" onclick="editEmployee('${employee.id}')">Editar</button>
            <button class="danger" type="button" onclick="deleteEmployee('${employee.id}')">Excluir</button>
          </div>
        ` : ""}
      </article>
    `).join("");
}

function vacationLine(employee) {
  return `
    <div class="vacation-line">
      <strong>${escapeHtml(employee.name)}</strong>
      <span>Ferias em ${formatDate(employee.vacationStart)} - volta em ${formatDate(employee.vacationEnd)}</span>
      <span class="meta">${employee.notes ? escapeHtml(employee.notes) : nextAutomaticText(employee)}</span>
    </div>
  `;
}

window.editEmployee = (id) => {
  const employee = state.employees.find((item) => item.id === id);
  if (!employee || !canEdit()) return;
  $("#employeeId").value = employee.id;
  $("#employeeName").value = employee.name;
  $("#hireDate").value = employee.hireDate;
  $("#vacationStart").value = employee.vacationStart;
  $("#vacationEnd").value = employee.vacationEnd;
  $("#notes").value = employee.notes || "";
  setTab("employees");
};

window.deleteEmployee = async (id) => {
  if (!canEdit() || !confirm("Excluir este funcionario?")) return;
  state.employees = state.employees.filter((item) => item.id !== id);
  await saveServerData();
  render();
};

function resetEmployeeForm() {
  employeeForm.reset();
  $("#employeeId").value = "";
  const automatic = automaticVacationDates($("#hireDate").value || today());
  $("#vacationStart").value = automatic.start;
  $("#vacationEnd").value = automatic.end;
}

$("#hireDate").addEventListener("change", (event) => {
  if ($("#employeeId").value) return;
  const automatic = automaticVacationDates(event.target.value);
  $("#vacationStart").value = automatic.start;
  $("#vacationEnd").value = automatic.end;
});

function automaticVacationDates(hireDate) {
  const base = dateFromInput(hireDate);
  const currentYear = new Date().getFullYear();
  const start = new Date(currentYear, base.getMonth(), 1, 12);
  const end = new Date(currentYear, base.getMonth() + 1, 1, 12);
  return { start: toInputDate(start), end: toInputDate(end) };
}

function nextAutomaticText(employee) {
  const month = MONTHS[dateFromInput(employee.hireDate).getMonth()];
  return `Padrao anual pelo mes de entrada: ${month}.`;
}

function makeEmployee(name, hireDate, month, startDay, endDay, notes) {
  const year = new Date().getFullYear();
  return {
    id: createId(),
    name,
    hireDate,
    vacationStart: toInputDate(new Date(year, month, startDay, 12)),
    vacationEnd: toInputDate(new Date(year, month, endDay, 12)),
    notes
  };
}

function setTab(tabName) {
  if (tabName === "settings" && !isOwner()) return;
  document.querySelectorAll(".tab").forEach((button) => {
    button.classList.toggle("active", button.dataset.tab === tabName);
  });
  document.querySelectorAll(".panel").forEach((panel) => {
    panel.classList.toggle("active", panel.id === `${tabName}Panel`);
  });
}

function applySettings() {
  document.documentElement.style.setProperty("--primary", state.settings.primary);
  document.documentElement.style.setProperty("--accent", state.settings.accent);
  $("#companyName").textContent = state.settings.company;
  $("#bannerTitle").textContent = state.settings.bannerTitle;
  $("#bannerText").textContent = state.settings.bannerText;
  $("#logoPreview").textContent = state.settings.logo;
  $("#banner").style.backgroundImage =
    `linear-gradient(90deg, rgba(3, 50, 29, 0.94), rgba(5, 92, 47, 0.72)), url("${state.settings.bannerImage}")`;
}

function fillSettingsForm() {
  $("#settingCompany").value = state.settings.company;
  $("#settingBannerTitle").value = state.settings.bannerTitle;
  $("#settingBannerText").value = state.settings.bannerText;
  $("#settingPrimary").value = state.settings.primary;
  $("#settingAccent").value = state.settings.accent;
  $("#settingLogo").value = state.settings.logo;
  $("#settingBannerImage").value = state.settings.bannerImage.startsWith("assets/")
    ? state.settings.bannerImage
    : "";
}

function filteredEmployees() {
  if (!state.search) return state.employees;
  return state.employees.filter((employee) => {
    const month = MONTHS[dateFromInput(employee.vacationStart).getMonth()];
    const searchable = `${employee.name} ${month} ${employee.notes || ""}`.toLowerCase();
    return searchable.includes(state.search);
  });
}

function readUser() {
  try {
    return JSON.parse(sessionStorage.getItem("ecoUser"));
  } catch {
    return null;
  }
}

function canEdit() {
  return state.user && ["owner", "manager"].includes(state.user.level);
}

function isOwner() {
  return state.user && state.user.level === "owner";
}

function formatDate(value) {
  return dateFromInput(value).toLocaleDateString("pt-BR");
}

function formatShortDate(value) {
  const date = dateFromInput(value);
  return `${date.getDate()}/${date.getMonth() + 1}`;
}

function dateFromInput(value) {
  return new Date(`${value}T12:00:00`);
}

function toInputDate(date) {
  return date.toISOString().slice(0, 10);
}

function today() {
  return toInputDate(new Date());
}

function startOfToday() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
}

function createId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  }[char]));
}
