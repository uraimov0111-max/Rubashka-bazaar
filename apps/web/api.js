export function createApi({ fetch: send = globalThis.fetch.bind(globalThis), storage = globalThis.sessionStorage, onAuthLost = () => {} } = {}) {
  let refreshing;
  let epoch = 0;
  const clear = () => {
    epoch++;
    storage.removeItem("access");
    storage.removeItem("refresh");
  };
  const session = (data) => {
    epoch++;
    storage.setItem("access", data.access_token);
    storage.setItem("refresh", data.refresh_token);
  };
  async function refresh() {
    if (!refreshing) {
      const previous = storage.getItem("refresh");
      const started = epoch;
      refreshing = (async () => {
        const r = await send("/api/v1/auth/refresh", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ refresh_token: previous }),
        });
        const json = await r.json();
        if (started !== epoch) return;
        if (!r.ok || !json.success) {
          clear();
          onAuthLost();
          throw Error("AUTH_REQUIRED");
        }
        session(json.data);
      })().finally(() => { refreshing = undefined; });
    }
    await refreshing;
  }
  async function request(path, method = "GET", body, options = {}, retry = true) {
    const access = storage.getItem("access");
    const r = await send("/api/v1/" + path, {
      method,
      headers: {
        "content-type": "application/json",
        ...(access ? { authorization: "Bearer " + access } : {}),
        ...(options.key ? { "idempotency-key": options.key } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (r.status === 401 && access && retry && !path.startsWith("auth/")) {
      if (access === storage.getItem("access")) {
        if (storage.getItem("refresh")) await refresh();
        else { clear(); onAuthLost(); throw Error("AUTH_REQUIRED"); }
      }
      return request(path, method, body, options, false);
    }
    if (options.image && r.ok) return r.blob();
    const json = await r.json();
    if (!r.ok || !json.success) throw Error(json.error?.code || "NETWORK_ERROR");
    return options.envelope ? json : json.data;
  }
  const api = (path, method, body, options) => request(path, method, body, options);
  api.page = (path) => request(path, "GET", undefined, { envelope: true });
  api.all = async (path) => {
    const [route, search] = path.split("?");
    const params = new URLSearchParams(search);
    params.set("limit", "100");
    const rows = [];
    for (let page = 1; ; page++) {
      params.set("page", String(page));
      const result = await api.page(route + "?" + params);
      rows.push(...result.data);
      if (!result.meta?.total || rows.length >= result.meta.total) return rows;
    }
  };
  api.image = (key) => request("media/" + key, "GET", undefined, { image: true });
  api.session = session;
  api.clear = clear;
  return api;
}
