import { execFileSync } from 'node:child_process';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { forceColorSchemePreference, type ColorScheme } from '../../lib/color-scheme';
import { expect, tags, test } from '../../lib/pw-base';

type ScanPlan = {
	reason: string;
	routes: string[];
	a4aRoutes: string[];
};

const SMOKE_ROUTES = [ '/sites', '/sites/$siteSlug', '/me/preferences/appearance' ];
const COLOR_SCHEMES: ColorScheme[] = [ 'light', 'dark' ];
const REPO_ROOT = path.join( __dirname, '..', '..', '..', '..' );

const plan: ScanPlan = JSON.parse(
	execFileSync( process.execPath, [ path.join( REPO_ROOT, 'bin/dashboard-affected-routes.mjs' ) ], {
		cwd: REPO_ROOT,
		encoding: 'utf8',
	} )
);
const routes = [ ...new Set( [ ...SMOKE_ROUTES, ...plan.routes ] ) ];
const hasUnknownParams = ( route: string ) => route.replace( /\$siteSlug/g, '' ).includes( '$' );
const scannedRoutes = routes.filter( ( route ) => ! hasUnknownParams( route ) );
const notCovered = [
	...routes.filter( hasUnknownParams ).map( ( route ) => `${ route } (route params)` ),
	...plan.a4aRoutes.map( ( route ) => `${ route } (A4A)` ),
];

for ( const scheme of COLOR_SCHEMES ) {
	test.describe( `Dashboard contrast in ${ scheme } mode`, { tag: [ tags.DASHBOARD_PR ] }, () => {
		test( 'affected and smoke routes meet text contrast', async ( {
			accountGivenByEnvironment,
			page,
			pageDashboard,
		} ) => {
			const siteSlug = accountGivenByEnvironment.getSiteURL( { protocol: false } );
			test.info().annotations.push( { type: 'scan plan', description: plan.reason } );
			for ( const route of notCovered ) {
				test.info().annotations.push( { type: 'affected, not covered', description: route } );
			}

			await forceColorSchemePreference( page, scheme );
			await accountGivenByEnvironment.authenticate( page );

			for ( const route of scannedRoutes ) {
				const url = route.replace( /\$siteSlug/g, siteSlug );

				await test.step( `${ route } in ${ scheme } mode`, async () => {
					await pageDashboard.visitPath( url.slice( 1 ) );
					const main = page.getByRole( 'main' );
					await expect( main ).toBeVisible( { timeout: 30_000 } );
					await expect( page.locator( 'html' ) ).toHaveAttribute( 'data-theme', scheme );
					await expect(
						main.locator( '.components-spinner, .dashboard-text-blur--is-blurred' )
					).toHaveCount( 0, {
						timeout: 30_000,
					} );

					const { violations } = await new AxeBuilder( { page } )
						.include( 'main' )
						.withRules( [ 'color-contrast' ] )
						.analyze();
					const failures = violations
						.flatMap( ( violation ) => violation.nodes )
						.map( ( node ) => `${ node.target.join( ' ' ) }: ${ node.any[ 0 ]?.message }` );

					expect.soft( failures, `${ route } in ${ scheme } mode` ).toEqual( [] );
				} );
			}
		} );
	} );
}
