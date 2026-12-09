const $ = (sel) => document.querySelector(sel);

/* ---------- Activity log ---------- */
const activity = $("#activity");

function logActivity(method, path, status, ms) {
  activity.querySelector(".empty")?.remove();
  const li = document.createElement("li");
  const ok = status >= 200 && status < 400;
  li.innerHTML = `
    <span class="method"></span>
    <span class="${ok ? "status-ok" : "status-bad"}"></span>
    <span class="path"></span>
    <span class="muted"></span>`;
  const [m, s, p, t] = li.children;
  m.textContent = method;
  s.textContent = status || "ERR";
  p.textContent = path;
  p.title = path;
  t.textContent = `${ms} ms`;
  activity.prepend(li);
}

$("#clear-activity").addEventListener("click", () => {
  activity.innerHTML = '<li class="empty muted">Nothing yet.</li>';
});

/* ---------- Fetch wrapper ---------- */
async function api(method, path) {
  const started = performance.now();
  let status = 0;
  try {
    const res = await fetch(path, { method, headers: { Accept: "application/json" } });
    status = res.status;
    const body = await res.json().catch(() => null);
    if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { body });
    return body;
  } finally {
    logActivity(method, path, status, Math.round(performance.now() - started));
  }
}

/* ---------- Health ---------- */
async function checkHealth() {
  const pill = $("#health");
  try {
    const res = await fetch("/openapi.json");
    if (!res.ok) throw new Error();
    pill.className = "pill pill-ok";
    pill.textContent = "API online";
  } catch {
    pill.className = "pill pill-bad";
    pill.textContent = "API offline";
  }
}

/* ---------- Lists ---------- */
const sources = {
  items: { path: "/items/", list: "#items-list", icon: (n) => "🗡️" },
  users: { path: "/users/", list: "#users-list", icon: (n) => n.charAt(0).toUpperCase() },
};

async function loadList(key) {
  const { path, list, icon } = sources[key];
  const ul = $(list);
  ul.innerHTML = '<li class="skeleton"></li><li class="skeleton"></li>';
  try {
    const data = await api("GET", path);
    ul.innerHTML = "";
    if (!data?.length) {
      ul.innerHTML = '<li class="muted">No entries.</li>';
      return;
    }
    for (const row of data) {
      const li = document.createElement("li");
      const av = document.createElement("span");
      av.className = "avatar";
      av.textContent = icon(row.name ?? "?");
      const name = document.createElement("span");
      name.textContent = row.name ?? JSON.stringify(row);
      li.append(av, name);
      ul.append(li);
    }
  } catch (err) {
    ul.innerHTML = "";
    const li = document.createElement("li");
    li.className = "err";
    li.textContent = `Couldn't load ${key}: ${err.message}`;
    ul.append(li);
  }
}

document.querySelectorAll("[data-reload]").forEach((btn) =>
  btn.addEventListener("click", () => loadList(btn.dataset.reload)),
);

/* ---------- Send notification ---------- */
const form = $("#notify-form");
const emailInput = $("#email");
const queryInput = $("#query");
const btn = $("#notify-btn");
const result = $("#notify-result");

function showResult(kind, title, detail) {
  result.hidden = false;
  result.className = `result ${kind}`;
  result.innerHTML = "<div><strong></strong><pre></pre></div>";
  result.querySelector("strong").textContent = title;
  result.querySelector("pre").textContent = detail;
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = emailInput.value.trim();
  if (!emailInput.checkValidity() || !email) {
    emailInput.setAttribute("aria-invalid", "true");
    emailInput.focus();
    showResult("bad", "Enter a valid email address.", "");
    return;
  }
  emailInput.removeAttribute("aria-invalid");

  const q = queryInput.value.trim();
  const path = `/send-notification/${encodeURIComponent(email)}${q ? `?q=${encodeURIComponent(q)}` : ""}`;

  btn.disabled = true;
  btn.classList.add("loading");
  try {
    const body = await api("POST", path);
    showResult(
      "ok",
      body?.message ?? "Sent.",
      `Background tasks queued:\n • write_log → ${q ? `"found query: ${q}"` : '"no query found"'}\n • write_notification → ${email}`,
    );
  } catch (err) {
    showResult("bad", `Request failed (${err.message})`, err.body ? JSON.stringify(err.body, null, 2) : "");
  } finally {
    btn.disabled = false;
    btn.classList.remove("loading");
  }
});

emailInput.addEventListener("input", () => emailInput.removeAttribute("aria-invalid"));

/* ---------- Init ---------- */
checkHealth();
loadList("items");
loadList("users");
