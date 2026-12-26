# Performance

- React Docs: [Optimizing Performance](https://reactjs.org/docs/optimizing-performance.html)
- [Debugging React performance with React 16 and Chrome Devtools](https://building.calibreapp.com/debugging-react-performance-with-react-16-and-chrome-devtools-c90698a522ad)
- Chrome DevTools Docs: [Analyze Runtime Performance](https://developers.google.com/web/tools/chrome-devtools/rendering-tools/)

## Bundle Analysis

To see what makes up the client bundle and how much each module weighs, run `yarn analyze-bundles` (`yarn analyze-bundles:server` for the server bundle). It builds for production and opens [webpack-bundle-analyzer](https://github.com/webpack/webpack-bundle-analyzer) at http://127.0.0.1:9898.

### Why is X bundled?

For an npm package, `yarn why <package>` lists the dependencies that pull it in. To find which of our own files import it, including `require()` calls and subpath imports, search the source:

```sh
git grep -n -e "'<package>'" -e "'<package>/" -- client packages
```

Both only show direct dependents. For the full chain of imports that pulls a module into a chunk, set `reasons: true` in the `statsOptions` of `client/webpack.config.js` and run `yarn build-client-stats`; each module in `client/stats.json` then lists the modules that import it. The file runs to several gigabytes, too large for `JSON.parse`; read it with a streaming parser such as `stream-json`, as `bin/icfy-compare.js` does.
