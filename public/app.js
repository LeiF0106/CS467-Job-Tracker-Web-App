// ======================================================
// STATE AND CONFIGURATION
// ======================================================

let ACCESS_TOKEN = null;

// hash routing (#/dashboard) so refresh and back/forward work with no server config
const ROUTES = {
	"#/login": { viewId: "view-login", load: null, public: true },
	"#/register": { viewId: "view-register", load: null, public: true },
	"#/dashboard": { viewId: "view-dashboard", load: loadDashboard },
	"#/applications": { viewId: "view-applications", load: loadApplications },
	"#/skills": { viewId: "view-skills", load: loadSkills },
	"#/contacts": { viewId: "view-contacts", load: loadContacts },
};

// ======================================================
// API AND ROUTING
// ======================================================

async function api(path, options = {}) {
	const headers = {
		"Content-Type": "application/json",
		...(options.headers || {})
	};
	if (ACCESS_TOKEN) {
		headers.Authorization = `Bearer ${ACCESS_TOKEN}`;
	}
	const res = await fetch(path, {
		...options,
		headers,
		credentials: "same-origin"
	});
	if (!res.ok) {
		const contentType = res.headers.get("content-type") || "";
		let errorMessage = `Request failed (${res.status})`;
		if (contentType.includes("application/json")) {
			const body = await res.json().catch(() => ({}));
			errorMessage = body.error || errorMessage;
		} else {
			const text = await res.text().catch(() => "");
			errorMessage = text || errorMessage;
		}
		throw new Error(errorMessage);
	}
	if (res.status === 204) return null;
	const contentType = res.headers.get("content-type") || "";
	if (contentType.includes("application/json")) return res.json();
	return res.text();
}

async function refreshAccessToken() {
	try {
		const res = await fetch("/refresh", {
			method: "POST",
			credentials: "same-origin"
		});
		if (!res.ok) {
			return false;
		}
		const data = await res.json();
		ACCESS_TOKEN = data.accessToken;
		return true;
	} catch (error) {
		console.error("Failed to refresh access token:", error);
		return false;
	}
}

function renderRoute() {
	if (!ROUTES[location.hash]) {
		window.location.hash = ACCESS_TOKEN ? "#/dashboard" : "#/login";
		return;
	}
	const hash = location.hash;
	const route = ROUTES[hash];
	const isLoggedIn = Boolean(ACCESS_TOKEN);
	if (!route.public && !isLoggedIn) {
		window.location.hash = "#/login";
		return;
	}
	if (route.public && isLoggedIn) {
		window.location.hash = "#/dashboard";
		return;
	}
	if (hash === "#/register") {
		resetAuthForm("login-form", "login-error");
		resetPasswordToggle(
			"toggle-password-button",
			"login-password"
		);
	}
	if (hash === "#/login") {
		resetAuthForm("register-form", "register-error");
		resetPasswordToggle(
			"toggle-register-password-button",
			"register-password"
		);
		resetPasswordToggle(
			"toggle-register-confirm-password-button",
			"register-confirm-password"
		);
	}
	const appShell = document.getElementById("app-shell");
	const isAuthPage = Boolean(route.public);
	if (appShell) appShell.hidden = isAuthPage;
	document.querySelectorAll(".view").forEach((v) => {
		v.hidden = v.id !== route.viewId;
	});
	document.querySelectorAll(".sidebar nav a").forEach((a) => {
		a.classList.toggle("active", a.getAttribute("href") === hash);
	});
	if (route.load) route.load();
}

async function reloadCurrentRoute() {
	const route = ROUTES[window.location.hash];
	if (route?.load) await route.load();
}

// ======================================================
// SHARED UTILITIES
// ======================================================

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

function getInitials(name) {
	return name
		.split(" ")
		.filter(Boolean)
		.map(part => part[0])
		.slice(0, 2)
		.join("")
		.toUpperCase();
}

function formatSkills(skills) {
	if (!Array.isArray(skills) || skills.length === 0) {
		return "—";
	}
	return skills.map((skill) => skill.name).join(", ");
}

function normalizeExternalUrl(url) {
	if (!url) return "";
	return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

function resetAuthForm(formId, errorId) {
	const form = document.getElementById(formId);
	const errorMessage = document.getElementById(errorId);
	form?.reset();
	clearError(errorMessage);
}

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

function resetPasswordToggle(buttonId, inputId) {
	const toggleButton = document.getElementById(buttonId);
	const passwordInput = document.getElementById(inputId);
	if (!toggleButton || !passwordInput) return;
	passwordInput.type = "password";
	toggleButton.classList.remove("password-visible");
	toggleButton.setAttribute("aria-pressed", "false");
	toggleButton.setAttribute("aria-label", "Show password");
}

function clearEditTarget(dialog) {
	delete dialog.dataset.editId;
}

function clearDeleteTarget(dialog, message) {
	delete dialog.dataset.deleteType;
	delete dialog.dataset.deleteId;
	delete dialog.dataset.deleteDetail;
	if (message) {
		message.textContent = "";
	}
}

function clearError(errorElement) {
	if (!errorElement) return;
	errorElement.textContent = "";
	errorElement.hidden = true;
}

function showError(errorElement, message) {
	if (!errorElement) return;
	errorElement.textContent = message;
	errorElement.hidden = false;
}

// ======================================================
// INITIALIZATION
// ======================================================

window.addEventListener("hashchange", renderRoute);

document.addEventListener("DOMContentLoaded", async () => {
	setupLoginForm();
	setupRegisterForm();
	setupLogout();
	setupActionMenus();
	setupProfileDialog();
	setupAddApplicationDialog();
	setupEditApplicationDialog();
	setupApplicationFilter();
	setupApplicationSearch();
	setupApplicationExpansion();
	setupAddSkillDialog();
	setupManageSkillsDialog();
	setupEditSkillDialog();
	setupAddContactDialog();
	setupEditContactDialog();
	setupDeleteConfirmDialog();
	await refreshAccessToken();
	if (ACCESS_TOKEN) {
		await loadUserInfo();
	}
	renderRoute();
});

// ======================================================
// AUTHENTICATION AND PROFILE
// ======================================================

async function loadUserInfo() {
	const userAvatar = document.querySelector(".user-avatar");
	const usernameElement = document.querySelector(".user-menu-username");
	const metaElement = document.querySelector(".user-menu-meta");
	try {
		const profile = await api("/api/profile");
		if (userAvatar) {
			userAvatar.textContent = getInitials(profile.username);
		}
		if (usernameElement) {
			usernameElement.textContent = profile.username;
		}
		if (metaElement) {
			metaElement.textContent = profile.created_at
				? `Joined ${profile.created_at}`
				: "";
		}
	} catch (error) {
		console.error("Failed to load user info:", error);
	}
}

async function loadProfileDialog() {
	const dialog = document.getElementById("profile-dialog");
	const form = document.getElementById("profile-form");
	if (!dialog || !form) return false;
	try {
		const profile = await api("/api/profile");
		const avatar = dialog.querySelector(".profile-avatar");
		const summaryUsername = dialog.querySelector(".profile-summary-username");
		const memberSince = dialog.querySelector(".profile-member-since");
		if (avatar) avatar.textContent = getInitials(profile.username);
		if (summaryUsername) summaryUsername.textContent = profile.username;
		if (memberSince && profile.created_at) {
			memberSince.textContent = `Member since ${profile.created_at}`;
		}
		const usernameInput = form.querySelector("#profile-username");
		if (usernameInput) usernameInput.value = profile.username || "";
		const passwordInput = form.querySelector("#profile-password");
		const confirmPasswordInput = form.querySelector("#profile-confirm-password");
		if (passwordInput) passwordInput.value = "";
		if (confirmPasswordInput) confirmPasswordInput.value = "";
		return true;
	} catch (error) {
		console.error("Failed to load profile dialog:", error);
		return false;
	}
}

function setupLoginForm() {
	const form = document.getElementById("login-form");
	const errorMessage = document.getElementById("login-error");
	if (!form || !errorMessage) return;
	setupPasswordToggle(
		"toggle-password-button",
		"login-password"
	);
	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		const formData = new FormData(form);
		const username = formData.get("username")?.trim();
		const password = formData.get("password");
		clearError(errorMessage);
		try {
			const result = await api("/login", {
				method: "POST",
				body: JSON.stringify({ username, password})
			});
			ACCESS_TOKEN = result.accessToken;
			await loadUserInfo();
			form.reset();
			resetPasswordToggle(
				"toggle-password-button",
				"login-password"
			);
			window.location.hash = "#/dashboard";
		} catch (error) {
			showError(errorMessage, error.message);
		}
	});
}

function setupRegisterForm() {
	const form = document.getElementById("register-form");
	const errorMessage = document.getElementById("register-error");
	if (!form || !errorMessage) return;
	setupPasswordToggle(
		"toggle-register-password-button",
		"register-password"
	);
	setupPasswordToggle(
		"toggle-register-confirm-password-button",
		"register-confirm-password"
	);
	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		const formData = new FormData(form);
		const username = formData.get("username")?.trim();
		const password = formData.get("password");
		const confirmPassword = formData.get("confirmPassword");
		clearError(errorMessage);
		if (password !== confirmPassword) {
			showError(errorMessage, "Passwords do not match.");
			return;
		}
		try {
			const result = await api("/register", {
				method: "POST",
				body: JSON.stringify({ username, password })
			});
			ACCESS_TOKEN = result.accessToken;
			await loadUserInfo();
			form.reset();
			resetPasswordToggle(
				"toggle-register-password-button",
				"register-password"
			);
			resetPasswordToggle(
				"toggle-register-confirm-password-button",
				"register-confirm-password"
			);
			window.location.hash = "#/dashboard";
		} catch (error) {
			showError(errorMessage, error.message);
		}
	});
}

function setupLogout() {
	const signOutButton = document.querySelector(".sign-out");
	if (!signOutButton) return;
	signOutButton.addEventListener("click", async () => {
		try {
			await api("/logout", { method: "GET" });
		} catch (error) {
			console.error("Logout request failed:", error);
		} finally {
			ACCESS_TOKEN = null;
			closeAllActionMenus();
			window.location.hash = "#/login";
		}
	});
}

function setupProfileDialog() {
	const dialog = document.querySelector("#profile-dialog");
	const form = document.querySelector("#profile-form");
	if (!dialog || !form) return;
	const closeButtons = dialog.querySelectorAll(".close-profile-dialog");
	const errorMessage = form.querySelector("#profile-error");
	closeButtons.forEach((button) => {
		button.addEventListener("click", () => {
			dialog.close();
		});
	});
	setupPasswordToggle(
		"toggle-profile-password-button",
		"profile-password"
	);
	setupPasswordToggle(
		"toggle-profile-confirm-password-button",
		"profile-confirm-password"
	);
	dialog.addEventListener("close", () => {
		clearError(errorMessage);
	});
	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		clearError(errorMessage);
		const usernameInput = form.querySelector("#profile-username");
		const passwordInput = form.querySelector("#profile-password");
		const confirmPasswordInput = form.querySelector("#profile-confirm-password");
		const username = usernameInput.value.trim();
		const password = passwordInput.value;
		const confirmPassword = confirmPasswordInput.value;
		if (!username) {
			showError(errorMessage, "Username is required.");
			usernameInput.focus();
			return;
		}
		if (password !== confirmPassword) {
			showError(errorMessage, "Passwords do not match.");
			confirmPasswordInput.focus();
			return;
		}
		const payload = { username };
		if (password.length > 0) {
			payload.password = password;
		}
		try {
			await api("/api/profile", {
				method: "PUT",
				body: JSON.stringify(payload)
			});
			passwordInput.value = "";
			confirmPasswordInput.value = "";
			await loadUserInfo();
			dialog.close();
		} catch (error) {
			console.error("Failed to update profile:", error);
			showError(errorMessage, error.message);
		}
	});
}

// ======================================================
// ACTION MENUS
// ======================================================

function createActionMenu({ ariaLabel, editClass, deleteClass }) {
	const menuContainer = document.createElement("div");
	menuContainer.className = "action-menu-container";
	const menuButton = document.createElement("button");
	menuButton.type = "button";
	menuButton.className = "action-menu-button";
	menuButton.setAttribute("aria-label", ariaLabel);
	menuButton.setAttribute("aria-expanded", "false");
	menuButton.setAttribute("aria-haspopup", "menu");
	const menuIcon = document.createElement("span");
	menuIcon.className = "action-menu-icon";
	menuIcon.setAttribute("aria-hidden", "true");
	for (let i = 0; i < 3; i++) {
		menuIcon.append(document.createElement("span"));
	}
	menuButton.append(menuIcon);
	const menu = document.createElement("div");
	menu.className = "action-menu";
	menu.setAttribute("role", "menu");
	menu.hidden = true;
	const editButton = document.createElement("button");
	editButton.type = "button";
	editButton.className = `action-menu-item ${editClass}`;
	editButton.setAttribute("role", "menuitem");
	editButton.append(el("span", "Edit"));
	const deleteButton = document.createElement("button");
	deleteButton.type = "button";
	deleteButton.className =
		`action-menu-item action-menu-delete ${deleteClass}`;
	deleteButton.setAttribute("role", "menuitem");
	deleteButton.append(el("span", "Delete"));
	menu.append(editButton, deleteButton);
	menuContainer.append(menuButton, menu);
	return menuContainer;
}

function setupActionMenus() {
	document.addEventListener("click", async (event) => {
		const menuButton = event.target.closest(".action-menu-button");
		const editApplicationButton = event.target.closest(".edit-application");
		const deleteApplicationButton = event.target.closest(".delete-application");
		const editContactButton = event.target.closest(".edit-contact");
		const deleteContactButton = event.target.closest(".delete-contact");
		const openProfileButton = event.target.closest(".open-profile");
		const manageSkillsButton = event.target.closest(".manage-skills");
		const editSkillButton = event.target.closest(".edit-skill");
		const deleteSkillButton = event.target.closest(".delete-skill");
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
			const dialog = document.getElementById("edit-application-dialog");
			if (dialog && !dialog.open) {
				dialog.dataset.editId = applicationId;
				if (await loadEditApplicationForm(applicationId)) {
					dialog.showModal();
				} else {
					clearEditTarget(dialog);
				}
			}
			return;
		}
		if (deleteApplicationButton) {
			const row = deleteApplicationButton.closest("[data-application-id]");
			const applicationId = row?.dataset.applicationId;
			const applicationCompany = row?.dataset.applicationCompany;
			closeAllActionMenus();
			const dialog = document.getElementById("delete-confirm-dialog");
			if (dialog && !dialog.open) {
				dialog.dataset.deleteType = "application";
				dialog.dataset.deleteId = applicationId;
				dialog.dataset.deleteDetail = `at "${applicationCompany}"`;
				updateDeleteConfirmMessage(dialog);
				dialog.showModal();
			}
			return;
		}
		if (editContactButton) {
			const row = editContactButton.closest("[data-contact-id]");
			const contactId = row?.dataset.contactId;
			closeAllActionMenus();
			const dialog = document.getElementById("edit-contact-dialog");
			if (dialog && !dialog.open) {
				dialog.dataset.editId = contactId;
				if (await loadEditContactForm(contactId)) {
					dialog.showModal();
				} else {
					clearEditTarget(dialog);
				}
			}
			return;
		}
		if (deleteContactButton) {
			const row = deleteContactButton.closest("[data-contact-id]");
			const contactId = row?.dataset.contactId;
			const contactName = row?.dataset.contactName;
			closeAllActionMenus();
			const dialog = document.getElementById("delete-confirm-dialog");
			if (dialog && !dialog.open) {
				dialog.dataset.deleteType = "contact";
				dialog.dataset.deleteId = contactId;
				dialog.dataset.deleteDetail = `"${contactName}"`;
				updateDeleteConfirmMessage(dialog);
				dialog.showModal();
			}
			return;
		}
		if (openProfileButton) {
			closeAllActionMenus();
			const dialog = document.querySelector("#profile-dialog");
			if (dialog && !dialog.open) {
				if (await loadProfileDialog()) {
					dialog.showModal();
				}
			}
			return;
		}
		if (manageSkillsButton) {
			closeAllActionMenus();
			const dialog = document.getElementById("manage-skills-dialog");
			if (dialog && !dialog.open) {
				await loadManageSkills();
				dialog.showModal();
			}
			return;
		}
		if (editSkillButton) {
			const row = editSkillButton.closest("[data-skill-id]");
			const skillId = row?.dataset.skillId;
			closeAllActionMenus();
			const dialog = document.getElementById("edit-skill-dialog");
			if (dialog && !dialog.open) {
				dialog.dataset.editId = skillId;
				if (await loadEditSkillForm(skillId)) {
					dialog.showModal();
				} else {
					clearEditTarget(dialog);
				}
			}
			return;
		}
		if (deleteSkillButton) {
			const row = deleteSkillButton.closest("[data-skill-id]");
			const skillId = row?.dataset.skillId;
			const skillName = row?.dataset.skillName;
			closeAllActionMenus();
			const dialog = document.getElementById("delete-confirm-dialog");
			if (dialog && !dialog.open) {
				dialog.dataset.deleteType = "skill";
				dialog.dataset.deleteId = skillId;
				dialog.dataset.deleteDetail = `"${skillName}"`;
				updateDeleteConfirmMessage(dialog);
				dialog.showModal();
			}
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

function closeAllActionMenus() {
	document.querySelectorAll(".action-menu").forEach((menu) => {
		menu.hidden = true;
	});
	document.querySelectorAll(".action-menu-button").forEach((button) => {
		button.setAttribute("aria-expanded", "false");
	});
}

// ======================================================
// APPLICATIONS
// ======================================================

async function loadDashboard() {
	await Promise.all([
		loadDashboardStats(),
		loadApplicationTable(
			"dashboard-application-table",
			{ limit: 10 }
		)
	]);
}

async function loadDashboardStats() {
	const totalCount = document.getElementById("total-count");
	const interviewCount = document.getElementById("interview-count");
	const offerCount = document.getElementById("offer-count");
	const appliedCount = document.getElementById("applied-count");
	if (!totalCount || !interviewCount || !offerCount || !appliedCount) {
		return;
	}
	try {
		const stats = await api("/api/stats");
		totalCount.textContent = stats.total;
		interviewCount.textContent = stats.interviewing;
		offerCount.textContent = stats.offers;
		appliedCount.textContent = stats.applied;
	} catch (error) {
		console.error("Failed to load dashboard stats:", error);
	}
}

async function loadApplications() {
	const activeFilterButton =
		document.querySelector(".filter-bar button.active");
	const searchInput =
		document.querySelector(".topbar input[type='search']");
	const filter = activeFilterButton?.dataset.filter || "all";
	const searchTerm = searchInput?.value.trim() || "";
	await loadApplicationTable(
		"application-table",
		{ filter, searchTerm }
	);
}

function filterApplications(jobs, filter, searchTerm = "") {
	const term = searchTerm.toLowerCase();
	return jobs.filter((job) => {
		const matchesStatus =
			filter === "all" ||
			job.status.toLowerCase() ===
			filter.toLowerCase();
		const matchesSearch =
			!term ||
			job.company.toLowerCase().includes(term) ||
			job.role.toLowerCase().includes(term) ||
			job.status?.toLowerCase().includes(term) ||
			job.date_applied?.toLowerCase().includes(term) ||
			job.notes?.toLowerCase().includes(term) ||
			getSkillSearchText(job.skills).includes(term) ||
			getContactSearchText(job.contacts).includes(term);
		return matchesStatus && matchesSearch;
	});
}

function getSkillSearchText(skills) {
	return (skills || [])
		.map((skill) => skill.name)
		.join(" ")
		.toLowerCase();
}

function getContactSearchText(contacts) {
	return (contacts || [])
		.map((contact) =>
			[
				contact.name,
				contact.title,
				contact.company,
				contact.email,
				contact.linkedin
			]
			.filter(Boolean)
			.join(" ")
		)
		.join(" ")
		.toLowerCase();
}

function createApplicationRow(job) {
	const row = el("tr");
	row.className = "application-row";
	row.dataset.applicationId = job.id;
	row.dataset.applicationCompany = job.company;
	row.append(
		el("td", job.company),
		el("td", job.role),
		el("td", job.date_applied || "—"),
		el("td", job.status),
		el("td", formatSkills(job.skills)),
		createApplicationExpandCell(job),
		createApplicationActionsCell()
	);
	return row;
}

function createApplicationExpandCell(job) {
	const cell = document.createElement("td");
	cell.className = "application-expand-cell";
	const container = document.createElement("div");
	container.className = "expand-button-container";
	const button = document.createElement("button");
	button.type = "button";
	button.className = "expand-application-button";
	button.setAttribute("aria-label", `Expand ${job.company} details`);
	button.setAttribute("aria-expanded", "false");
	const icon = document.createElement("span");
	icon.className = "expand-icon";
	icon.setAttribute("aria-hidden", "true");
	button.append(icon);
	container.append(button);
	cell.append(container);
	return cell;
}

function createApplicationActionsCell() {
	const cell = document.createElement("td");
	cell.className = "application-actions";
	const actionMenu = createActionMenu({
		ariaLabel: "Open application actions",
		editClass: "edit-application",
		deleteClass: "delete-application"
	});
	cell.append(actionMenu);
	return cell;
}

function createApplicationDetailRow(job) {
	const row = el("tr");
	row.className = "application-detail-row";
	row.hidden = true;
	row.dataset.applicationId = job.id;
	const cell = document.createElement("td");
	cell.colSpan = 7;
	const container = document.createElement("div");
	container.className = "application-details";
	const notesSection = document.createElement("div");
	notesSection.className = "application-detail-section";
	const notesLabel = document.createElement("strong");
	notesLabel.textContent = "Notes";
	const notes = document.createElement("p");
	notes.textContent = job.notes || "No notes added.";
	notesSection.append(notesLabel, notes);
	const contactSection = document.createElement("div");
	contactSection.className = "application-detail-section";
	const contactLabel = document.createElement("strong");
	contactLabel.textContent = "Contacts";
	const contactList =
	document.createElement("div");
	contactList.className = "application-contact-list";
	formatApplicationContacts(job.contacts).forEach((text) => {
		const contactItem = document.createElement("p");
		contactItem.className = "application-contact-item";
		contactItem.textContent = text;
		contactList.append(contactItem);
	});
	contactSection.append(contactLabel, contactList);
	container.append( notesSection, contactSection);
	cell.append(container);
	row.append(cell);
	return row;
}

function formatApplicationContacts(contacts) {
	if (!Array.isArray(contacts) || contacts.length === 0) {
		return ["No contact linked."];
	}
	return contacts.map((contact) =>
		[
			contact.name,
			contact.title,
			contact.company,
			contact.email
		]
			.filter(Boolean)
			.join(" · ")
	);
}

async function loadApplicationTable(
	tableBodyId, { filter = "all", searchTerm = "", limit = null } = {}
) {
	const tbody = document.getElementById(tableBodyId);
	if (!tbody) return;
	tbody.replaceChildren();
	try {
		const jobs = await api("/api/jobs");
		const filteredJobs = filterApplications(jobs, filter, searchTerm);
		const jobsToDisplay =
			limit == null
				? filteredJobs
				: filteredJobs.slice(0, limit);
		if (jobsToDisplay.length === 0) {
			const message =
				jobs.length === 0
					? "No applications yet — add your first one!"
					: "No applications found.";
			tbody.append(fullWidthRow(message));
			return;
		}
		for (const job of jobsToDisplay) {
			tbody.append(
				createApplicationRow(job),
				createApplicationDetailRow(job)
			);
		}
	} catch (err) {
		tbody.append(fullWidthRow(`Could not load applications: ${err.message}`));
	}
}

async function loadEditApplicationForm(applicationId) {
	const dialog = document.getElementById("edit-application-dialog");
	const form = document.getElementById("edit-application-form");
	if (!dialog || !form) return false;
	try {
		const job = await api(`/api/jobs/${applicationId}`);
		form.elements.company.value = job.company || "";
		form.elements.role.value = job.role || "";
		form.elements.status.value = job.status || "";
		form.elements.dateApplied.value = job.date_applied || "";
		form.elements.notes.value = job.notes || "";
		return await loadApplicationSkillOptions(dialog, job.skills);
	} catch (error) {
		console.error("Failed to load application for edit:", error);
		return false;
	}
}

async function loadApplicationSkillOptions(dialog, selectedSkills = []) {
	const container = dialog.querySelector(".skill-options");
	if (!container) return false;
	container.replaceChildren();
	try {
		const skills = await api("/api/skills");
		const selectedSkillIds = new Set(selectedSkills.map((skill) => skill.id));
		if (skills.length === 0) {
			container.append(el("p", "No skills available yet."));
			return true;
		}
		skills.forEach((skill) => {
			const skillOption = document.createElement("button");
			skillOption.type = "button";
			skillOption.className = "skill-option";
			skillOption.dataset.skillId = skill.id;
			skillOption.dataset.skillName = skill.name;
			skillOption.textContent = skill.name;
			skillOption.setAttribute("aria-pressed", String(selectedSkillIds.has(skill.id)));
			skillOption.addEventListener("click", () => {
				const isSelected = skillOption.getAttribute("aria-pressed") === "true";
				skillOption.setAttribute("aria-pressed", String(!isSelected));
			});
			container.append(skillOption);
		});
		return true;
	} catch (error) {
		console.error("Failed to load application skills:", error);
		container.append(el("p", "Unable to load skills."));
		return false;
	}
}

function getApplicationFormData(form) {
	const formData = new FormData(form);
	return {
		company: formData.get("company")?.trim(),
		role: formData.get("role")?.trim(),
		status: formData.get("status"),
		date_applied: formData.get("dateApplied"),
		notes: formData.get("notes")?.trim() || ""
	};
}

function getSelectedApplicationSkills(dialog) {
	return Array.from(
		dialog.querySelectorAll(".skill-option[aria-pressed='true']")
	).map((skillOption) => ({
		id: Number(skillOption.dataset.skillId),
		name: skillOption.dataset.skillName
	}));
}

function setupAddApplicationDialog() {
	const dialog = document.getElementById("add-application-dialog");
	const form = document.getElementById("add-application-form");
	if (!dialog || !form) return;
	const openButtons = document.querySelectorAll(".open-add-application");
	const closeButtons = dialog.querySelectorAll(".close-add-application");
	const errorMessage = dialog.querySelector("#add-application-error");
	openButtons.forEach((openButton) => {
		openButton.addEventListener("click", async () => {
			form.reset();
			clearError(errorMessage);
			dialog.showModal();
			if (!await loadApplicationSkillOptions(dialog)) {
				showError(errorMessage, "Could not load available skills.");
			}
		});
	});
	closeButtons.forEach((button) => {
		button.addEventListener("click", () => {
			dialog.close();
		});
	});
	dialog.addEventListener("close", () => {
		clearError(errorMessage);
	});
	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		clearError(errorMessage);
		const applicationData = getApplicationFormData(form);
		const selectedSkills = getSelectedApplicationSkills(dialog);
		try {
			const newApplication = await api("/api/jobs", {
				method: "POST",
				body: JSON.stringify(applicationData)
			});
			await Promise.all(
				selectedSkills.map((skill) =>
					api(
						`/api/jobs/${newApplication.id}/skills`,
						{
							method: "POST",
							body: JSON.stringify({ name: skill.name })
						}
					)
				)
			);
			form.reset();
			dialog.close();
			await reloadCurrentRoute();
		} catch (error) {
			console.error("Failed to add application:", error);
			showError(errorMessage, error.message);
		}
	});
}

function setupEditApplicationDialog() {
	const dialog = document.getElementById("edit-application-dialog");
	const form = document.getElementById("edit-application-form");
	if (!dialog || !form) return;
	const closeButtons = dialog.querySelectorAll(".close-edit-application");
	const errorMessage = dialog.querySelector("#edit-application-error");
	closeButtons.forEach((button) => {
		button.addEventListener("click", () => {
			dialog.close();
		});
	});
	dialog.addEventListener("close", () => {
		clearEditTarget(dialog);
		clearError(errorMessage);
	});
	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		clearError(errorMessage);
		const applicationId = dialog.dataset.editId;
		if (!applicationId) {
			console.error("Missing application id");
			return;
		}
		const applicationData = getApplicationFormData(form);
		try {
			await api(`/api/jobs/${applicationId}`, {
				method: "PUT",
				body: JSON.stringify(applicationData)
			});
			const selectedSkills = getSelectedApplicationSkills(dialog);
			await api(`/api/jobs/${applicationId}/skills`, {
				method: "PUT",
				body: JSON.stringify({
					skill_ids: selectedSkills.map((skill) => skill.id)
				})
			});
			dialog.close();
			await reloadCurrentRoute();
		} catch (error) {
			console.error("Failed to update application:", error);
			showError(errorMessage, error.message);
		}
	});
}

function setupApplicationFilter() {
	const filterBar = document.querySelector(".filter-bar");
	if (!filterBar) return;
	filterBar.addEventListener("click", async (event) => {
		const filterButton = event.target.closest("button[data-filter]");
		if (!filterButton) return;
		filterBar
			.querySelectorAll("button[data-filter]")
			.forEach((button) => {
				button.classList.toggle(
					"active",
					button === filterButton
				);
			});
		await loadApplications();
	});
}

function setupApplicationSearch() {
	const form = document.getElementById("search-form");
	if (!form) return;
	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		if (location.hash !== "#/applications") {
			window.location.hash = "#/applications";
			return;
		}
		await loadApplications();
	});
}

function setupApplicationExpansion() {
	document.addEventListener("click", (event) => {
		const button = event.target.closest(".expand-application-button");
		if (!button) return;
		const row = button.closest(".application-row");
		if (!row) return;
		const applicationId = row.dataset.applicationId;
		if (!applicationId) return;
		const tbody = row.closest("tbody");
		const detailRow =
			tbody?.querySelector(
				`.application-detail-row[data-application-id="${applicationId}"]`
			);
		if (!detailRow) return;
		const isExpanded = button.getAttribute("aria-expanded") === "true";
		button.setAttribute("aria-expanded", String(!isExpanded));
		button.classList.toggle("expanded", !isExpanded);
		row.classList.toggle("expanded", !isExpanded);
		detailRow.hidden = isExpanded;
	});
}

// ======================================================
// SKILLS
// ======================================================

async function loadSkills() {
	const proficiencyList = document.getElementById("skill-proficiency-list");
	const demandList = document.getElementById("skill-demand-list");
	if (!proficiencyList || !demandList) return;
	proficiencyList.replaceChildren();
	demandList.replaceChildren();
	try {
		const skills = await api("/api/skills");
		const jobs = await api("/api/jobs");
		if (skills.length === 0) {
			proficiencyList.append(
				el("p", "No skills added yet.")
			);
			demandList.append(
				el("p", "No skills added yet.")
			);
			return;
		}
		renderSkillProficiency(skills);
		renderSkillDemand(skills, jobs.length);
	} catch (err) {
		proficiencyList.append(el("p", `Could not load skills: ${err.message}`));
		demandList.append(el("p", `Could not load skills: ${err.message}`));
	}
}

function renderSkillProficiency(skills) {
	const container = document.getElementById("skill-proficiency-list");
	if (!container) return;
	for (const skill of skills) {
		const skillItem = document.createElement("div");
		skillItem.className = "skill-item";
		const skillLabel = document.createElement("div");
		skillLabel.className = "skill-label";
		const skillName = document.createElement("span");
		skillName.className = "skill-name";
		skillName.textContent = skill.name;
		const percentageText = document.createElement("span");
		percentageText.textContent = `${skill.comfort_level}%`;
		skillLabel.append(skillName, percentageText);
		const percentageBar = document.createElement("div");
		percentageBar.className = "percentage-bar";
		const percentage = document.createElement("div");
		percentage.className = "percentage";
		percentage.style.width = `${skill.comfort_level}%`;
		percentageBar.append(percentage);
		skillItem.append(skillLabel, percentageBar);
		container.append(skillItem);
	}
}

function renderSkillDemand(skills, totalApplications) {
	const container = document.getElementById("skill-demand-list");
	if (!container) return;
	for (const skill of skills) {
		const demandItem = document.createElement("div");
		demandItem.className = "demand-item";
		const skillName = document.createElement("span");
		skillName.className = "demand-skill";
		skillName.textContent = skill.name;
		const percentageBar = document.createElement("div");
		percentageBar.className = "percentage-bar";
		const percentage = document.createElement("div");
		percentage.className = "percentage demand-percentage";
		let demandPercentage = 0;
		if (totalApplications > 0) {
			demandPercentage = (skill.demand / totalApplications) * 100;
		}
		percentage.style.width = `${demandPercentage}%`;
		percentageBar.append(percentage);
		const demandCount = document.createElement("span");
		demandCount.className = "demand-count";
		const appText = skill.demand === 1 ? "app" : "apps";
		demandCount.textContent = `${skill.demand} ${appText}`;
		demandItem.append(skillName, percentageBar, demandCount);
		container.append(demandItem);
	}
}

async function loadManageSkills() {
	const container = document.getElementById("manage-skills-list");
	if (!container) return;
	container.replaceChildren();
	try {
		const skills = await api("/api/skills");
		if (skills.length === 0) {
			container.append(
				fullWidthRow("No skills available.", 3)
			);
			return;
		}
		for (const skill of skills) {
			const row = document.createElement("tr");
			row.dataset.skillId = skill.id;
			row.dataset.skillName = skill.name;
			const nameCell = document.createElement("td");
			nameCell.className = "skill-name-cell";
			nameCell.textContent = skill.name;
			const proficiencyCell = document.createElement("td");
			proficiencyCell.className = "skill-proficiency-cell";
			const wrapper = document.createElement("div");
			wrapper.className = "skill-progress-wrapper";
			const progressBar = document.createElement("div");
			progressBar.className = "percentage-bar";
			const percentage = document.createElement("div");
			percentage.className = "percentage";
			percentage.style.width = `${skill.comfort_level}%`;
			const percentageText = document.createElement("span");
			percentageText.textContent = `${skill.comfort_level}%`;
			progressBar.append(percentage);
			wrapper.append(progressBar, percentageText);
			proficiencyCell.append(wrapper);
			const actionCell = document.createElement("td");
			actionCell.className = "skill-actions-cell";
			const editButton = document.createElement("button");
			editButton.type = "button";
			editButton.className = "skill-edit-button edit-skill";
			editButton.setAttribute("aria-label", `Edit ${skill.name}`);
			editButton.textContent = "Edit";
			const deleteButton = document.createElement("button");
			deleteButton.type = "button";
			deleteButton.className = "skill-delete-button delete-skill";
			deleteButton.setAttribute("aria-label", `Delete ${skill.name}`);
			deleteButton.textContent = "Delete";
			actionCell.append(editButton, deleteButton);
			row.append(nameCell, proficiencyCell, actionCell);
			container.append(row);
		}
	} catch (error) {
		console.error("Failed to load manage skills:", error);
		container.append(
			fullWidthRow("Unable to load skills.", 3)
		);
	}
}

async function loadEditSkillForm(skillId) {
	const form = document.getElementById("edit-skill-form");
	if (!form) return false;
	try {
		const skill = await api(`/api/skills/${skillId}`);
		form.elements.name.value = skill.name || "";
		form.elements.comfortLevel.value = skill.comfort_level ?? 0;
		return true;
	} catch (error) {
		console.error("Failed to load skill for edit:", error);
		return false;
	}
}

function getSkillFormData(form) {
	const formData = new FormData(form);
	return {
		name: formData.get("name")?.trim(),
		comfort_level: Number(formData.get("comfortLevel"))
	};
}

function setupAddSkillDialog() {
	const dialog = document.getElementById("add-skill-dialog");
	const form = document.getElementById("add-skill-form");
	if (!dialog || !form) return;
	const openButtons = document.querySelectorAll(".open-add-skill");
	const closeButtons = dialog.querySelectorAll(".close-add-skill");
	const errorMessage = dialog.querySelector("#add-skill-error");
	openButtons.forEach((openButton) => {
		openButton.addEventListener("click", () => {
			form.reset();
			clearError(errorMessage);
			dialog.showModal();
		});
	});
	closeButtons.forEach((button) => {
		button.addEventListener("click", () => {
			dialog.close();
		});
	});
	dialog.addEventListener("close", () => {
		clearError(errorMessage);
	});
	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		clearError(errorMessage);
		const skillData = getSkillFormData(form);
		try {
			await api("/api/skills", {
				method: "POST",
				body: JSON.stringify(skillData)
			});
			form.reset();
			dialog.close();
			await reloadCurrentRoute();
			const addApplicationDialog = document.getElementById("add-application-dialog");
			if (addApplicationDialog?.open) {
				const selectedSkills = getSelectedApplicationSkills(addApplicationDialog);
				await loadApplicationSkillOptions(
					addApplicationDialog,
					selectedSkills
				);
			}
			const editApplicationDialog = document.getElementById("edit-application-dialog");
			if (editApplicationDialog?.open) {
				const selectedSkills = getSelectedApplicationSkills(editApplicationDialog);
				await loadApplicationSkillOptions(
					editApplicationDialog,
					selectedSkills
				);
			}
			const manageSkillsDialog = document.getElementById("manage-skills-dialog");
			if (manageSkillsDialog?.open) await loadManageSkills();
		} catch (error) {
			console.error("Failed to add skill:", error);
			showError(errorMessage, error.message);
		}
	});
}

function setupManageSkillsDialog() {
	const dialog = document.getElementById("manage-skills-dialog");
	if (!dialog) return;
	const closeButtons = dialog.querySelectorAll(".close-manage-skills");
	closeButtons.forEach((button) => {
		button.addEventListener("click", () => {
			dialog.close();
		});
	});
}

function setupEditSkillDialog() {
	const dialog = document.getElementById("edit-skill-dialog");
	const form = document.getElementById("edit-skill-form");
	if (!dialog || !form) return;
	const closeButtons = dialog.querySelectorAll(".close-edit-skill");
	const errorMessage = dialog.querySelector("#edit-skill-error");
	closeButtons.forEach((button) => {
		button.addEventListener("click", () => {
			dialog.close();
		});
	});
	dialog.addEventListener("close", () => {
		clearEditTarget(dialog);
		clearError(errorMessage);
	});
	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		clearError(errorMessage);
		const skillId = dialog.dataset.editId;
		if (!skillId) {
			console.error("Missing skill id");
			return;
		}
		const skillData = getSkillFormData(form);
		try {
			await api(`/api/skills/${skillId}`, {
				method: "PUT",
				body: JSON.stringify(skillData)
			});
			dialog.close();
			await reloadCurrentRoute();
			if (document.getElementById("manage-skills-dialog")?.open) {
				await loadManageSkills();
			}
		} catch (error) {
			console.error("Failed to update skill:", error);
			showError(errorMessage, error.message);
		}
	});
}

// ======================================================
// CONTACTS
// ======================================================


async function loadContacts() {
	const container = document.getElementById("contacts-list");
	if (!container) return;
	container.replaceChildren();
	try {
		const contacts = await api("/api/contacts");
		if (contacts.length === 0) {
			container.append(el("p", "No contacts added yet."));
			return;
		}
		for (const contact of contacts) {
			container.append(createContactCard(contact));
		}
	} catch (err) {
		container.append(el("p", `Could not load contacts: ${err.message}`));
	}
}

function createContactCard(contact) {
	const card = document.createElement("div");
	card.className = "card contact-card";
	card.dataset.contactId = contact.id;
	card.dataset.contactName = contact.name;
	const avatar = document.createElement("div");
	avatar.className = "contact-avatar";
	avatar.textContent = getInitials(contact.name);
	const details = document.createElement("div");
	details.className = "contact-details";
	const heading = document.createElement("div");
	heading.className = "contact-heading";
	const name = document.createElement("span");
	name.className = "contact-name";
	name.textContent = contact.name;
	const role = document.createElement("span");
	role.className = "contact-role";
	const roleText = [
		contact.title,
		contact.company
	].filter(Boolean).join(" · ");
	role.textContent = roleText;
	heading.append(name, role);
	const links = document.createElement("div");
	links.className = "contact-links";
	if (contact.email) {
		links.append(el("span", contact.email));
	}
	if (contact.linkedin) {
		const linkedin = document.createElement("a");
		linkedin.href = normalizeExternalUrl(contact.linkedin);
		linkedin.textContent = contact.linkedin;
		linkedin.rel = "noopener noreferrer";
		linkedin.target = "_blank";
		links.append(linkedin);
	}
	const notes = document.createElement("div");
	notes.className = "contact-notes";
	notes.textContent = contact.notes || "";
	const application = document.createElement("div");
	application.className = "contact-application";
	if (contact.job_company || contact.job_role) {
		const label = document.createElement("span");
		label.className = "contact-application-label";
		label.textContent = "Linked Application:";
		const value = document.createElement("span");
		value.className = "contact-application-value";
		value.textContent = [
			contact.job_role,
			contact.job_company
		]
			.filter(Boolean)
			.join(" · ");

		application.append(label, value);
	}
	details.append(heading, links, notes);
	if (contact.job_company || contact.job_role) {
		details.append(application);
	}
	const actionMenu = createActionMenu({
		ariaLabel: "Open contact actions",
		editClass: "edit-contact",
		deleteClass: "delete-contact"
	});
	card.append(avatar, details, actionMenu);
	return card;
}

async function loadEditContactForm(contactId) {
	const dialog = document.getElementById("edit-contact-dialog");
	const form = document.getElementById("edit-contact-form");
	if (!dialog || !form) return false;
	try {
		const contact = await api(`/api/contacts/${contactId}`);
		form.elements.name.value = contact.name || "";
		form.elements.title.value = contact.title || "";
		form.elements.company.value = contact.company || "";
		form.elements.email.value = contact.email || "";
		form.elements.linkedin.value = contact.linkedin || "";
		form.elements.notes.value = contact.notes || "";
		await loadContactJobOptions(dialog, contact.job_id);
		return true;
	} catch (error) {
		console.error("Failed to load contact for edit:",  error);
		return false;
	}
}

async function loadContactJobOptions(dialog, selectedJobId = null) {
	const select = dialog.querySelector("select[name='job_id']");
	if (!select) return;
	try {
		const jobs = await api("/api/jobs");
		select.innerHTML = `<option value="">No associated application</option>`;
		jobs.forEach((job) => {
			const option = document.createElement("option");
			option.value = job.id;
			option.textContent = `${job.company} - ${job.role} (${job.status})`;
			if (String(job.id) === String(selectedJobId)) option.selected = true;
			select.appendChild(option);
		});
	} catch (error) {
		console.error("Failed to load contact job options:", error);
	}
}

function getContactFormData(form) {
	const formData = new FormData(form);
	return {
		name: formData.get("name")?.trim(),
		title: formData.get("title")?.trim() || "",
		company: formData.get("company")?.trim() || "",
		email: formData.get("email")?.trim() || "",
		linkedin: formData.get("linkedin")?.trim() || "",
		notes: formData.get("notes")?.trim() || "",
		job_id: formData.get("job_id") || null
	};
}

function setupAddContactDialog() {
	const dialog = document.getElementById("add-contact-dialog");
	const form = document.getElementById("add-contact-form");
	if (!dialog || !form) return;
	const openButtons = document.querySelectorAll(".open-add-contact");
	const closeButtons = dialog.querySelectorAll(".close-add-contact");
	const errorMessage = dialog.querySelector("#add-contact-error");
	openButtons.forEach((openButton) => {
		openButton.addEventListener("click", async () => {
			form.reset();
			clearError(errorMessage);
			await loadContactJobOptions(dialog);
			dialog.showModal();
		});
	});
	closeButtons.forEach((button) => {
		button.addEventListener("click", () => {
			dialog.close();
		});
	});
	dialog.addEventListener("close", () => {
		clearError(errorMessage);
	});
	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		clearError(errorMessage);
		const contactData = getContactFormData(form);
		try {
			await api("/api/contacts", {
				method: "POST",
				body: JSON.stringify(contactData)
			});
			form.reset();
			dialog.close();
			await reloadCurrentRoute();
		} catch (error) {
			console.error("Failed to add contact:", error);
			showError(errorMessage, error.message);
		}
	});
}

function setupEditContactDialog() {
	const dialog = document.getElementById("edit-contact-dialog");
	const form = document.getElementById("edit-contact-form");
	if (!dialog || !form) return;
	const closeButtons = dialog.querySelectorAll(".close-edit-contact");
	const errorMessage = dialog.querySelector("#edit-contact-error");
	closeButtons.forEach((button) => {
		button.addEventListener("click", () => {
			dialog.close();
		});
	});
	dialog.addEventListener("close", () => {
		clearEditTarget(dialog);
		clearError(errorMessage);
	});
	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		clearError(errorMessage);
		const contactId = dialog.dataset.editId;
		if (!contactId) {
			console.error("Missing contact id");
			return;
		}
		const contactData = getContactFormData(form);
		try {
			await api(`/api/contacts/${contactId}`, {
				method: "PUT",
				body: JSON.stringify(contactData)
			});
			dialog.close();
			await reloadCurrentRoute();
		} catch (error) {
			console.error("Failed to update contact:", error);
			showError(errorMessage, error.message);
		}
	});
}

// ======================================================
// DELETE CONFIRMATION
// ======================================================

function updateDeleteConfirmMessage(dialog) {
	const message = dialog.querySelector("#delete-confirm-message");
	const type = dialog.dataset.deleteType;
	const detail = dialog.dataset.deleteDetail;
	if (message) {
		message.textContent = `Delete ${type} ${detail}? This cannot be undone.`;
	}
}

function setupDeleteConfirmDialog() {
	const dialog = document.getElementById("delete-confirm-dialog");
	const form = document.getElementById("delete-confirm-form");
	if (!dialog || !form) return;
	const closeButtons = dialog.querySelectorAll(".close-delete-confirm");
	const message = dialog.querySelector("#delete-confirm-message");
	const errorMessage = dialog.querySelector("#delete-confirm-error");
	closeButtons.forEach((button) => {
		button.addEventListener("click", () => {
			dialog.close();
		});
	});
	dialog.addEventListener("close", () => {
		clearDeleteTarget(dialog, message);
		clearError(errorMessage);
	});
	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		clearError(errorMessage);
		const deleteType = dialog.dataset.deleteType;
		const deleteId = dialog.dataset.deleteId;
		try {
			if (deleteType === "application") {
				await api(`/api/jobs/${deleteId}`, {
					method: "DELETE"
				});
			} else if (deleteType === "contact") {
				await api(`/api/contacts/${deleteId}`, {
					method: "DELETE"
				});
			} else if (deleteType === "skill") {
				await api(`/api/skills/${deleteId}`, {
					method: "DELETE"
				});
			} else {
				throw new Error("Unknown delete type.");
			}
			dialog.close();
			await reloadCurrentRoute();
			if (
				deleteType === "skill" &&
				document.getElementById("manage-skills-dialog")?.open
			) {
				await loadManageSkills();
			}
		} catch (error) {
			console.error("Failed to delete:", error);
			showError(errorMessage, error.message);
		}
	});
}
