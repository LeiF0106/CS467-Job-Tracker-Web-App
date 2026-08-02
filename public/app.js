let accessToken = null;
let currentUser = null;
let currentProfile = null;

let allJobs = [];
let allSkills = [];
let allContacts = [];
let currentFilter = "all";
let searchTerm = "";
let editApplicationOriginalSkills = [];

async function api(path, options = {}) {
	const headers = { "Content-Type": "application/json" };
	if (accessToken) {
		headers["Authorization"] = `Bearer ${accessToken}`;
	}
	let res = await fetch(path, { ...options, headers });
	// access tokens are short-lived, so retry once after a silent refresh
	if (res.status === 401 && accessToken) {
		const refreshed = await tryRefresh();
		if (!refreshed) {
			accessToken = null;
			currentUser = null;
			goTo("#/login");
			throw new Error("Session expired. Please sign in again.");
		}
		headers["Authorization"] = `Bearer ${accessToken}`;
		res = await fetch(path, { ...options, headers });
	}
	if (!res.ok) {
		const body = await res.json().catch(() => ({}));
		throw new Error(body.error || `Request failed (${res.status})`);
	}
	return res.status === 204 ? null : res.json();
}

async function tryRefresh() {
	try {
		const res = await fetch("/refresh", { method: "POST" });
		if (!res.ok) {
			return false;
		}
		const data = await res.json();
		accessToken = data.accessToken;
		currentUser = data.username;
		return true;
	} catch (err) {
		return false;
	}
}

// hash routing (#/dashboard) so refresh and back/forward work with no server config
const ROUTES = {
	"#/login": { viewId: "view-login", load: null, public: true },
	"#/register": { viewId: "view-register", load: null, public: true },
	"#/dashboard": { viewId: "view-dashboard", load: loadDashboard },
	"#/applications": { viewId: "view-applications", load: loadApplications },
	"#/skills": { viewId: "view-skills", load: loadSkills },
	"#/contacts": { viewId: "view-contacts", load: loadContacts },
};

function renderRoute() {
	let hash = ROUTES[location.hash] ? location.hash : "#/dashboard";
	let route = ROUTES[hash];
	// signed-out users only see the auth pages; signed-in users skip them
	if (!route.public && !accessToken) {
		hash = "#/login";
		route = ROUTES[hash];
	} else if (route.public && accessToken) {
		hash = "#/dashboard";
		route = ROUTES[hash];
	}
	if (location.hash !== hash) {
		history.replaceState(null, "", hash);
	}

	const appShell = document.getElementById("app-shell");
	const isAuthPage = route.public === true;
	if (appShell) appShell.hidden = isAuthPage;

	document.querySelectorAll(".view").forEach((v) => {
		v.hidden = v.id !== route.viewId;
	});
	document.querySelectorAll(".sidebar nav a").forEach((a) => {
		a.classList.toggle("active", a.getAttribute("href") === hash);
	});

	if (route.load) route.load();
}

function goTo(hash) {
	if (location.hash === hash) {
		renderRoute();
	} else {
		location.hash = hash;
	}
}

function refreshCurrentView() {
	const route = ROUTES[location.hash];
	if (route && route.load) route.load();
}

window.addEventListener("hashchange", renderRoute);
document.addEventListener("DOMContentLoaded", async () => {
	setupPasswordToggle(
		"toggle-password-button",
		"login-password"
	);
	setupPasswordToggle(
		"toggle-register-password-button",
		"register-password"
	);
	setupPasswordToggle(
		"toggle-register-confirm-password-button",
		"register-confirm-password"
	);
	setupPasswordToggle(
		"toggle-profile-password-button",
		"profile-password"
	);
	setupPasswordToggle(
		"toggle-profile-confirm-password-button",
		"profile-confirm-password"
	);
	setupAuthForms();
	setupAddApplicationDialog();
	setupAddSkillDialog();
	setupAddContactDialog();
	setupActionMenus();
	setupProfileDialog();
	setupEditApplicationDialog();
	setupEditContactDialog();
	setupDeleteConfirmDialog();
	setupManageSkillsDialog();
	setupEditSkillDialog();
	setupManageSkillActions();
	setupFilterBar();
	setupSearch();
	// restore the session from the refresh cookie so a page reload keeps you signed in
	await tryRefresh();
	if (accessToken) {
		await refreshUserUI();
	}
	renderRoute();
});

// textContent (not innerHTML) so user-entered data can't inject markup
function el(tag, text) {
	const node = document.createElement(tag);
	if (text != null) node.textContent = text;
	return node;
}

function fullWidthRow(message, colSpan = 6) {
	const row = el("tr");
	const cell = el("td", message);
	cell.colSpan = colSpan;
	row.append(cell);
	return row;
}

function formatDate(value) {
	if (!value) return "—";
	const date = new Date(value + "T00:00:00");
	if (Number.isNaN(date.getTime())) return value;
	return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function parseDbDate(value) {
	const date = new Date(String(value).replace(" ", "T") + "Z");
	return Number.isNaN(date.getTime()) ? null : date;
}

function initials(name) {
	const parts = String(name || "").trim().split(/\s+/);
	const first = parts[0] ? parts[0][0] : "";
	const second = parts[1] ? parts[1][0] : "";
	return (first + second).toUpperCase() || "?";
}

async function refreshUserUI() {
	try {
		currentProfile = await api("/api/profile");
		currentUser = currentProfile.username;
		const avatarText = currentProfile.username.slice(0, 2).toUpperCase();
		document.querySelectorAll(".user-avator, .profile-avatar").forEach((node) => {
			node.textContent = avatarText;
		});
		const usernameNode = document.querySelector(".user-menu-username");
		if (usernameNode) usernameNode.textContent = currentProfile.username;
		const metaNode = document.querySelector(".user-menu-meta");
		if (metaNode) {
			const joined = parseDbDate(currentProfile.created_at);
			metaNode.textContent = joined
				? `Joined ${joined.toLocaleDateString(undefined, { month: "short", year: "numeric" })}`
				: "";
		}
	} catch (err) {
		// non-fatal; the menu just keeps its placeholder text
	}
}

async function ensureSkills() {
	allSkills = await api("/api/skills");
	return allSkills;
}

// auth forms

function setupAuthForms() {
	const loginForm = document.getElementById("login-form");
	loginForm?.addEventListener("submit", async (event) => {
		event.preventDefault();
		const errorMessage = document.getElementById("login-error");
		errorMessage.hidden = true;
		errorMessage.textContent = "";
		const username = document.getElementById("login-username").value.trim();
		const password = document.getElementById("login-password").value;
		try {
			const data = await api("/login", {
				method: "POST",
				body: JSON.stringify({ username, password }),
			});
			accessToken = data.accessToken;
			currentUser = data.username;
			loginForm.reset();
			await refreshUserUI();
			goTo("#/dashboard");
		} catch (err) {
			errorMessage.textContent = err.message;
			errorMessage.hidden = false;
		}
	});

	const registerForm = document.getElementById("register-form");
	registerForm?.addEventListener("submit", async (event) => {
		event.preventDefault();
		const errorMessage = document.getElementById("register-error");
		errorMessage.hidden = true;
		errorMessage.textContent = "";
		const username = document.getElementById("register-username").value.trim();
		const password = document.getElementById("register-password").value;
		const confirmPassword = document.getElementById("register-confirm-password").value;
		if (password !== confirmPassword) {
			errorMessage.textContent = "Passwords do not match.";
			errorMessage.hidden = false;
			return;
		}
		try {
			const data = await api("/register", {
				method: "POST",
				body: JSON.stringify({ username, password }),
			});
			accessToken = data.accessToken;
			currentUser = data.username;
			registerForm.reset();
			await refreshUserUI();
			goTo("#/dashboard");
		} catch (err) {
			errorMessage.textContent = err.message;
			errorMessage.hidden = false;
		}
	});
}

async function handleSignOut() {
	try {
		await fetch("/logout");
	} catch (err) {
		// ignore network errors; we still clear the local session
	}
	accessToken = null;
	currentUser = null;
	currentProfile = null;
	allJobs = [];
	allSkills = [];
	allContacts = [];
	goTo("#/login");
}

// shared row and card builders

function buildActionMenu(editClass, deleteClass, label) {
	const container = el("div");
	container.className = "action-menu-container";
	const button = el("button");
	button.type = "button";
	button.className = "action-menu-button";
	button.setAttribute("aria-label", label);
	button.setAttribute("aria-expanded", "false");
	button.setAttribute("aria-haspopup", "menu");
	const icon = el("span");
	icon.className = "action-menu-icon";
	icon.setAttribute("aria-hidden", "true");
	icon.append(el("span"), el("span"), el("span"));
	button.append(icon);
	const menu = el("div");
	menu.className = "action-menu";
	menu.setAttribute("role", "menu");
	menu.hidden = true;
	const editItem = el("button", "Edit");
	editItem.type = "button";
	editItem.className = `action-menu-item ${editClass}`;
	editItem.setAttribute("role", "menuitem");
	const deleteItem = el("button", "Delete");
	deleteItem.type = "button";
	deleteItem.className = `action-menu-item action-menu-delete ${deleteClass}`;
	deleteItem.setAttribute("role", "menuitem");
	menu.append(editItem, deleteItem);
	container.append(button, menu);
	return container;
}

function jobRow(job) {
	const row = el("tr");
	row.dataset.applicationId = job.id;
	row.append(
		el("td", job.company),
		el("td", job.role),
		el("td", formatDate(job.date_applied)),
		el("td", job.status),
		el("td", job.skills || "—")
	);
	const actions = el("td");
	actions.className = "application-actions";
	actions.append(buildActionMenu("edit-application", "delete-application", "Open application actions"));
	row.append(actions);
	return row;
}

function contactCard(contact) {
	const card = el("div");
	card.className = "card contact-card";
	card.dataset.contactId = contact.id;

	const avatar = el("div", initials(contact.name));
	avatar.className = "contact-avatar";

	const details = el("div");
	details.className = "contact-details";

	const heading = el("div");
	heading.className = "contact-heading";
	const name = el("span", contact.name);
	name.className = "contact-name";
	heading.append(name);
	const rolePieces = [contact.title, contact.company].filter(Boolean).join(" · ");
	if (rolePieces) {
		const role = el("span", rolePieces);
		role.className = "contact-role";
		heading.append(role);
	}
	details.append(heading);

	const links = el("div");
	links.className = "contact-links";
	if (contact.email) {
		links.append(el("span", contact.email));
	}
	if (contact.linkedin) {
		const link = el("a", contact.linkedin);
		link.href = contact.linkedin.startsWith("http") ? contact.linkedin : `https://${contact.linkedin}`;
		link.target = "_blank";
		link.rel = "noopener";
		links.append(link);
	}
	if (links.childNodes.length > 0) {
		details.append(links);
	}

	if (contact.notes) {
		const notes = el("div", contact.notes);
		notes.className = "contact-notes";
		details.append(notes);
	}

	card.append(avatar, details, buildActionMenu("edit-contact", "delete-contact", "Open contact actions"));
	return card;
}

// view loaders

async function loadDashboard() {
	const tbody = document.getElementById("dashboard-application-table");
	try {
		const [stats, jobs] = await Promise.all([api("/api/stats"), api("/api/jobs")]);
		document.getElementById("total-count").textContent = stats.total;
		document.getElementById("interview-count").textContent = stats.interviewing;
		document.getElementById("offer-count").textContent = stats.offers;
		document.getElementById("applied-count").textContent = stats.applied;
		allJobs = jobs;
		tbody.replaceChildren();
		if (jobs.length === 0) {
			tbody.append(fullWidthRow("No applications yet — add your first one!"));
			return;
		}
		for (const job of jobs.slice(0, 5)) {
			tbody.append(jobRow(job));
		}
	} catch (err) {
		tbody.replaceChildren(fullWidthRow(`Could not load applications: ${err.message}`));
	}
}

async function loadApplications() {
	const tbody = document.getElementById("application-table");
	try {
		allJobs = await api("/api/jobs");
		applyJobFilters();
	} catch (err) {
		tbody.replaceChildren(fullWidthRow(`Could not load applications: ${err.message}`));
	}
}

function applyJobFilters() {
	const tbody = document.getElementById("application-table");
	let jobs = allJobs;
	if (currentFilter !== "all") {
		jobs = jobs.filter((job) => job.status.toLowerCase() === currentFilter);
	}
	if (searchTerm) {
		const term = searchTerm.toLowerCase();
		jobs = jobs.filter((job) =>
			job.company.toLowerCase().includes(term) ||
			job.role.toLowerCase().includes(term) ||
			(job.skills || "").toLowerCase().includes(term)
		);
	}
	tbody.replaceChildren();
	if (jobs.length === 0) {
		tbody.append(fullWidthRow("No applications found."));
		return;
	}
	for (const job of jobs) {
		tbody.append(jobRow(job));
	}
}

async function loadSkills() {
	const proficiencyList = document.getElementById("skill-proficiency-list");
	const demandList = document.getElementById("skill-demand-list");
	try {
		const [skills, stats] = await Promise.all([api("/api/skills"), api("/api/stats")]);
		allSkills = skills;

		proficiencyList.replaceChildren();
		if (skills.length === 0) {
			proficiencyList.append(el("p", "No skills yet — add your first one!"));
		}
		for (const skill of [...skills].sort((a, b) => b.comfort_level - a.comfort_level)) {
			const item = el("div");
			item.className = "skill-item";
			const label = el("div");
			label.className = "skill-label";
			const name = el("span", skill.name);
			name.className = "skill-name";
			label.append(name, el("span", `${skill.comfort_level}%`));
			const bar = el("div");
			bar.className = "percentage-bar";
			const fill = el("div");
			fill.className = "percentage";
			fill.style.width = `${skill.comfort_level}%`;
			bar.append(fill);
			item.append(label, bar);
			proficiencyList.append(item);
		}

		demandList.replaceChildren();
		if (skills.length === 0) {
			demandList.append(el("p", "Skills you tag on applications will show up here."));
		}
		for (const skill of skills) {
			const item = el("div");
			item.className = "demand-item";
			const name = el("span", skill.name);
			name.className = "demand-skill";
			const bar = el("div");
			bar.className = "percentage-bar";
			const fill = el("div");
			fill.className = "percentage demand-percentage";
			const percent = stats.total > 0 ? Math.round((skill.demand / stats.total) * 100) : 0;
			fill.style.width = `${percent}%`;
			bar.append(fill);
			const count = el("span", `${skill.demand} ${skill.demand === 1 ? "app" : "apps"}`);
			count.className = "demand-count";
			item.append(name, bar, count);
			demandList.append(item);
		}
	} catch (err) {
		proficiencyList.replaceChildren(el("p", `Could not load skills: ${err.message}`));
		demandList.replaceChildren();
	}
}

async function loadContacts() {
	const list = document.getElementById("contacts-list");
	try {
		allContacts = await api("/api/contacts");
		list.replaceChildren();
		if (allContacts.length === 0) {
			list.append(el("p", "No contacts yet — add your first one!"));
			return;
		}
		for (const contact of allContacts) {
			list.append(contactCard(contact));
		}
	} catch (err) {
		list.replaceChildren(el("p", `Could not load contacts: ${err.message}`));
	}
}

// filter bar and search

function setupFilterBar() {
	const filterBar = document.querySelector(".filter-bar");
	if (!filterBar) return;
	filterBar.addEventListener("click", (event) => {
		const button = event.target.closest("button[data-filter]");
		if (!button) return;
		currentFilter = button.dataset.filter;
		filterBar.querySelectorAll("button").forEach((b) => {
			b.classList.toggle("active", b === button);
		});
		applyJobFilters();
	});
}

function setupSearch() {
	const input = document.querySelector(".topbar input[type='search']");
	if (!input) return;
	input.addEventListener("input", () => {
		searchTerm = input.value.trim();
		if (location.hash !== "#/applications") {
			goTo("#/applications");
		} else {
			applyJobFilters();
		}
	});
}

// password toggle helper function
function setupPasswordToggle(buttonId, inputId) {
	const toggleButton = document.getElementById(buttonId);
	const passwordInput = document.getElementById(inputId);
	if (!toggleButton || !passwordInput) return;
	toggleButton.addEventListener("click", () => {
		const passwordIsHidden = passwordInput.type === "password";
		passwordInput.type = passwordIsHidden ? "text" : "password";
		toggleButton.classList.toggle("password-visible", passwordIsHidden);
		toggleButton.setAttribute(
			"aria-pressed",
			String(passwordIsHidden)
		);
		toggleButton.setAttribute(
			"aria-label",
			passwordIsHidden ? "Hide password" : "Show password"
		);
	});
}

// skill option buttons inside the application dialogs

function renderSkillOptions(container, selectedNames) {
	container.replaceChildren();
	for (const skill of allSkills) {
		const option = el("button", skill.name);
		option.type = "button";
		option.className = "skill-option";
		option.dataset.skillName = skill.name;
		option.setAttribute("aria-pressed", String(selectedNames.includes(skill.name)));
		container.append(option);
	}
}

function getSelectedSkillNames(container) {
	return [...container.querySelectorAll('.skill-option[aria-pressed="true"]')]
		.map((option) => option.dataset.skillName);
}

function refreshSkillOptionContainers(newSkillName) {
	document.querySelectorAll(".skill-options").forEach((container) => {
		const selected = getSelectedSkillNames(container);
		if (newSkillName && !selected.includes(newSkillName)) {
			selected.push(newSkillName);
		}
		renderSkillOptions(container, selected);
	});
}

function setupSkillOptionToggle(container) {
	container.addEventListener("click", (event) => {
		const skillOption = event.target.closest(".skill-option");
		if (!skillOption) return;
		const isSelected = skillOption.getAttribute("aria-pressed") === "true";
		skillOption.setAttribute("aria-pressed", String(!isSelected));
	});
}

// add application dialog helper function
function setupAddApplicationDialog() {
	const dialog = document.getElementById("add-application-dialog");
	const openButtons = document.querySelectorAll(".open-add-application");
	const closeButton = document.getElementById("close-add-application");
	const cancelButton = document.getElementById("cancel-add-application");
	const form = document.getElementById("add-application-form");
	const skillContainer = document.getElementById("application-skill-options");
	if (!dialog) return;
	openButtons.forEach((button) => {
		button.addEventListener("click", async () => {
			try {
				await ensureSkills();
			} catch (err) {
				allSkills = [];
			}
			renderSkillOptions(skillContainer, []);
			form?.reset();
			const errorMessage = document.getElementById("add-application-error");
			if (errorMessage) errorMessage.hidden = true;
			dialog.showModal();
		});
	});
	closeButton?.addEventListener("click", () => {
		dialog.close();
	});
	cancelButton?.addEventListener("click", () => {
		dialog.close();
	});
	setupSkillOptionToggle(skillContainer);
	form?.addEventListener("submit", async (event) => {
		event.preventDefault();
		const errorMessage = document.getElementById("add-application-error");
		errorMessage.hidden = true;
		const payload = {
			company: document.getElementById("application-company").value.trim(),
			role: document.getElementById("application-role").value.trim(),
			status: document.getElementById("application-status").value,
			date_applied: document.getElementById("application-date").value || null,
		};
		const skillNames = getSelectedSkillNames(skillContainer);
		try {
			const job = await api("/api/jobs", { method: "POST", body: JSON.stringify(payload) });
			for (const name of skillNames) {
				await api(`/api/jobs/${job.id}/skills`, { method: "POST", body: JSON.stringify({ name }) });
			}
			dialog.close();
			form.reset();
			refreshCurrentView();
		} catch (err) {
			errorMessage.textContent = err.message;
			errorMessage.hidden = false;
		}
	});
}

// add skill dialog helper funciton
function setupAddSkillDialog() {
	const dialog = document.getElementById("add-skill-dialog");
	const openButtons = document.querySelectorAll(".open-add-skill");
	const closeButton = document.getElementById("close-add-skill");
	const cancelButton = document.getElementById("cancel-add-skill");
	const form = document.getElementById("add-skill-form");
	if (!dialog) return;
	openButtons.forEach((button) => {
		button.addEventListener("click", () => {
			form?.reset();
			const errorMessage = document.getElementById("add-skill-error");
			if (errorMessage) errorMessage.hidden = true;
			dialog.showModal();
		});
	});
	closeButton?.addEventListener("click", () => {
		dialog.close();
	});
	cancelButton?.addEventListener("click", () => {
		dialog.close();
	});
	form?.addEventListener("submit", async (event) => {
		event.preventDefault();
		const errorMessage = document.getElementById("add-skill-error");
		errorMessage.hidden = true;
		const name = document.getElementById("skill-name").value.trim();
		const comfortLevel = Number(document.getElementById("skill-comfort-level").value);
		try {
			const skill = await api("/api/skills", {
				method: "POST",
				body: JSON.stringify({ name, comfort_level: comfortLevel }),
			});
			await ensureSkills();
			dialog.close();
			form.reset();
			// if an application dialog is open underneath, its skill buttons pick up the new skill
			refreshSkillOptionContainers(skill.name);
			if (location.hash === "#/skills") {
				loadSkills();
			}
		} catch (err) {
			errorMessage.textContent = err.message;
			errorMessage.hidden = false;
		}
	});
}

// add contact dialog helper function
function setupAddContactDialog() {
	const dialog = document.getElementById("add-contact-dialog");
	const openButtons = document.querySelectorAll(".open-add-contact");
	const closeButton = document.getElementById("close-add-contact");
	const cancelButton = document.getElementById("cancel-add-contact");
	const form = document.getElementById("add-contact-form");
	if (!dialog) return;
	openButtons.forEach((button) => {
		button.addEventListener("click", () => {
			form?.reset();
			const errorMessage = document.getElementById("add-contact-error");
			if (errorMessage) errorMessage.hidden = true;
			dialog.showModal();
		});
	});
	closeButton?.addEventListener("click", () => {
		dialog.close();
	});
	cancelButton?.addEventListener("click", () => {
		dialog.close();
	});
	form?.addEventListener("submit", async (event) => {
		event.preventDefault();
		const errorMessage = document.getElementById("add-contact-error");
		errorMessage.hidden = true;
		const payload = {
			name: document.getElementById("contact-name").value.trim(),
			company: document.getElementById("contact-company").value,
			title: document.getElementById("contact-role").value,
			email: document.getElementById("contact-email").value,
			linkedin: document.getElementById("contact-linkedin").value,
			notes: document.getElementById("contact-notes").value,
		};
		try {
			await api("/api/contacts", { method: "POST", body: JSON.stringify(payload) });
			dialog.close();
			form.reset();
			refreshCurrentView();
		} catch (err) {
			errorMessage.textContent = err.message;
			errorMessage.hidden = false;
		}
	});
}

// setup action menu helper function
function setupActionMenus() {
	document.addEventListener("click", (event) => {
		const menuButton = event.target.closest(".action-menu-button");
		const editApplicationButton = event.target.closest(".edit-application");
		const deleteApplicationButton = event.target.closest(".delete-application");
		const editContactButton = event.target.closest(".edit-contact");
		const deleteContactButton = event.target.closest(".delete-contact");
		const openProfileButton = event.target.closest(".open-profile");
		const manageSkillsButton = event.target.closest(".manage-skills");
		const signOutButton = event.target.closest(".sign-out");
		if (menuButton) {
			const container = menuButton.closest(".action-menu-container");
			const menu = container?.querySelector(".action-menu");
			if (!menu) return;
			const shouldOpen = menu.hidden;
			closeAllActionMenus();
			menu.hidden = !shouldOpen;
			menuButton.setAttribute("aria-expanded", String(shouldOpen));
			return;
		}
		if (editApplicationButton) {
			const row = editApplicationButton.closest("[data-application-id]");
			const applicationId = row?.dataset.applicationId;
			closeAllActionMenus();
			openEditApplicationDialog(applicationId);
			return;
		}
		if (deleteApplicationButton) {
			const row = deleteApplicationButton.closest("[data-application-id]");
			const applicationId = row?.dataset.applicationId;
			closeAllActionMenus();
			const job = allJobs.find((j) => String(j.id) === String(applicationId));
			openDeleteConfirmDialog("application", applicationId, job ? job.company : "this application");
			return;
		}
		if (editContactButton) {
			const row = editContactButton.closest("[data-contact-id]");
			const contactId = row?.dataset.contactId;
			closeAllActionMenus();
			openEditContactDialog(contactId);
			return;
		}
		if (deleteContactButton) {
			const row = deleteContactButton.closest("[data-contact-id]");
			const contactId = row?.dataset.contactId;
			closeAllActionMenus();
			const contact = allContacts.find((c) => String(c.id) === String(contactId));
			openDeleteConfirmDialog("contact", contactId, contact ? contact.name : "this contact");
			return;
		}
		if (openProfileButton) {
			closeAllActionMenus();
			openProfileDialog();
			return;
		}
		if (manageSkillsButton) {
			closeAllActionMenus();
			openManageSkillsDialog();
			return;
		}
		if (signOutButton) {
			closeAllActionMenus();
			handleSignOut();
			return;
		}
		closeAllActionMenus();
	});
	document.addEventListener("keydown", (event) => {
		if (event.key === "Escape") {
			closeAllActionMenus();
		}
	});
}

// action menu close helper function
function closeAllActionMenus() {
	document.querySelectorAll(".action-menu").forEach((menu) => {
		menu.hidden = true;
	});
	document.querySelectorAll(".action-menu-button").forEach((button) => {
		button.setAttribute("aria-expanded", "false");
	});
}

// setup profile dialog helper funtion
function setupProfileDialog() {
	const dialog = document.querySelector("#profile-dialog");
	const form = document.querySelector("#profile-form");
	const closeButtons = document.querySelectorAll(".close-profile-dialog");
	if (!dialog || !form) return;
	closeButtons.forEach((button) => {
		button.addEventListener("click", () => {
			dialog.close();
		});
	});
	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		const usernameInput = form.querySelector("#profile-username");
		const passwordInput = form.querySelector("#profile-password");
		const confirmPasswordInput = form.querySelector("#profile-confirm-password");
		const errorMessage = form.querySelector("#profile-error");
		const username = usernameInput.value.trim();
		const password = passwordInput.value;
		const confirmPassword = confirmPasswordInput.value;
		errorMessage.hidden = true;
		errorMessage.textContent = "";
		if (!username) {
			errorMessage.textContent = "Username is required.";
			errorMessage.hidden = false;
			usernameInput.focus();
			return;
		}
		if (password !== confirmPassword) {
			errorMessage.textContent = "Passwords do not match.";
			errorMessage.hidden = false;
			confirmPasswordInput.focus();
			return;
		}
		const payload = { username };
		if (password.length > 0) {
			payload.password = password;
		}
		try {
			await api("/api/profile", { method: "PUT", body: JSON.stringify(payload) });
			passwordInput.value = "";
			confirmPasswordInput.value = "";
			await refreshUserUI();
			dialog.close();
		} catch (err) {
			errorMessage.textContent = err.message;
			errorMessage.hidden = false;
		}
	});
}

async function openProfileDialog() {
	const dialog = document.querySelector("#profile-dialog");
	if (!dialog || dialog.open) return;
	try {
		currentProfile = await api("/api/profile");
	} catch (err) {
		return;
	}
	const summaryUsername = dialog.querySelector(".profile-summary-username");
	if (summaryUsername) summaryUsername.textContent = currentProfile.username;
	const memberSince = dialog.querySelector(".profile-member-since");
	if (memberSince) {
		const joined = parseDbDate(currentProfile.created_at);
		memberSince.textContent = joined
			? `Member since ${joined.toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })}`
			: "";
	}
	const avatar = dialog.querySelector(".profile-avatar");
	if (avatar) avatar.textContent = currentProfile.username.slice(0, 2).toUpperCase();
	document.getElementById("profile-username").value = currentProfile.username;
	document.getElementById("profile-password").value = "";
	document.getElementById("profile-confirm-password").value = "";
	const errorMessage = document.getElementById("profile-error");
	if (errorMessage) errorMessage.hidden = true;
	dialog.showModal();
}

// edit application dialog helper function
function setupEditApplicationDialog() {
	const dialog = document.getElementById("edit-application-dialog");
	const closeButton = document.getElementById("close-edit-application");
	const cancelButton = document.getElementById("cancel-edit-application");
	const form = document.getElementById("edit-application-form");
	const skillContainer = document.getElementById("edit-application-skill-options");
	if (!dialog) return;
	closeButton?.addEventListener("click", () => {
		dialog.close();
	});
	cancelButton?.addEventListener("click", () => {
		dialog.close();
	});
	setupSkillOptionToggle(skillContainer);
	form?.addEventListener("submit", async (event) => {
		event.preventDefault();
		const errorMessage = document.getElementById("edit-application-error");
		errorMessage.hidden = true;
		const applicationId = dialog.dataset.applicationId;
		const payload = {
			company: document.getElementById("edit-application-company").value.trim(),
			role: document.getElementById("edit-application-role").value.trim(),
			status: document.getElementById("edit-application-status").value,
			date_applied: document.getElementById("edit-application-date").value || null,
		};
		const selected = getSelectedSkillNames(skillContainer);
		try {
			await api(`/api/jobs/${applicationId}`, { method: "PUT", body: JSON.stringify(payload) });
			for (const name of selected) {
				if (!editApplicationOriginalSkills.includes(name)) {
					await api(`/api/jobs/${applicationId}/skills`, { method: "POST", body: JSON.stringify({ name }) });
				}
			}
			for (const name of editApplicationOriginalSkills) {
				if (!selected.includes(name)) {
					const skill = allSkills.find((s) => s.name === name);
					if (skill) {
						await api(`/api/jobs/${applicationId}/skills/${skill.id}`, { method: "DELETE" });
					}
				}
			}
			dialog.close();
			refreshCurrentView();
		} catch (err) {
			errorMessage.textContent = err.message;
			errorMessage.hidden = false;
		}
	});
}

async function openEditApplicationDialog(applicationId) {
	const dialog = document.getElementById("edit-application-dialog");
	if (!dialog || dialog.open) return;
	try {
		const [job] = await Promise.all([api(`/api/jobs/${applicationId}`), ensureSkills()]);
		dialog.dataset.applicationId = job.id;
		document.getElementById("edit-application-company").value = job.company;
		document.getElementById("edit-application-role").value = job.role;
		document.getElementById("edit-application-date").value = job.date_applied || "";
		document.getElementById("edit-application-status").value = job.status;
		editApplicationOriginalSkills = job.skills ? job.skills.split(", ") : [];
		renderSkillOptions(
			document.getElementById("edit-application-skill-options"),
			editApplicationOriginalSkills
		);
		const errorMessage = document.getElementById("edit-application-error");
		if (errorMessage) errorMessage.hidden = true;
		dialog.showModal();
	} catch (err) {
		// row may be stale; reload the view instead
		refreshCurrentView();
	}
}

// edit contact dialog helper function
function setupEditContactDialog() {
	const dialog = document.getElementById("edit-contact-dialog");
	const closeButton = document.getElementById("close-edit-contact");
	const cancelButton = document.getElementById("cancel-edit-contact");
	const form = document.getElementById("edit-contact-form");
	if (!dialog) return;
	closeButton?.addEventListener("click", () => {
		dialog.close();
	});
	cancelButton?.addEventListener("click", () => {
		dialog.close();
	});
	form?.addEventListener("submit", async (event) => {
		event.preventDefault();
		const errorMessage = document.getElementById("edit-contact-error");
		errorMessage.hidden = true;
		const contactId = dialog.dataset.contactId;
		const payload = {
			name: document.getElementById("edit-contact-name").value.trim(),
			company: document.getElementById("edit-contact-company").value,
			title: document.getElementById("edit-contact-role").value,
			email: document.getElementById("edit-contact-email").value,
			linkedin: document.getElementById("edit-contact-linkedin").value,
			notes: document.getElementById("edit-contact-notes").value,
		};
		try {
			await api(`/api/contacts/${contactId}`, { method: "PUT", body: JSON.stringify(payload) });
			dialog.close();
			refreshCurrentView();
		} catch (err) {
			errorMessage.textContent = err.message;
			errorMessage.hidden = false;
		}
	});
}

async function openEditContactDialog(contactId) {
	const dialog = document.getElementById("edit-contact-dialog");
	if (!dialog || dialog.open) return;
	try {
		const contact = await api(`/api/contacts/${contactId}`);
		dialog.dataset.contactId = contact.id;
		document.getElementById("edit-contact-name").value = contact.name || "";
		document.getElementById("edit-contact-company").value = contact.company || "";
		document.getElementById("edit-contact-role").value = contact.title || "";
		document.getElementById("edit-contact-email").value = contact.email || "";
		document.getElementById("edit-contact-linkedin").value = contact.linkedin || "";
		document.getElementById("edit-contact-notes").value = contact.notes || "";
		const errorMessage = document.getElementById("edit-contact-error");
		if (errorMessage) errorMessage.hidden = true;
		dialog.showModal();
	} catch (err) {
		refreshCurrentView();
	}
}

// delete confirmation dialog helper function
function setupDeleteConfirmDialog() {
	const dialog = document.getElementById("delete-confirm-dialog");
	const closeButton = document.getElementById("close-delete-confirm");
	const cancelButton = document.getElementById("cancel-delete-confirm");
	const form = document.getElementById("delete-confirm-form");
	if (!dialog) return;
	closeButton?.addEventListener("click", () => {
		dialog.close();
	});
	cancelButton?.addEventListener("click", () => {
		dialog.close();
	});
	form?.addEventListener("submit", async (event) => {
		event.preventDefault();
		const type = dialog.dataset.deleteType;
		const id = dialog.dataset.deleteId;
		const paths = {
			application: `/api/jobs/${id}`,
			contact: `/api/contacts/${id}`,
			skill: `/api/skills/${id}`,
		};
		try {
			await api(paths[type], { method: "DELETE" });
			dialog.close();
			if (type === "skill") {
				await ensureSkills();
				const manageDialog = document.getElementById("manage-skills-dialog");
				if (manageDialog?.open) {
					renderManageSkills();
				}
			}
			refreshCurrentView();
		} catch (err) {
			dialog.close();
			refreshCurrentView();
		}
	});
}

function openDeleteConfirmDialog(type, id, name) {
	const dialog = document.getElementById("delete-confirm-dialog");
	const message = document.getElementById("delete-confirm-message");
	if (!dialog || dialog.open) return;
	dialog.dataset.deleteType = type;
	dialog.dataset.deleteId = id;
	if (message) {
		message.textContent = `Delete ${type} "${name}"? This cannot be undone.`;
	}
	dialog.showModal();
}

// manage skills dialog helper function
function setupManageSkillsDialog() {
	const dialog = document.getElementById("manage-skills-dialog");
	const closeButton = document.getElementById("close-manage-skills");
	if (!dialog) return;
	closeButton?.addEventListener("click", () => {
		dialog.close();
	});
}

async function openManageSkillsDialog() {
	const dialog = document.getElementById("manage-skills-dialog");
	if (!dialog || dialog.open) return;
	try {
		await ensureSkills();
	} catch (err) {
		allSkills = [];
	}
	renderManageSkills();
	dialog.showModal();
}

function renderManageSkills() {
	const tbody = document.getElementById("manage-skills-list");
	tbody.replaceChildren();
	if (allSkills.length === 0) {
		tbody.append(fullWidthRow("No skills yet.", 3));
		return;
	}
	for (const skill of allSkills) {
		const row = el("tr");
		row.dataset.skillId = skill.id;

		const nameCell = el("td", skill.name);
		nameCell.className = "skill-name-cell";

		const proficiencyCell = el("td");
		proficiencyCell.className = "skill-proficiency-cell";
		const wrapper = el("div");
		wrapper.className = "skill-progress-wrapper";
		const bar = el("div");
		bar.className = "percentage-bar";
		const fill = el("div");
		fill.className = "percentage";
		fill.style.width = `${skill.comfort_level}%`;
		bar.append(fill);
		wrapper.append(bar, el("span", `${skill.comfort_level}%`));
		proficiencyCell.append(wrapper);

		const actionsCell = el("td");
		actionsCell.className = "skill-actions-cell";
		const editButton = el("button", "Edit");
		editButton.type = "button";
		editButton.className = "skill-edit-button edit-skill";
		editButton.setAttribute("aria-label", `Edit ${skill.name}`);
		const deleteButton = el("button", "Delete");
		deleteButton.type = "button";
		deleteButton.className = "skill-delete-button delete-skill";
		deleteButton.setAttribute("aria-label", `Delete ${skill.name}`);
		actionsCell.append(editButton, deleteButton);

		row.append(nameCell, proficiencyCell, actionsCell);
		tbody.append(row);
	}
}

// edit skill dialog helper function
function setupEditSkillDialog() {
	const dialog = document.getElementById("edit-skill-dialog");
	const closeButton = document.getElementById("close-edit-skill");
	const cancelButton = document.getElementById("cancel-edit-skill");
	const form = document.getElementById("edit-skill-form");
	if (!dialog) return;
	closeButton?.addEventListener("click", () => {
		dialog.close();
	});
	cancelButton?.addEventListener("click", () => {
		dialog.close();
	});
	form?.addEventListener("submit", async (event) => {
		event.preventDefault();
		const errorMessage = document.getElementById("edit-skill-error");
		errorMessage.hidden = true;
		const skillId = dialog.dataset.skillId;
		const payload = {
			name: document.getElementById("edit-skill-name").value.trim(),
			comfort_level: Number(document.getElementById("edit-skill-comfort-level").value),
		};
		try {
			await api(`/api/skills/${skillId}`, { method: "PUT", body: JSON.stringify(payload) });
			await ensureSkills();
			dialog.close();
			const manageDialog = document.getElementById("manage-skills-dialog");
			if (manageDialog?.open) {
				renderManageSkills();
			}
			refreshCurrentView();
		} catch (err) {
			errorMessage.textContent = err.message;
			errorMessage.hidden = false;
		}
	});
}

function openEditSkillDialog(skillId) {
	const dialog = document.getElementById("edit-skill-dialog");
	if (!dialog || dialog.open) return;
	const skill = allSkills.find((s) => String(s.id) === String(skillId));
	if (!skill) return;
	dialog.dataset.skillId = skill.id;
	document.getElementById("edit-skill-name").value = skill.name;
	document.getElementById("edit-skill-comfort-level").value = skill.comfort_level;
	const errorMessage = document.getElementById("edit-skill-error");
	if (errorMessage) errorMessage.hidden = true;
	dialog.showModal();
}

// manage skill action button helper function
function setupManageSkillActions() {
	const list = document.getElementById("manage-skills-list");
	if (!list) return;
	list.addEventListener("click", (event) => {
		const editButton = event.target.closest(".edit-skill");
		const deleteButton = event.target.closest(".delete-skill");
		const row = event.target.closest("[data-skill-id]");
		if (!row) return;
		const skillId = row.dataset.skillId;
		if (editButton) {
			openEditSkillDialog(skillId);
			return;
		}
		if (deleteButton) {
			const skill = allSkills.find((s) => String(s.id) === String(skillId));
			openDeleteConfirmDialog("skill", skillId, skill ? skill.name : "this skill");
		}
	});
}
