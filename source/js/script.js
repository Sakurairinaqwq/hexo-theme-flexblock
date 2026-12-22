window.addEventListener("DOMContentLoaded", function() {
  const html = document.documentElement;
  const navBtn = document.querySelector(".navbar-btn");
  const navList = document.querySelector(".navbar-list");
  const backToTopFixed = document.querySelector(".back-to-top-fixed");

  const setTheme = (theme) => {
    html.classList.remove("theme-light", "theme-dark");
    if (theme) html.classList.add(theme);

    try {
      window.localStorage.setItem("theme", theme);
    } catch (error) {
      // Keep the current page usable even when the preference cannot be saved.
    }
  };

  [
    ["#theme-light", "theme-light"],
    ["#theme-dark", "theme-dark"],
    ["#theme-auto", ""]
  ].forEach(([selector, theme]) => {
    const button = document.querySelector(selector);
    if (button) button.addEventListener("click", () => setTheme(theme));
  });

  if (navBtn && navList) {
    const isMobileViewport = () => typeof window.matchMedia === "function"
      ? window.matchMedia("(max-width: 767px)").matches
      : window.innerWidth <= 767;

    const setMobileNavOpen = (isOpen) => {
      const shouldOpen = isOpen && isMobileViewport();
      html.classList.toggle("show-mobile-nav", shouldOpen);
      navBtn.classList.toggle("active", shouldOpen);
      navBtn.setAttribute("aria-expanded", String(shouldOpen));
      navList.setAttribute("aria-hidden", String(isMobileViewport() && !shouldOpen));
    };

    setMobileNavOpen(false);

    navBtn.addEventListener("click", () => {
      setMobileNavOpen(!html.classList.contains("show-mobile-nav"));
    });

    navList.addEventListener("click", (event) => {
      const link = event.target && typeof event.target.closest === "function"
        ? event.target.closest("a")
        : null;

      if (link && navList.contains(link) && html.classList.contains("show-mobile-nav")) {
        setMobileNavOpen(false);
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && html.classList.contains("show-mobile-nav")) {
        setMobileNavOpen(false);
        navBtn.focus();
      }
    });

    window.addEventListener("resize", () => {
      if (!isMobileViewport() && html.classList.contains("show-mobile-nav")) {
        setMobileNavOpen(false);
      }
    }, { passive: true });
  }

  const getScrollTop = () => window.pageYOffset
    || html.scrollTop
    || (document.body && document.body.scrollTop)
    || 0;

  const toggleBackToTopBtn = () => {
    if (!backToTopFixed) return;
    backToTopFixed.classList.toggle("show", getScrollTop() >= 100);
  };

  toggleBackToTopBtn();

  if (backToTopFixed) {
    backToTopFixed.addEventListener("click", () => {
      const prefersReducedMotion = typeof window.matchMedia === "function"
        && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (typeof window.scrollTo === "function" && "scrollBehavior" in html.style) {
        window.scrollTo({ top: 0, behavior: prefersReducedMotion ? "auto" : "smooth" });
      } else {
        html.scrollTop = 0;
        if (document.body) document.body.scrollTop = 0;
      }
    });
  }

  window.addEventListener("scroll", toggleBackToTopBtn, { passive: true });
  handleLazyBG();
});

function querySelectorArrs(selector) {
  return Array.from(document.querySelectorAll(selector));
}

function setLazyBackground(target) {
  const image = target.dataset.img;
  if (!image) return;

  const applyImage = () => {
    const escapedImage = String(image)
      .replace(/\\/g, "\\\\")
      .replace(/"/g, "\\\"")
      .replace(/[\n\r\f]/g, " ");
    target.style.backgroundImage = `url("${escapedImage}")`;
    target.classList.add("background-image-loaded");
  };

  if (typeof window.Image !== "function") {
    applyImage();
    return;
  }

  const imageLoader = new window.Image();
  imageLoader.decoding = "async";
  imageLoader.onload = () => {
    if (typeof imageLoader.decode === "function") {
      imageLoader.decode().then(applyImage, applyImage);
    } else {
      applyImage();
    }
  };
  imageLoader.src = image;
}

function handleLazyBG() {
  const lazyBackgrounds = querySelectorArrs("[background-image-lazy]");
  if (!lazyBackgrounds.length) return;

  if (typeof window.IntersectionObserver !== "function") {
    lazyBackgrounds.forEach(setLazyBackground);
    return;
  }

  let remaining = lazyBackgrounds.length;
  const observer = new window.IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;

      setLazyBackground(entry.target);
      observer.unobserve(entry.target);
      remaining -= 1;

      if (remaining === 0) observer.disconnect();
    });
  });

  lazyBackgrounds.forEach((element) => observer.observe(element));
}
