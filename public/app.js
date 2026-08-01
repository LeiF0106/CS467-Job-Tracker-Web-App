let ACCESS_TOKEN = null;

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
	return res.status === 204 ? null : res.json();
}

// hash routing (#/dashboard) so refresh and back/forward work with no server config
const ROUTES = {
	"#/login": { viewId: "view-login", load: null, public: true },
	"#/register": {viewId: "view-register", load: null, public: true},
	"#/dashboard": { viewId: "view-dashboard", load: loadDashboard },
	"#/applications": { viewId: "view-applications", load: loadApplications },
	"#/skills": { viewId: "view-skills", load: loadSkills },
	"#/contacts": { viewId: "view-contacts", load: loadContacts },
};

function renderRoute() {
	let hash = ROUTES[location.hash] ? location.hash : "#/login";
	const route = ROUTES[hash]
	const isLoggedIn = Boolean(ACCESS_TOKEN)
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
	const isAuthPage = route.public;
	if (appShell) appShell.hidden = isAuthPage;
	document.querySelectorAll(".view").forEach((v) => {
		v.hidden = v.id !== route.viewId;
	});
	document.querySelectorAll(".sidebar nav a").forEach((a) => {
		a.classList.toggle("active", a.getAttribute("href") === hash);
	});
	if (route.load) route.load();
}

function resetAuthForm(formId, errorId) {
	const form = document.getElementById(formId);
	const errorMessage = document.getElementById(errorId);
	form?.reset();
	if (errorMessage) {
		errorMessage.textContent = "";
		errorMessage.hidden = true;
	}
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

window.addEventListener("hashchange", renderRoute);

document.addEventListener("DOMContentLoaded", () => {
	renderRoute();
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
	setupLoginForm();
	setupRegisterForm();
	setupLogout();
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
});

// textContent (not innerHTML) so user-entered data can't inject markup
function el(tag, text) {
	const node = document.createElement(tag);
	if (text != null) node.textContent = text;
	return node;
}

async function loadDashboard() {
	const tbody = document.getElementById("dashboard-application-table");
	tbody.replaceChildren();

	try {
		const jobs = await api("/api/jobs");
		if (jobs.length === 0) {
			tbody.append(fullWidthRow("No applications yet — add your first one!"));
			return;
		}
		for (const job of jobs) {
			const row = el("tr");
			row.dataset.applicationId = job.id;
			row.dataset.applicationCompany = job.company;
			row.append(
				el("td", job.company),
				el("td", job.role),
				el("td", job.date_applied || "—"),
				el("td", job.status),
				el("td", formatSkills(job.skills))
			);
			// Action menu column
			const actionCell = document.createElement("td");
			actionCell.className = "application-actions";
			const menuContainer = document.createElement("div");
			menuContainer.className = "action-menu-container";
			const menuButton = document.createElement("button");
			menuButton.type = "button";
			menuButton.className = "action-menu-button";
			menuButton.setAttribute("aria-label", "Open application actions");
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
			editButton.className = "action-menu-item edit-application";
			editButton.setAttribute("role", "menuitem");
			editButton.append(el("span", "Edit"));
			const deleteButton = document.createElement("button");
			deleteButton.type = "button";
			deleteButton.className =
				"action-menu-item action-menu-delete delete-application";
			deleteButton.setAttribute("role", "menuitem");
			deleteButton.append(el("span", "Delete"));
			menu.append(editButton, deleteButton);
			menuContainer.append(menuButton, menu);
			actionCell.append(menuContainer);
			row.append(actionCell);
			tbody.append(row);
		}
	} catch (err) {
		tbody.append(fullWidthRow(`Could not load applications: ${err.message}`));
	}
}

async function loadApplications() {
	const tbody = document.getElementById("application-table");
	tbody.replaceChildren();

	try {
		const jobs = await api("/api/jobs");
		if (jobs.length === 0) {
			tbody.append(fullWidthRow("No applications yet — add your first one!"));
			return;
		}
		for (const job of jobs) {
			const row = el("tr");
			row.dataset.applicationId = job.id;
			row.dataset.applicationCompany = job.company;
			row.append(
				el("td", job.company),
				el("td", job.role),
				el("td", job.date_applied || "—"),
				el("td", job.status),
				el("td", formatSkills(job.skills))
			);
			// Action menu column
			const actionCell = document.createElement("td");
			actionCell.className = "application-actions";
			const menuContainer = document.createElement("div");
			menuContainer.className = "action-menu-container";
			const menuButton = document.createElement("button");
			menuButton.type = "button";
			menuButton.className = "action-menu-button";
			menuButton.setAttribute("aria-label", "Open application actions");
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
			editButton.className = "action-menu-item edit-application";
			editButton.setAttribute("role", "menuitem");
			editButton.append(el("span", "Edit"));
			const deleteButton = document.createElement("button");
			deleteButton.type = "button";
			deleteButton.className =
				"action-menu-item action-menu-delete delete-application";
			deleteButton.setAttribute("role", "menuitem");
			deleteButton.append(el("span", "Delete"));
			menu.append(editButton, deleteButton);
			menuContainer.append(menuButton, menu);
			actionCell.append(menuContainer);
			row.append(actionCell);
			tbody.append(row);
		}
	} catch (err) {
		tbody.append(fullWidthRow(`Could not load applications: ${err.message}`));
	}
}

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
				el("p", "No skills available.")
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
		container.append(el("p", "Unable to load skills."));
	}
}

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
		linkedin.href = contact.linkedin;
		linkedin.textContent = contact.linkedin;
		linkedin.target = "_blank";
		links.append(linkedin);
	}
	const notes = document.createElement("div");
	notes.className = "contact-notes";
	notes.textContent = contact.notes || "";
	details.append(heading, links, notes);
	const actionMenu = document.createElement("div");
	actionMenu.className = "action-menu-container";
	const button = document.createElement("button");
	button.type = "button";
	button.className = "action-menu-button";
	button.setAttribute("aria-label", "Open contact actions");
	button.setAttribute("aria-expanded", "false");
	button.setAttribute("aria-haspopup", "menu");
	const icon = document.createElement("span");
	icon.className = "action-menu-icon";
	icon.setAttribute("aria-hidden", "true");
	for (let i = 0; i < 3; i++) {
		icon.append(
			document.createElement("span")
		);
	}
	button.append(icon);
	const menu = document.createElement("div");
	menu.className = "action-menu";
	menu.hidden = true;
	menu.setAttribute("role", "menu");
	const edit = document.createElement("button");
	edit.type = "button";
	edit.className = "action-menu-item edit-contact";
	edit.setAttribute("role", "menuitem");
	edit.append(el("span", "Edit"));
	const del = document.createElement("button");
	del.type = "button";
	del.className = "action-menu-item action-menu-delete delete-contact";
	del.setAttribute("role", "menuitem");
	del.append(el("span", "Delete"));
	menu.append(edit, del);
	actionMenu.append(button, menu);
	card.append(avatar, details, actionMenu);
	return card;
}

async function loadEditApplicationForm(applicationId) {
	const dialog = document.getElementById("edit-application-dialog");
	const form = document.getElementById("edit-application-form");
	if (!form) return;
	try {
		const job = await api(`/api/jobs/${applicationId}`);
		form.elements.company.value = job.company || "";
		form.elements.role.value = job.role || "";
		form.elements.status.value = job.status || "";
		form.elements.dateApplied.value = job.date_applied || "";
		// Decide later whether we will use notes in the UI
		//form.elements.notes.value = job.notes || "";
		await loadApplicationSkillOptions(dialog, job.skills);
	} catch (error) {
		console.error("Failed to load application for edit:", error);
	}
}

async function loadEditSkillForm(skillId) {
	const form = document.getElementById("edit-skill-form");
	if (!form) return;
	try {
		const skill = await api(`/api/skills/${skillId}`);
		form.elements.name.value = skill.name || "";
		form.elements.comfortLevel.value = skill.comfort_level ?? 0;
	} catch (error) {
		console.error("Failed to load skill for edit:", error);
	}
}

async function loadEditContactForm(contactId) {
	const form = document.getElementById("edit-contact-form");
	if (!form) return;
	try {
		const contact = await api(`/api/contacts/${contactId}`);
		form.elements.name.value = contact.name || "";
		form.elements.title.value = contact.title || "";
		form.elements.company.value = contact.company || "";
		form.elements.email.value = contact.email || "";
		form.elements.linkedin.value = contact.linkedin || "";
		form.elements.notes.value = contact.notes || "";
	} catch (error) {
		console.error("Failed to load contact for edit:",  error);
	}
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

function fullWidthRow(message) {
	const row = el("tr");
	const cell = el("td", message);
	cell.colSpan = 5;
	row.append(cell);
	return row;
}

function formatSkills(skills) {
	if (!Array.isArray(skills) || skills.length === 0) {
		return "—";
	}
	return skills.map((skill) => skill.name).join(", ");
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

function setupLoginForm() {
	const form = document.getElementById("login-form");
	const errorMessage = document.getElementById("login-error");
	if (!form || !errorMessage) return;
	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		const formData = new FormData(form);
		const username = formData.get("username")?.trim();
		const password = formData.get("password");
		errorMessage.textContent = "";
		errorMessage.hidden = true;
		try {
			const result = await api("/login", {
				method: "POST",
				body: JSON.stringify({ username, password})
			});
			ACCESS_TOKEN = result.accessToken;
			form.reset();
			window.location.hash = "#/dashboard";
		} catch (error) {
			errorMessage.textContent = error.message;
			errorMessage.hidden = false;
		}
	});
}

function setupRegisterForm() {
	const form = document.getElementById("register-form");
	const errorMessage = document.getElementById("register-error");
	if (!form || !errorMessage) return;
	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		const formData = new FormData(form);
		const username = formData.get("username")?.trim();
		const password = formData.get("password");
		const confirmPassword = formData.get("confirmPassword");
		errorMessage.textContent = "";
		errorMessage.hidden = true;
		if (password !== confirmPassword) {
			errorMessage.textContent = "Passwords do not match.";
			errorMessage.hidden = false;
			return;
		}
		try {
			const result = await api("/register", {
				method: "POST",
				body: JSON.stringify({ username, password })
			});
			ACCESS_TOKEN = result.accessToken;
			form.reset();
			window.location.hash = "#/dashboard";
		} catch (error) {
			errorMessage.textContent = error.message;
			errorMessage.hidden = false;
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

function setupAddApplicationDialog() {
	const dialog = document.getElementById("add-application-dialog");
	const form = document.getElementById("add-application-form");
	const openButtons = document.querySelectorAll(".open-add-application");
	const closeButton = document.getElementById("close-add-application");
	const cancelButton = document.getElementById("cancel-add-application");
	if (!dialog || !form) return;
	openButtons.forEach((openButton) => {
		openButton.addEventListener("click", async () => {
			form.reset();
			dialog.showModal();
			await loadApplicationSkillOptions(dialog);
		});
	});
	closeButton?.addEventListener("click", () => {
		dialog.close();
	});
	cancelButton?.addEventListener("click", () => {
		dialog.close();
	});
	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		const formData = new FormData(form);
		const applicationData = {
			company: formData.get("company")?.trim(),
			role: formData.get("role")?.trim(),
			status: formData.get("status"),
			date_applied: formData.get("dateApplied"),
			notes: formData.get("notes")?.trim() || ""
		};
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
			if (window.location.hash === "#/dashboard") {
				await loadDashboard();
			} else if (
				window.location.hash === "#/applications"
			) {
				await loadApplications();
			}
		} catch (error) {
			console.error("Failed to add application:", error);
		}
	});
}

async function loadApplicationSkillOptions(dialog, selectedSkills = []) {
	const container = dialog.querySelector("#application-skill-options");
	if (!container) return;
	container.replaceChildren();
	try {
		const skills = await api("/api/skills");
		const selectedSkillIds = new Set(selectedSkills.map((skill) => skill.id));
		if (skills.length === 0) {
			container.append(el("p", "No skills available yet."));
			return;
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
	} catch (error) {
		console.error("Failed to load application skills:", error);
		container.append(el("p", "Unable to load skills."));
	}
}

function getSelectedApplicationSkills(dialog) {
	return Array.from(
		dialog.querySelectorAll(".skill-option[aria-pressed='true']")
	).map((skillOption) => ({
		id: Number(skillOption.dataset.skillId),
		name: skillOption.dataset.skillName
	}));
}

function setupAddSkillDialog() {
	const dialog = document.getElementById("add-skill-dialog");
	const form = document.getElementById("add-skill-form");
	const openButtons = document.querySelectorAll(".open-add-skill");
	const closeButton = document.getElementById("close-add-skill");
	const cancelButton = document.getElementById("cancel-add-skill");
	if (!dialog || !form) return;
	openButtons.forEach((openButton) => {
		openButton.addEventListener("click", () => {
			form.reset();
			dialog.showModal();
		});
	});
	closeButton?.addEventListener("click", () => {
		dialog.close();
	});
	cancelButton?.addEventListener("click", () => {
		dialog.close();
	});
	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		const formData = new FormData(form);
		const skillData = {
			name: formData.get("name")?.trim(),
			comfort_level: Number(
				formData.get("comfortLevel")
			)
		};
		try {
			await api("/api/skills", {
				method: "POST",
				body: JSON.stringify(skillData)
			});
			form.reset();
			dialog.close();
			if (window.location.hash === "#/skills") {
				await loadSkills();
			}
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
		} catch (error) {
			console.error("Failed to add skill:", error);
		}
	});
}

function setupAddContactDialog() {
	const dialog = document.getElementById("add-contact-dialog");
	const form = document.getElementById("add-contact-form");
	const openButtons = document.querySelectorAll(".open-add-contact");
	const closeButton = document.getElementById("close-add-contact");
	const cancelButton = document.getElementById("cancel-add-contact");
	if (!dialog || !form) return;
	openButtons.forEach((openButton) => {
		openButton.addEventListener("click", () => {
			form.reset();
			dialog.showModal();
		});
	});
	closeButton?.addEventListener("click", () => {
		dialog.close();
	});
	cancelButton?.addEventListener("click", () => {
		dialog.close();
	});
	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		const formData = new FormData(form);
		const contactData = {
			name: formData.get("name")?.trim(),
			title: formData.get("title")?.trim() || "",
			company: formData.get("company")?.trim() || "",
			email: formData.get("email")?.trim() || "",
			linkedin: formData.get("linkedin")?.trim() || "",
			notes: formData.get("notes")?.trim() || ""
		};
		try {
			await api("/api/contacts", {
				method: "POST",
				body: JSON.stringify(contactData)
			});
			form.reset();
			dialog.close();
			if (window.location.hash === "#/contacts") {
				await loadContacts();
			}
		} catch (error) {
			console.error("Failed to add contact:", error);
		}
	});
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
				await loadEditApplicationForm(applicationId);
				dialog.showModal();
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
				await loadEditContactForm(contactId);
				dialog.showModal();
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
			// Temporary preview
			const dialog = document.querySelector("#profile-dialog");
			if (dialog && !dialog.open) dialog.showModal();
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
				await loadEditSkillForm(skillId);
				dialog.showModal();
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

function updateDeleteConfirmMessage(dialog) {
	const message = document.getElementById("delete-confirm-message");
	const type = dialog.dataset.deleteType;
	const detail = dialog.dataset.deleteDetail;
	if (message) {
		message.textContent = `Delete ${type} ${detail}? This cannot be undone.`;
	}
}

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
	form.addEventListener("submit", (event) => {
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
		// Temporary preview
		console.log("Save profile:", {
			username,
			changePassword: password.length > 0
		});
		// Later:
		// await updateProfile({
		//     username,
		//     password: password || undefined
		// });
		dialog.close();
	});
}

function setupEditApplicationDialog() {
	const dialog = document.getElementById("edit-application-dialog");
	const closeButton = document.getElementById("close-edit-application");
	const cancelButton = document.getElementById("cancel-edit-application");
	const form = document.getElementById("edit-application-form");
	if (!dialog || !form) return;
	closeButton?.addEventListener("click", () => {
		clearEditTarget(dialog);
		dialog.close();
	});
	cancelButton?.addEventListener("click", () => {
		clearEditTarget(dialog);
		dialog.close();
	});
	form?.addEventListener("submit", async (event) => {
		event.preventDefault();
		const applicationId = dialog.dataset.editId;
		if (!applicationId) {
			console.error("Missing application id");
			return;
		}
		const formData = new FormData(form);
		const applicationData = {
			company: formData.get("company")?.trim(),
			role: formData.get("role")?.trim(),
			status: formData.get("status"),
			date_applied: formData.get("dateApplied"),
			notes: formData.get("notes")?.trim() || ""
		};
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
			clearEditTarget(dialog);
			dialog.close();
			if (window.location.hash === "#/dashboard") {
				await loadDashboard();
			} else if (
				window.location.hash === "#/applications"
			) {
				await loadApplications();
			}
		} catch (error) {
			console.error("Failed to update application:", error);
		}
	});
}

function setupEditContactDialog() {
	const dialog = document.getElementById("edit-contact-dialog");
	const closeButton = document.getElementById("close-edit-contact");
	const cancelButton = document.getElementById("cancel-edit-contact");
	const form = document.getElementById("edit-contact-form");
	if (!dialog) return;
	closeButton?.addEventListener("click", () => {
		clearEditTarget(dialog);
		dialog.close();
	});
	cancelButton?.addEventListener("click", () => {
		clearEditTarget(dialog);
		dialog.close();
	});
	form?.addEventListener("submit", async (event) => {
		event.preventDefault();
		const contactId = dialog.dataset.editId;
		if (!contactId) {
			console.error("Missing contact id");
			return;
		}
		const formData = new FormData(form);
		const contactData = {
			name: formData.get("name")?.trim(),
			title: formData.get("title")?.trim() || "",
			company: formData.get("company")?.trim() || "",
			email: formData.get("email")?.trim() || "",
			linkedin: formData.get("linkedin")?.trim() || "",
			notes: formData.get("notes")?.trim() || ""
		};
		try {
			await api(`/api/contacts/${contactId}`, {
				method: "PUT",
				body: JSON.stringify(contactData)
			});
			clearEditTarget(dialog);
			dialog.close();
			if (window.location.hash === "#/contacts") {
				await loadContacts();
			}
		} catch (error) {
			console.error("Failed to update contact:", error);
		}
	});
}

function clearEditTarget(dialog) {
	delete dialog.dataset.editId;
}

function setupDeleteConfirmDialog() {
	const dialog = document.getElementById("delete-confirm-dialog");
	const message = document.getElementById("delete-confirm-message");
	const closeButton = document.getElementById("close-delete-confirm");
	const cancelButton = document.getElementById("cancel-delete-confirm");
	const form = document.getElementById("delete-confirm-form");
	if (!dialog) return;
	closeButton?.addEventListener("click", () => {
		clearDeleteTarget(dialog, message);
		dialog.close();
	});
	cancelButton?.addEventListener("click", () => {
		clearDeleteTarget(dialog, message);
		dialog.close();
	});
	form?.addEventListener("submit", async (event) => {
		event.preventDefault();
		const deleteType = dialog.dataset.deleteType;
		const deleteId = dialog.dataset.deleteId;
		try {
			if (deleteType === "application") {
				await api(`/api/jobs/${deleteId}`, {
					method: "DELETE"
				});
				if (window.location.hash === "#/dashboard") {
					await loadDashboard();
				} else if (
					window.location.hash === "#/applications"
				) {
					await loadApplications();
				}
			}
			if (deleteType === "contact") {
				await api(`/api/contacts/${deleteId}`, {
					method: "DELETE"
				});
				if (window.location.hash === "#/contacts") {
					await loadContacts();
				}
			}
			if (deleteType === "skill") {
				await api(`/api/skills/${deleteId}`, {
					method: "DELETE"
				});
				if (window.location.hash === "#/skills") {
					await loadSkills();
				}
				if (document.getElementById("manage-skills-dialog")?.open) {
					await loadManageSkills();
				}
			}
			clearDeleteTarget(dialog, message);
			dialog.close();
		} catch (error) {
			console.error("Failed to delete:", error);
		}
	});
}

function clearDeleteTarget(dialog, message) {
	delete dialog.dataset.deleteType;
	delete dialog.dataset.deleteId;
	delete dialog.dataset.deleteDetail;
	if (message) {
		message.textContent = "";
	}
}

function setupManageSkillsDialog() {
	const dialog = document.getElementById("manage-skills-dialog");
	const closeButton = document.getElementById("close-manage-skills");
	if (!dialog) return;
	closeButton?.addEventListener("click", () => {
		dialog.close();
	});
}

function setupEditSkillDialog() {
	const dialog = document.getElementById("edit-skill-dialog");
	const closeButton = document.getElementById("close-edit-skill");
	const cancelButton = document.getElementById("cancel-edit-skill");
	const form = document.getElementById("edit-skill-form");
	if (!dialog) return;
	closeButton?.addEventListener("click", () => {
		clearEditTarget(dialog);
		dialog.close();
	});
	cancelButton?.addEventListener("click", () => {
		clearEditTarget(dialog);
		dialog.close();
	});
	form?.addEventListener("submit", async (event) => {
		event.preventDefault();
		const skillId = dialog.dataset.editId;
		if (!skillId) {
			console.error("Missing skill id");
			return;
		}
		const formData = new FormData(form);
		const skillData = {
			name: formData.get("name")?.trim(),
			comfort_level: Number(
				formData.get("comfortLevel")
			)
		};
		try {
			await api(`/api/skills/${skillId}`, {
				method: "PUT",
				body: JSON.stringify(skillData)
			});
			clearEditTarget(dialog);
			dialog.close();
			if (window.location.hash === "#/skills") {
				await loadSkills();
			}
			if (document.getElementById("manage-skills-dialog")?.open) {
				await loadManageSkills();
			}
		} catch (error) {
			console.error("Failed to update skill:", error);
		}
	});
}

function setupManageSkillActions() {
	const editButtons = document.querySelectorAll(".edit-skill");
	const deleteButtons = document.querySelectorAll(".delete-skill");
	editButtons.forEach((button) => {
		button.addEventListener("click", () => {
			// Temporary preview
			const row = button.closest("[data-skill-id]");
			const skillId = row?.dataset.skillId;
			console.log("Edit skill:", skillId);
			const dialog = document.getElementById("edit-skill-dialog");
			if (dialog && !dialog.open) {
				dialog.dataset.skillId = skillId;
				dialog.showModal();
			}
		});
	});
	deleteButtons.forEach((button) => {
		button.addEventListener("click", () => {
			// Temporary preview
			const row = button.closest("[data-skill-id]");
			const skillId = row?.dataset.skillId;
			console.log("Delete skill:", skillId);
			const dialog = document.getElementById("delete-confirm-dialog");
			if (dialog && !dialog.open) {
				dialog.dataset.skillId = skillId;
				dialog.showModal();
			}
		});
	});
}
