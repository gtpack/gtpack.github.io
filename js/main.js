/* ===== Site config: edit once, updates every page ===== */
const SITE = {
  name: "Garrett",                  // <- replace with your name
  tagline: "Data strategy, analytics & data engineering",
  email: "hello@example.com",        // <- replace
  linkedin: "https://www.linkedin.com/in/garrettftaylor", // <- replace
  bookingUrl: "#",                   // <- Calendly or similar
  nav: [
    ["index.html", "Home"], ["services.html", "Services"],
    ["case-studies.html", "Case studies"], ["about.html", "About"]
  ]
};

const current = document.body.dataset.page;

const header = `
<a class="skip" href="#main">Skip to content</a>
<header class="site-header"><div class="container nav">
  <a class="brand" href="index.html"><span class="brand-mark" aria-hidden="true"></span>${SITE.name}</a>
  <button class="menu-btn" aria-expanded="false" aria-controls="nav-links">Menu</button>
  <ul class="nav-links" id="nav-links">
    ${SITE.nav.map(([href, label]) =>
      `<li><a href="${href}" ${href.startsWith(current) ? 'aria-current="page"' : ""}>${label}</a></li>`).join("")}
    <li><a class="btn" href="contact.html">Book a call</a></li>
  </ul>
</div></header>`;

const footer = `
<footer class="site-footer"><div class="container footer-grid">
  <div><strong>${SITE.name}</strong><br>${SITE.tagline}</div>
  <ul>
    ${SITE.nav.map(([h, l]) => `<li><a href="${h}">${l}</a></li>`).join("")}
    <li><a href="contact.html">Contact</a></li>
    <li><a href="${SITE.linkedin}" rel="noopener">LinkedIn</a></li>
  </ul>
  <div>&copy; ${new Date().getFullYear()} ${SITE.name}</div>
</div></footer>`;

document.body.insertAdjacentHTML("afterbegin", header);
document.body.insertAdjacentHTML("beforeend", footer);

// Fill any [data-site="name|email|booking"] placeholders
document.querySelectorAll("[data-site]").forEach(el => {
  const v = { name: SITE.name, email: SITE.email, booking: SITE.bookingUrl }[el.dataset.site];
  if (el.tagName === "A") el.href = el.dataset.site === "email" ? `mailto:${v}` : v;
  if (!el.children.length && el.dataset.site !== "booking") el.textContent = v;
});

// Mobile menu
const btn = document.querySelector(".menu-btn"), links = document.getElementById("nav-links");
btn.addEventListener("click", () => {
  const open = links.classList.toggle("open");
  btn.setAttribute("aria-expanded", open);
});
