const { withAndroidManifest, withInfoPlist } = require("@expo/config-plugins")

module.exports = function withCleartextHttp(config) {
  config = withAndroidManifest(config, (mod) => {
    const app = mod.modResults.manifest.application?.[0]
    if (app) {
      app.$["android:usesCleartextTraffic"] = "true"
    }
    return mod
  })

  config = withInfoPlist(config, (mod) => {
    mod.modResults.NSAppTransportSecurity = {
      ...(mod.modResults.NSAppTransportSecurity || {}),
      NSAllowsArbitraryLoads: true,
      NSAllowsLocalNetworking: true,
    }
    return mod
  })

  return config
}
