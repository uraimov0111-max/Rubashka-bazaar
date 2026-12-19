export function renderPasswordAuthEnabled() {
  return process.env.NODE_ENV === "production" &&
    process.env.RENDER === "true" &&
    process.env.RENDER_EXTERNAL_HOSTNAME === "rubashka-bazaar.onrender.com" &&
    process.env.RENDER_PASSWORD_AUTH === "true";
}
export function demoAuthEnabled() {
  return renderPasswordAuthEnabled() ||
    (["development","test"].includes(process.env.NODE_ENV||"") && process.env.DEMO_AUTH_ENABLED==="true");
}
