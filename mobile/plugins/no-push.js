// The app only shows messages it makes itself. Push from a server needs a paid Apple account, and asking for it would stop
// the app from being installed with a free one. This must stay the first plugin in app.json, so that it runs last.
const { withEntitlementsPlist } = require('expo/config-plugins');

module.exports = (config) => withEntitlementsPlist(config, (c) => { delete c.modResults['aps-environment']; return c; });
