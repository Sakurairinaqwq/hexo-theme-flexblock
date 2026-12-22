const assert = require("assert").strict;
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const tests = [];
const test = (name, run) => tests.push({ name, run });

const registeredTags = new Map();
global.hexo = {
  extend: {
    tag: {
      register(name, handler) {
        registeredTags.set(name, handler);
      }
    }
  }
};
require("../scripts");
delete global.hexo;

const tags = {
  image: registeredTags.get("image"),
  aplayer: registeredTags.get("aplayer"),
  dplayer: registeredTags.get("dplayer")
};

function createClassList() {
  const values = new Set();
  return {
    add(...names) {
      names.forEach((name) => values.add(name));
    },
    remove(...names) {
      names.forEach((name) => values.delete(name));
    },
    contains(name) {
      return values.has(name);
    },
    toggle(name, force) {
      const shouldAdd = force === undefined ? !values.has(name) : force;
      if (shouldAdd) values.add(name);
      else values.delete(name);
      return shouldAdd;
    }
  };
}

function createElement() {
  const listeners = Object.create(null);
  const attributes = Object.create(null);
  return {
    classList: createClassList(),
    dataset: {},
    style: {},
    listeners,
    attributes,
    addEventListener(type, listener) {
      listeners[type] = listener;
    },
    setAttribute(name, value) {
      attributes[name] = value;
    },
    contains() {
      return true;
    },
    focus() {
      this.focused = true;
    },
    click() {
      if (listeners.click) listeners.click.call(this, { target: this });
    },
    dispatch(type, event = {}) {
      if (listeners[type]) listeners[type].call(this, event);
    }
  };
}

function loadBrowserScript({ selectors = {}, lazyBackgrounds = [], storage, scrollTop = 0, reducedMotion = false, intersectionObserver, viewportWidth = 1024, ImageConstructor } = {}) {
  const source = fs.readFileSync(path.join(__dirname, "../source/js/script.js"), "utf8");
  const html = createElement();
  html.scrollTop = 0;
  html.style.scrollBehavior = "";
  const body = { scrollTop: 0 };
  const windowListeners = Object.create(null);
  const documentListeners = Object.create(null);
  const scrollCalls = [];
  const localStorage = storage || {
    value: "",
    getItem() {
      return this.value;
    },
    setItem(key, value) {
      this.value = value;
    }
  };

  // Simulate the theme bootstrap in layout/layout.ejs, which now runs in the head.
  try {
    const savedTheme = localStorage.getItem("theme");
    if (savedTheme === "theme-light" || savedTheme === "theme-dark") {
      html.classList.add(savedTheme);
    }
  } catch (error) {
    // Storage can be unavailable in private or restricted browsing contexts.
  }

  const window = {
    innerWidth: viewportWidth,
    pageYOffset: scrollTop,
    localStorage,
    IntersectionObserver: intersectionObserver,
    Image: ImageConstructor,
    addEventListener(type, listener) {
      windowListeners[type] = listener;
    },
    matchMedia(query) {
      return { matches: query === "(max-width: 767px)" ? this.innerWidth <= 767 : reducedMotion };
    },
    scrollTo(options) {
      scrollCalls.push(options);
    }
  };
  const document = {
    documentElement: html,
    body,
    querySelector(selector) {
      return selectors[selector] || null;
    },
    querySelectorAll() {
      return lazyBackgrounds;
    },
    addEventListener(type, listener) {
      documentListeners[type] = listener;
    }
  };

  vm.runInNewContext(source, { window, document });
  windowListeners.DOMContentLoaded();

  return { html, body, window, windowListeners, documentListeners, scrollCalls };
}

test("escapes image URLs and captions", () => {
  const html = tags.image(["url=https://example.test/image?a=1&b=2", "title=<img src=x onerror=alert(1)> & 'quoted'"]);
  assert.ok(/src="https:\/\/example\.test\/image\?a=1&amp;b=2"/.test(html));
  assert.ok(/alt="&lt;img src=x onerror=alert\(1\)&gt; &amp; &#39;quoted&#39;"/.test(html));
  assert.ok(/<figcaption>&lt;img src=x onerror=alert\(1\)&gt; &amp; &#39;quoted&#39;<\/figcaption>/.test(html));
});

test("escapes player data attributes and rejects invalid attribute names", () => {
  const html = tags.dplayer([
    "url=https://example.test/movie?token=a=b&mode=full",
    "title=quoted\" onmouseover=alert(1)",
    "bad key=value",
    "x\" onclick=alert(1)=value",
    "muted"
  ]);
  assert.ok(/data-url="https:\/\/example\.test\/movie\?token=a=b&amp;mode=full"/.test(html));
  assert.ok(/data-title="quoted&quot; onmouseover=alert\(1\)"/.test(html));
  assert.ok(/data-muted\s/.test(html));
  assert.ok(!/"\s+on(?:click|mouseover)=/.test(html));
  assert.ok(!/data-onclick=/.test(html));
});

test("returns an empty image tag when URL is missing", () => {
  assert.equal(tags.image(["title=caption"]), "");
  assert.equal(tags.image([]), "");
});

test("handles unavailable local storage and missing optional controls", () => {
  const storage = Object.defineProperty({}, "getItem", {
    get() {
      throw new Error("storage disabled");
    }
  });
  assert.doesNotThrow(() => loadBrowserScript({ storage }));
});

test("applies saved theme and persists user theme selection", () => {
  const light = createElement();
  const dark = createElement();
  const automatic = createElement();
  const storage = {
    value: "theme-light",
    getItem() {
      return this.value;
    },
    setItem(key, value) {
      this.value = value;
    }
  };
  const { html } = loadBrowserScript({
    selectors: { "#theme-light": light, "#theme-dark": dark, "#theme-auto": automatic },
    storage
  });

  assert.equal(html.classList.contains("theme-light"), true);
  dark.click();
  assert.equal(html.classList.contains("theme-dark"), true);
  assert.equal(html.classList.contains("theme-light"), false);
  assert.equal(storage.value, "theme-dark");
  automatic.click();
  assert.equal(html.classList.contains("theme-dark"), false);
  assert.equal(storage.value, "");
});

test("keeps the mobile menu accessible and closes it on navigation or Escape", () => {
  const navButton = createElement();
  const navList = createElement();
  const { html, documentListeners } = loadBrowserScript({
    selectors: { ".navbar-btn": navButton, ".navbar-list": navList },
    viewportWidth: 390
  });

  assert.equal(navList.attributes["aria-hidden"], "true");
  navButton.click();
  assert.equal(html.classList.contains("show-mobile-nav"), true);
  assert.equal(navButton.classList.contains("active"), true);
  assert.equal(navButton.attributes["aria-expanded"], "true");
  assert.equal(navList.attributes["aria-hidden"], "false");

  navList.dispatch("click", { target: { closest: () => ({}) } });
  assert.equal(html.classList.contains("show-mobile-nav"), false);
  assert.equal(navButton.attributes["aria-expanded"], "false");
  assert.equal(navList.attributes["aria-hidden"], "true");

  navButton.click();
  documentListeners.keydown({ key: "Escape" });
  assert.equal(html.classList.contains("show-mobile-nav"), false);
  assert.equal(navButton.focused, true);
});

test("cleans up an open mobile menu when the viewport crosses to desktop", () => {
  const navButton = createElement();
  const navList = createElement();
  const { html, window, windowListeners } = loadBrowserScript({
    selectors: { ".navbar-btn": navButton, ".navbar-list": navList },
    viewportWidth: 390
  });

  navButton.click();
  window.innerWidth = 1024;
  windowListeners.resize();

  assert.equal(html.classList.contains("show-mobile-nav"), false);
  assert.equal(navButton.attributes["aria-expanded"], "false");
  assert.equal(navList.attributes["aria-hidden"], "false");
});

test("uses smooth scrolling unless reduced motion is preferred", () => {
  const backToTop = createElement();
  const { scrollCalls } = loadBrowserScript({
    selectors: { ".back-to-top-fixed": backToTop },
    scrollTop: 200
  });

  assert.equal(backToTop.classList.contains("show"), true);
  backToTop.click();
  assert.equal(scrollCalls[0].top, 0);
  assert.equal(scrollCalls[0].behavior, "smooth");

  const reducedMotionButton = createElement();
  const reduced = loadBrowserScript({
    selectors: { ".back-to-top-fixed": reducedMotionButton },
    reducedMotion: true
  });
  reducedMotionButton.click();
  assert.equal(reduced.scrollCalls[0].top, 0);
  assert.equal(reduced.scrollCalls[0].behavior, "auto");
});

test("loads lazy backgrounds without IntersectionObserver", () => {
  const lazy = createElement();
  lazy.dataset.img = "https://example.test/a\"b.png";
  loadBrowserScript({ lazyBackgrounds: [lazy] });
  assert.equal(lazy.style.backgroundImage, 'url("https://example.test/a\\"b.png")');
  assert.equal(lazy.classList.contains("background-image-loaded"), true);
});

test("waits for visible cover images to decode before revealing them", async () => {
  const lazy = createElement();
  lazy.dataset.img = "https://example.test/photo.png";
  let finishDecode;
  const requestedImages = [];
  function MockImage() {
    this.decode = () => new Promise((resolve) => {
      finishDecode = resolve;
    });
    requestedImages.push(this);
  }
  loadBrowserScript({
    lazyBackgrounds: [lazy],
    ImageConstructor: MockImage
  });

  assert.equal(requestedImages.length, 1);
  assert.equal(requestedImages[0].decoding, "async");
  assert.equal(lazy.style.backgroundImage, undefined);
  requestedImages[0].onload();
  finishDecode();
  await Promise.resolve();

  assert.equal(lazy.style.backgroundImage, 'url("https://example.test/photo.png")');
  assert.equal(lazy.classList.contains("background-image-loaded"), true);
});

test("defers and disconnects lazy background observation", () => {
  const lazy = createElement();
  lazy.dataset.img = "https://example.test/photo.png";
  let callback;
  let disconnected = false;
  const observer = {
    constructor(callbackFn) {
      callback = callbackFn;
    },
    observe() {},
    unobserve() {},
    disconnect() {
      disconnected = true;
    }
  };
  function MockIntersectionObserver(callbackFn) {
    callback = callbackFn;
    return observer;
  }

  loadBrowserScript({ lazyBackgrounds: [lazy], intersectionObserver: MockIntersectionObserver });
  assert.equal(lazy.style.backgroundImage, undefined);
  callback([{ isIntersecting: true, target: lazy }]);
  assert.equal(lazy.style.backgroundImage, 'url("https://example.test/photo.png")');
  assert.equal(disconnected, true);
});

async function runTests() {
  let failed = false;
  for (const { name, run } of tests) {
    try {
      await run();
      console.log(`✓ ${name}`);
    } catch (error) {
      failed = true;
      console.error(`✗ ${name}`);
      console.error(error.stack || error);
    }
  }

  if (failed) process.exitCode = 1;
  else console.log(`\n${tests.length} tests passed.`);
}

runTests().catch((error) => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
