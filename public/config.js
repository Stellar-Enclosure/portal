/* global window */
// Runtime configuration for Portal web shell (public non-secret fields only).
// In Kubernetes, Tianshu / deployment runtime config overrides window.__STELLAR_CONFIG__.
window.__STELLAR_CONFIG__ = window.__STELLAR_CONFIG__ || Object.freeze({
  portalEnvironment: 'local',
  // oauthConfig: {},
  // childBindings: [],
  // portalManifest: {},
});
