# Dependency management

This project uses [yarn v3](https://yarnpkg.com/) to manage its dependencies. It uses workspaces[https://yarnpkg.com/features/workspaces] functionality to manage the monorepo.

For GitHub Dependabot security alerts, use the [dependency security alerts playbook](dependency-security-alerts.md).

## Working with sub-packages

In this context, a 'sub-package' is any package of the monorepo. That includes `./packages/*`, `./client` and `./apps/*`.

With `yarn`, there are two different modes to work with a sub-package:

**Option 1**: Go to the directory that contains the package and run regular yarn commands. Example:

```
cd packages/calypso-analytics
yarn add ...
```

**Option 2**: Run `yarn` commands in the root of the project, but prepend `workspace <packageName>`. Example

```
yarn workspace @automattic/calypso-analytics add...
```

Both options are equivalent, is a matter of personal preference. For the rest of this guide, the examples will follow Option 1.

## Common tasks

### Add a new dependency

```
cd <package-dir>
yarn add <dependency>

# Example:
# cd packages/calypso-analytics
# yarn add uuid
```

You should add dependencies to the root project _only_ when it will be used to test and/or build other packages. To do this, run:

```
yarn add -w <dependency>
```

#### Unpublished package as a dependency

Sometimes you'll want to [create a package](https://github.com/Automattic/wp-calypso/blob/HEAD/docs/guide/monorepo.md#a-sample-packagejson) and use it as another workspace's dependency before it's published. To add such dependency, make sure you **specify its exact version** because otherwise, `yarn` will try to resolve it from the `npm` registry and throw the `Not found` error.

Let's say you created a package and want to add it as a dependency to another workspace, such as `packages/<package-dir>`. Doing this will make `yarn` resolve to your fresh (unpublished) package and install it as a symlink:

```
cd packages/<package-dir>
yarn add @automattic/my-awesome-package@1.0.0
```

That's it! Don't forget to [publish the package](https://github.com/Automattic/wp-calypso/blob/HEAD/docs/guide/monorepo.md#publishing) after merging your PR!

### Delete a dependency

```
cd <package-dir>
yarn remove <dependency>

# Example:
# cd packages/calypso-analytics
# yarn remove uuid
```

To delete a dependency of the root project, run:

```
yarn remove -w uuid
```

The root `package.json` lists `@babel/code-frame`, `@babel/generator`, `@babel/helper-module-imports`, `@babel/helper-plugin-utils`, `@babel/parser`, `@babel/template`, `@babel/traverse` and `@babel/types` although nothing at the root imports them. They put the Babel 8 copies at the root of `node_modules`. Without them, tools still on Babel 7 (react-docgen and others) keep the 7.x copies there, every Babel 8 plugin gets its own nested 8.x copy, and each webpack Babel worker loads up to 16 copies of `@babel/types`. Remove them once `yarn why @babel/types` shows nothing that asks for 7.x.

### Update a dependency

Run

```
yarn up <package>

# Example
# yarn up react-query
```

Note that this won't change the required range of `react-query` (i.e. it won't modify `package.json`). Instead, it will try to update `react-query` and any of its dependencies to the highest version that satisfies the specified range.
For example, if we declare a dependency on `react-query@^2.24.0` it may update react-query to `2.24.1`, but never to `3.0.0`.

### Update a dependency to a new range

Run

```
yarn up <package>@^<semver-range>

# Example
# yarn up react-query@^3.0.0
```

As before, it will update `react-query` and all its dependencies. But in this case, it _will_ change the required range (i.e. it will modify `package.json`)

### Packages in the catalog

Workspaces declare the packages listed under `catalog:` in `.yarnrc.yml`, such as the `@wordpress/*` packages, as `"catalog:"`, and the range lives in `.yarnrc.yml`. Don't use `yarn up`, `yarn add` or `yarn upgrade-interactive` for them: they replace `"catalog:"` with a literal range in every workspace they touch and leave the catalog's range behind.

- To change a range, edit it in `.yarnrc.yml`. If the root `package.json` also pins the package under `resolutions`, change that version too. Then run `yarn`.
- If that pin is a `patch:` resolution, carry the patch over to the new version instead of dropping it:
  1. Set the resolution to the plain new version and run `yarn`.
  2. Run `yarn patch <package>@npm:<version>` and reapply the old file in `.yarn/patches/` to the folder it prints, e.g. `patch -p1 -d <folder> < .yarn/patches/<old>.patch`.
  3. Run `yarn patch-commit <folder> > .yarn/patches/<new>.patch`. Don't pass `-s`: it writes `patch:` into every workspace that depends on the package, replacing `"catalog:"`.
  4. Set the resolution to `patch:<package>@npm%3A<version>#~/.yarn/patches/<new>.patch`, delete the old patch file and run `yarn`.
- To add one of these packages to a workspace, write `"<package>": "catalog:"` in its `package.json` and run `yarn`.
- Peer dependencies can't use `"catalog:"`, so write their ranges out. When you change a catalog range, search the workspaces' `peerDependencies` for the package and raise any range that no longer allows the new version.

### List outdated dependencies

Run

```
yarn upgrade-interactive
```

It lists the dependencies that have newer versions and lets you pick which to upgrade. Don't pick packages declared as `"catalog:"`; see [Packages in the catalog](#packages-in-the-catalog).

### List duplicated dependencies

Run

```
yarn dedupe --check
```

It is recommended to run this command after adding a new dependency and fix potential duplications with `yarn dedupe`

## Differences with `npm`

### Running scripts

When working with `yarn` we don't have to specify `run` in the command line:

```
# Before:
npm run build-client

# After:
yarn build-client
```

### Other

Check the [official documentation](https://classic.yarnpkg.com/en/docs/migrating-from-npm/#toc-cli-commands-comparison) to see more equivalences between `npm` and `yarn` commands.
