export function isPublicKey(key: string) {
  if (/^sb_publishable_[\w-]+$/.test(key)) return true;
  try {
    const payload = key.split(".")[1];
    if (!payload) return false;
    return (
      JSON.parse(atob(payload.replaceAll("-", "+").replaceAll("_", "/")))
        .role === "anon"
    );
  } catch {
    return false;
  }
}

export function getServiceUrl(value: string) {
  try {
    const url = new URL(value);
    const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
    if (
      (url.protocol === "https:" || (local && url.protocol === "http:")) &&
      url.pathname === "/" &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
    ) {
      return url.origin;
    }
  } catch {
    return null;
  }
  return null;
}
