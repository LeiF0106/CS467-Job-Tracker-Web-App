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
	"#/dashboard": { viewId: "view-dashboard", load: loadDashboard },
	"#/applications": { viewId: "view-applications", load: null },
	"#/skills": { viewId: "view-skills", load: null },
	"#/contacts": { viewId: "view-contacts", load: null },
};

function renderRoute() {
	const hash = ROUTES[location.hash] ? location.hash : "#/content";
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
document.addEventListener("DOMContentLoaded", renderRoute);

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
