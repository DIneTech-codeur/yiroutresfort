// La démonstration publique n'est active que si ENABLE_DEMO=true (désactivée par défaut, par sécurité).
export const demoEnabled = () => process.env.ENABLE_DEMO === "true";
