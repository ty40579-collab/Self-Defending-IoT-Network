(() => {
    "use strict";

    const clock = document.getElementById("systemClock");

    function updateClock() {
        if (!clock) return;
        clock.textContent = new Intl.DateTimeFormat(undefined, {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: false
        }).format(new Date());
    }

    updateClock();
    window.setInterval(updateClock, 1000);

    const menuButton = document.getElementById("mobileMenuButton");
    const backdrop = document.getElementById("mobileBackdrop");

    function setMenuOpen(open) {
        document.body.classList.toggle("nav-open", open);
        if (menuButton) {
            menuButton.setAttribute("aria-expanded", String(open));
            menuButton.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
        }
    }

    if (menuButton) {
        menuButton.addEventListener("click", () => {
            setMenuOpen(!document.body.classList.contains("nav-open"));
        });
    }

    if (backdrop) {
        backdrop.addEventListener("click", () => setMenuOpen(false));
    }

    document.querySelectorAll(".sidebar .nav-link").forEach(link => {
        link.addEventListener("click", () => setMenuOpen(false));
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") setMenuOpen(false);
    });

    window.addEventListener("resize", () => {
        if (window.innerWidth > 760) setMenuOpen(false);
    });
})();
