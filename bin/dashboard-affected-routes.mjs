#!/usr/bin/env node
// Map the files changed on this branch to the Dashboard routes that render them, for the
// contrast scan in test/e2e/specs/color-scheme/dashboard-contrast.spec.ts.
//
// Reads the changed files from DASHBOARD_CHANGED_FILES (newline-separated, a testing seam)
// or from `git diff` against trunk, and prints JSON:
//
//   { "reason": "...", "routes": [ "/sites/$siteSlug/settings", ... ], "a4aRoutes": [ ... ] }
//
// `routes` holds the dotcom route templates to scan. It is empty when the change is global
// (app stylesheets, theme provider, dependencies), touches the shell every route renders,
// or reaches more than MAX_ROUTES routes: the spec's smoke routes cover those.
//
// The import graph is a static approximation: a change behind a package barrel can map to
// more routes than it really renders, which the cap absorbs.
//
// Run the built-in checks with:  node bin/dashboard-affected-routes.mjs --self-test
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..' );
const DASHBOARD = path.join( ROOT, 'client/dashboard' );
const ROOT_ROUTE = path.join( DASHBOARD, 'app/router/root.ts' );
const APPS = [
	[ 'dotcom', path.join( DASHBOARD, 'app-dotcom/routes' ) ],
	[ 'a4a', path.join( DASHBOARD, 'app-a4a/routes' ) ],
];
const EXTENSIONS = [ '.ts', '.tsx', '.js', '.jsx', '.mjs', '.scss', '.css', '.json' ];
const MAX_ROUTES = 10;
const VISUAL_FILE = /\.(tsx|jsx|scss|css)$/;
const GLOBAL_FILES = [
	/^package\.json$/,
	/^yarn\.lock$/,
	/^client\/package\.json$/,
	/^client\/dashboard\/app\/[^/]+\.scss$/,
	/^client\/dashboard\/app\/(router|theme-provider)\//,
];
const IMPORT_PATTERN =
	/(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]|import\(\s*(?:\/\*[\s\S]*?\*\/\s*)?['"]([^'"]+)['"]\s*\)|require\(\s*['"]([^'"]+)['"]\s*\)|@(?:use|import|forward)\s+['"]([^'"]+)['"]/g;

function isFile( file ) {
	try {
		return fs.statSync( file ).isFile();
	} catch {
		return false;
	}
}

function resolveFile( base ) {
	if ( isFile( base ) ) {
		return base;
	}
	const candidates = [
		...EXTENSIONS.map( ( extension ) => base + extension ),
		...EXTENSIONS.map( ( extension ) => path.join( base, 'index' + extension ) ),
		path.join( path.dirname( base ), '_' + path.basename( base ) + '.scss' ),
	];
	return candidates.find( isFile ) ?? null;
}

function readWorkspacePackages() {
	const packages = new Map();
	for ( const dir of fs.readdirSync( path.join( ROOT, 'packages' ) ) ) {
		const packageJsonPath = path.join( ROOT, 'packages', dir, 'package.json' );
		if ( ! isFile( packageJsonPath ) ) {
			continue;
		}
		const packageJson = JSON.parse( fs.readFileSync( packageJsonPath, 'utf8' ) );
		const source = packageJson[ 'calypso:src' ] ?? packageJson.exports?.[ '.' ]?.[ 'calypso:src' ];
		const packageDir = path.join( ROOT, 'packages', dir );
		packages.set( packageJson.name, {
			dir: packageDir,
			source: source ? path.join( packageDir, source ) : null,
		} );
	}
	return packages;
}

function createGraph() {
	const packages = readWorkspacePackages();
	const edges = new Map();

	function resolveImport( specifier, fromFile ) {
		if ( specifier.startsWith( '.' ) ) {
			return resolveFile( path.resolve( path.dirname( fromFile ), specifier ) );
		}
		if ( specifier.startsWith( 'calypso/' ) ) {
			return resolveFile( path.join( ROOT, 'client', specifier.slice( 'calypso/'.length ) ) );
		}
		const match = specifier.match( /^(@automattic\/[^/]+)(\/.*)?$/ );
		const workspacePackage = match && packages.get( match[ 1 ] );
		if ( ! workspacePackage ) {
			return null;
		}
		if ( ! match[ 2 ] ) {
			return workspacePackage.source
				? resolveFile( workspacePackage.source )
				: ( resolveFile( path.join( workspacePackage.dir, 'src/index' ) ) ??
						resolveFile( path.join( workspacePackage.dir, 'index' ) ) );
		}
		return (
			resolveFile( path.join( workspacePackage.dir, 'src', match[ 2 ] ) ) ??
			resolveFile( path.join( workspacePackage.dir, match[ 2 ] ) )
		);
	}

	return function edgesOf( file ) {
		if ( edges.has( file ) ) {
			return edges.get( file );
		}
		const fileEdges = { all: [], static: [] };
		edges.set( file, fileEdges );
		if ( ! /\.(tsx?|jsx?|mjs|s?css)$/.test( file ) ) {
			return fileEdges;
		}
		for ( const match of fs.readFileSync( file, 'utf8' ).matchAll( IMPORT_PATTERN ) ) {
			const specifier = match[ 1 ] ?? match[ 2 ] ?? match[ 3 ] ?? match[ 4 ] ?? match[ 5 ];
			const target = resolveImport( specifier, file );
			if ( target ) {
				fileEdges.all.push( target );
				if ( ! match[ 3 ] ) {
					fileEdges.static.push( target );
				}
			}
		}
		return fileEdges;
	};
}

function findRouteFiles( dir, found = [] ) {
	for ( const entry of fs.readdirSync( dir, { withFileTypes: true } ) ) {
		const entryPath = path.join( dir, entry.name );
		if ( entry.isDirectory() ) {
			if ( entry.name !== 'test' ) {
				findRouteFiles( entryPath, found );
			}
		} else if ( /^route\.tsx?$/.test( entry.name ) ) {
			found.push( entryPath );
		}
	}
	return found;
}

function readRoutes() {
	const routes = new Map();
	for ( const [ app, dir ] of APPS ) {
		for ( const file of findRouteFiles( dir ) ) {
			const parts = fs
				.readFileSync( file, 'utf8' )
				.split( /export const (\w+Route)\s*=\s*createRoute\(/ );
			for ( let index = 1; index < parts.length; index += 2 ) {
				const body = parts[ index + 1 ];
				routes.set( parts[ index ], {
					app,
					file,
					parent: body.match( /getParentRoute:\s*\(\)\s*=>\s*(\w+)/ )?.[ 1 ],
					path: body.match( /path:\s*['"]([^'"]*)['"]/ )?.[ 1 ] ?? '',
				} );
			}
		}
	}

	const MAX_DEPTH = 30;
	function ancestorsOf( route ) {
		const ancestors = [];
		for (
			let parent = routes.get( route.parent );
			parent && ancestors.length < MAX_DEPTH;
			parent = routes.get( parent.parent )
		) {
			ancestors.push( parent );
		}
		return ancestors;
	}
	for ( const route of routes.values() ) {
		route.ancestors = ancestorsOf( route );
		const segments = [ ...route.ancestors ]
			.reverse()
			.concat( route )
			.map( ( r ) => r.path );
		const joined = ( '/' + segments.filter( ( s ) => s !== '/' ).join( '/' ) ).replace(
			/\/+/g,
			'/'
		);
		route.fullPath = joined.length > 1 ? joined.replace( /\/$/, '' ) : joined;
	}
	return [ ...routes.values() ];
}

function createMapper() {
	const edgesOf = createGraph();
	const routes = readRoutes();
	const isRouteFile = ( file ) => /\/routes\/.+\/route\.tsx?$/.test( file );

	// Another route's file is imported for its params or links, not to render it, so its lazy
	// screen is not followed. The shell under root.ts is mapped separately.
	function closure( starts, kind, { stopAtRoot = true } = {} ) {
		const startSet = new Set( starts );
		const seen = new Set();
		const stack = [ ...starts ];
		while ( stack.length ) {
			const file = stack.pop();
			if ( seen.has( file ) || ( stopAtRoot && file === ROOT_ROUTE ) ) {
				continue;
			}
			seen.add( file );
			const edgeKind = ! startSet.has( file ) && isRouteFile( file ) ? 'static' : kind;
			stack.push( ...edgesOf( file )[ edgeKind ] );
		}
		return seen;
	}

	const rendersFile = new Map();
	const wrapsFile = new Map();
	for ( const { file } of routes ) {
		if ( rendersFile.has( file ) ) {
			continue;
		}
		rendersFile.set( file, closure( [ file ], 'all' ) );
		const layouts = [ 'layout.tsx', 'layout.ts' ]
			.map( ( name ) => path.join( path.dirname( file ), name ) )
			.filter( isFile );
		wrapsFile.set(
			file,
			new Set( [ ...closure( [ file ], 'static' ), ...closure( layouts, 'all' ) ] )
		);
	}
	const shell = closure( [ ROOT_ROUTE ], 'all', { stopAtRoot: false } );

	return function mapFile( relativePath ) {
		if ( GLOBAL_FILES.some( ( pattern ) => pattern.test( relativePath ) ) ) {
			return { kind: 'global', routes: [] };
		}
		const file = path.join( ROOT, relativePath );
		const hits = routes.filter(
			( route ) =>
				rendersFile.get( route.file ).has( file ) ||
				route.ancestors.some( ( ancestor ) => wrapsFile.get( ancestor.file ).has( file ) )
		);
		if ( hits.length ) {
			return { kind: 'routes', routes: hits.map( ( r ) => `${ r.app } ${ r.fullPath }` ) };
		}
		return { kind: shell.has( file ) ? 'shell' : 'none', routes: [] };
	};
}

export function planScan( changedFiles ) {
	const visualFiles = changedFiles.filter(
		( file ) => VISUAL_FILE.test( file ) || GLOBAL_FILES.some( ( pattern ) => pattern.test( file ) )
	);
	if ( ! visualFiles.length ) {
		return { reason: 'no visual change', routes: [], a4aRoutes: [] };
	}

	const mapFile = createMapper();
	const affected = new Set();
	for ( const file of visualFiles ) {
		const { kind, routes } = mapFile( file );
		if ( kind === 'global' || kind === 'shell' ) {
			return { reason: `${ kind } change: ${ file }`, routes: [], a4aRoutes: [] };
		}
		routes.forEach( ( route ) => affected.add( route ) );
	}

	const pick = ( app ) =>
		[ ...affected ]
			.filter( ( route ) => route.startsWith( app + ' ' ) )
			.map( ( route ) => route.slice( app.length + 1 ) )
			.sort();
	const routes = pick( 'dotcom' );
	const a4aRoutes = pick( 'a4a' );
	if ( routes.length > MAX_ROUTES ) {
		return {
			reason: `${ routes.length } routes affected, over the cap of ${ MAX_ROUTES }`,
			routes: [],
			a4aRoutes,
		};
	}
	return { reason: `${ routes.length } routes affected`, routes, a4aRoutes };
}

function readChangedFiles() {
	if ( process.env.DASHBOARD_CHANGED_FILES !== undefined ) {
		return process.env.DASHBOARD_CHANGED_FILES.split( '\n' ).filter( Boolean );
	}
	return execFileSync( 'git', [ 'diff', '--name-only', 'refs/remotes/origin/trunk...HEAD' ], {
		cwd: ROOT,
		encoding: 'utf8',
	} )
		.split( '\n' )
		.filter( Boolean );
}

function selfTest() {
	const cases = [
		{
			name: 'a component maps to the route that renders it',
			files: [ 'client/dashboard/sites/caching/components/caching-summary/index.tsx' ],
			expect: ( plan ) => plan.routes.includes( '/sites/$siteSlug/settings' ),
		},
		{
			name: 'an A4A-only stylesheet maps to its A4A route and no dotcom route',
			files: [ 'client/dashboard/agency/components/showcase/style.scss' ],
			expect: ( plan ) => ! plan.routes.length && plan.a4aRoutes.includes( '/products' ),
		},
		{
			name: 'a shared layout component is over the cap',
			files: [ 'client/dashboard/components/page-layout/style.scss' ],
			expect: ( plan ) => ! plan.routes.length && plan.reason.includes( 'over the cap' ),
		},
		{
			name: 'an app stylesheet is global',
			files: [ 'client/dashboard/app/wp-components-overrides.scss' ],
			expect: ( plan ) => ! plan.routes.length && plan.reason.startsWith( 'global change' ),
		},
		{
			name: 'a non-visual file is ignored',
			files: [ 'client/dashboard/sites/caching/utils.ts' ],
			expect: ( plan ) => plan.reason === 'no visual change',
		},
	];

	let failures = 0;
	for ( const testCase of cases ) {
		const plan = planScan( testCase.files );
		const passed = testCase.expect( plan );
		failures += passed ? 0 : 1;
		process.stdout.write(
			`${ passed ? 'ok' : 'FAIL' } - ${ testCase.name }${
				passed ? '' : `\n  got ${ JSON.stringify( plan ) }`
			}\n`
		);
	}
	if ( failures ) {
		process.exit( 1 );
	}
}

if ( process.argv[ 1 ] === fileURLToPath( import.meta.url ) ) {
	if ( process.argv.includes( '--self-test' ) ) {
		selfTest();
	} else {
		process.stdout.write( JSON.stringify( planScan( readChangedFiles() ) ) + '\n' );
	}
}
