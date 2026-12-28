
const API_URL = "https://cerportal.onrender.com";

export async function api(path, options = {}) {
  const isFormData = options.body instanceof FormData;

  const headers = {
    ...(isFormData
      ? {}
      : { "Content-Type": "application/json" }),
    ...options.headers,
  };

  const endpoint = `${API_URL}/${path.replace(/^\/+/, "")}`;

  const response = await fetch(endpoint, {
    ...options,
    headers,
    body: options.body
      ? isFormData
        ? options.body
        : JSON.stringify(options.body)
      : undefined,
  });

  const contentType = response.headers.get("content-type") || "";

  const data = contentType.includes("application/json")
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    throw new Error(
      typeof data === "object"
        ? data.error || `HTTP ${response.status}`
        : data || `HTTP ${response.status}`
    );
  }

  return data;
}

export function pdfUrl(id, download = false) {
  return `${API_URL}/verify/${encodeURIComponent(id)}/pdf${
    download ? "?download=1" : ""
  }`;
}
