export function demoAuthEnabled() {
  return ["development","test"].includes(process.env.NODE_ENV||"") && process.env.DEMO_AUTH_ENABLED==="true";
}
