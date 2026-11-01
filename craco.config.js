const { CracoAliasPlugin } = require("react-app-alias");

module.exports = {
    // Dev and production previously reused stale lint results from one on-disk cache.
    // Lint every compilation; the explicit lint command remains part of verification too.
    eslint: { pluginOptions: { cache: false } },
    plugins: [
        {
            plugin: CracoAliasPlugin,
            options: {
                source: "tsconfig",
                // baseUrl SHOULD be specified
                // plugin does not take it from tsconfig
                baseUrl: ".",
                /* tsConfigPath should point to the file where "baseUrl" and "paths" 
                are specified*/
                tsConfigPath: "./tsconfig.paths.json"
            }
        }
    ]
};
