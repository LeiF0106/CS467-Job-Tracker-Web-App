async function api(path, options = {}) {
	const res = await fetch(path, {
		headers: { "Content-Type": "application/json" },
		...options,
	});
	if (!res.ok) {
		const body = await res.json().catch(() => ({}));
		throw new Error(body.error || `Request failed (${res.status})`);
	}
	return res.status === 204 ? null : res.json();
}

// hash routing (#/dashboard) so refresh and back/forward work with no server config
const ROUTES = {
	// temporary routes to review the login & register page ////////////
	"#/login": { viewId: "view-login", load: null, public: true },
	"#/register": {viewId: "view-register", load: null, public: true},
	// temporary code end here /////////////////////////////////////////
	"#/dashboard": { viewId: "view-dashboard", load: loadDashboard },
	"#/applications": { viewId: "view-applications", load: null },
	"#/skills": { viewId: "view-skills", load: null },
	"#/contacts": { viewId: "view-contacts", load: null },
};

function renderRoute() {
	// temporary code for review the login & register pages
	const hash = ROUTES[location.hash] ? location.hash : "#/login";
	const appShell = document.getElementById("app-shell");
	const isAuthPage = hash === "#/login" || hash === "#/register";
	if (appShell) appShell.hidden = isAuthPage;
	// temporary code end here ////////////////////////////
	//const hash = ROUTES[location.hash] ? location.hash : "#/content";
	const route = ROUTES[hash];

	document.querySelectorAll(".view").forEach((v) => {
		v.hidden = v.id !== route.viewId;
	});
	document.querySelectorAll(".sidebar nav a").forEach((a) => {
		a.classList.toggle("active", a.getAttribute("href") === hash);
	});

	if (route.load) route.load();
}

window.addEventListener("hashchange", renderRoute);
// code below comment out to allow adding new handlers for review new pages ///
// will be cleaned when integrating backend ///////////////////////////////////
//document.addEventListener("DOMContentLoaded", renderRoute);
// this is the new code to allow review new pages /////////////////////////////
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
	setupAddApplicationDialog();
	setupAddSkillDialog();
	setupAddContactDialog();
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
			row.append(
				el("td", job.company),
				el("td", job.role),
				el("td", job.date_applied || "—"),
				el("td", job.status),
				el("td", job.skills || "—")
			);
			tbody.append(row);
		}
	} catch (err) {
		tbody.append(fullWidthRow(`Could not load applications: ${err.message}`));
	}
}

function fullWidthRow(message) {
	const row = el("tr");
	const cell = el("td", message);
	cell.colSpan = 5;
	row.append(cell);
	return row;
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

// add application dialog helper function
function setupAddApplicationDialog() {
	const dialog = document.getElementById("add-application-dialog");
	const openButtons = document.querySelectorAll(".open-add-application");
	const closeButton = document.getElementById("close-add-application");
	const cancelButton = document.getElementById("cancel-add-application");
	if (!dialog) return;
	openButtons.forEach((button) => {
		button.addEventListener("click", () => {
			dialog.showModal();
		});
	});
	closeButton?.addEventListener("click", () => {
		dialog.close();
	});
	cancelButton?.addEventListener("click", () => {
		dialog.close();
	});
	// temparory code to prevent form submission ///////////////////
	// remove after connect with backend ///////////////////////////
	const form = document.getElementById("add-application-form");
	form?.addEventListener("submit", (event) => {
		event.preventDefault();
	});
	// temparory code end here /////////////////////////////////////
	const skillOptions = dialog.querySelectorAll(".skill-option");
	skillOptions.forEach((skillOption) => {
		skillOption.addEventListener("click", () => {
			const isSelected = skillOption.getAttribute("aria-pressed") === "true";
			skillOption.setAttribute("aria-pressed", String(!isSelected));
		});
	});
}

// add skill dialog helper funciton
function setupAddSkillDialog() {
	const dialog = document.getElementById("add-skill-dialog");
	const openButtons = document.querySelectorAll(".open-add-skill");
	const closeButton = document.getElementById("close-add-skill");
	const cancelButton = document.getElementById("cancel-add-skill");
	if (!dialog) return;
	openButtons.forEach((button) => {
		button.addEventListener("click", () => {
		dialog.showModal();
		});
	});
	closeButton?.addEventListener("click", () => {
		dialog.close();
	});
	cancelButton?.addEventListener("click", () => {
		dialog.close();
	});
	// temparory code to prevent form submission ///////////////////
	// remove after connect with backend ///////////////////////////
	const form = document.getElementById("add-skill-form");
	form?.addEventListener("submit", (event) => {
		event.preventDefault();
	});
	// temparory code end here /////////////////////////////////////
}

// add contact dialog helper function
function setupAddContactDialog() {
	const dialog = document.getElementById("add-contact-dialog");
	const openButtons = document.querySelectorAll(".open-add-contact");
	const closeButton = document.getElementById("close-add-contact");
	const cancelButton = document.getElementById("cancel-add-contact");
	if (!dialog) return;
	openButtons.forEach((button) => {
		button.addEventListener("click", () => {
			dialog.showModal();
		});
	});
	closeButton?.addEventListener("click", () => {
		dialog.close();
	});
	cancelButton?.addEventListener("click", () => {
		dialog.close();
	});
	// temparory code to prevent form submission ///////////////////
	// remove after connect with backend ///////////////////////////
	const form = document.getElementById("add-contact-form");
	form?.addEventListener("submit", (event) => {
		event.preventDefault();
	});
	// temparory code end here /////////////////////////////////////
}
