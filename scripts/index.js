const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => {
  const entities = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  };
  return entities[character];
});

const isValidDataKey = (key) => /^[a-zA-Z][a-zA-Z0-9_-]*$/.test(key);

const normalizeArgs = (args) => Array.isArray(args)
  ? args.filter((item) => typeof item === "string")
  : [];

const buildDatas = (args) => {
  let datas = "";

  normalizeArgs(args).forEach((item) => {
    const separatorIndex = item.indexOf("=");
    const key = separatorIndex === -1 ? item : item.slice(0, separatorIndex);

    if (!isValidDataKey(key)) return;

    if (separatorIndex === -1) {
      datas += `data-${key} `;
      return;
    }

    const value = item.slice(separatorIndex + 1);
    datas += `data-${key}="${escapeHtml(value)}" `;
  });

  return datas;
};

const buildDatasObj = (args, defaultObj = {}) => {
  const params = Object.create(null);

  normalizeArgs(args).forEach((item) => {
    const separatorIndex = item.indexOf("=");
    if (separatorIndex <= 0) return;

    const key = item.slice(0, separatorIndex);
    if (!isValidDataKey(key)) return;

    params[key] = item.slice(separatorIndex + 1);
  });

  return Object.assign(Object.create(null), defaultObj, params);
};

/**
 * image tag
 *
 * Syntax:
 *   {% image url=... title=... %}
 */
hexo.extend.tag.register("image", function(args) {
  const datas = buildDatasObj(args, { title: "" });

  if (!datas.url) return "";

  const url = escapeHtml(datas.url);
  const title = escapeHtml(datas.title);

  return `
    <figure class="figure-image">
      <img src="${url}" alt="${title}" loading="lazy" />
      <figcaption>${title}</figcaption>
    </figure>
  `;
});

/**
 * aplayer tag
 *
 * Syntax:
 *   {% aplayer name=... url=... %}
 */
hexo.extend.tag.register("aplayer", function(args) {
  const datas = buildDatas(args);
  return `<div class="aplayer-box" ${datas}></div>`;
});

/**
 * dplayer tag
 *
 * Syntax:
 *   {% dplayer url=... pic=... subtitle=... %}
 */
hexo.extend.tag.register("dplayer", function(args) {
  const datas = buildDatas(args);
  return `<div class="dplayer-box" ${datas}></div>`;
});
