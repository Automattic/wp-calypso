import {
	decodeStaticSiteImportPath,
	formatStaticSiteImportDuration,
	getStaticSiteImportBuildActivity,
	getStaticSiteImportCopyActivity,
	getStaticSiteImportCopyCount,
	getStaticSiteImportHost,
	getStaticSiteImportOverallProgress,
	getStaticSiteImportStep,
	getStaticSiteImportStepProgress,
} from '../progress';
import type { StaticSiteImportSession } from '../types';

const session = ( partial: Partial< StaticSiteImportSession > ) =>
	partial as StaticSiteImportSession;

describe( 'static site import progress', () => {
	it( 'names the step from the session’s state', () => {
		expect( getStaticSiteImportStep() ).toBe( 0 );
		expect(
			getStaticSiteImportStep(
				session( { state: 'capturing', progress: { finding_pages: true } } )
			)
		).toBe( 0 );
		expect(
			getStaticSiteImportStep( session( { state: 'capturing', progress: { pages_total: 12 } } ) )
		).toBe( 1 );
		expect( getStaticSiteImportStep( session( { state: 'building' } ) ) ).toBe( 2 );
		expect( getStaticSiteImportStep( session( { state: 'queued' } ) ) ).toBe( 3 );
	} );

	it( 'weights copying by the pages copied', () => {
		const copying = session( {
			state: 'capturing',
			progress: { pages_total: 12, pages_captured: 6 },
		} );

		expect( getStaticSiteImportOverallProgress( copying ) ).toBe( 25 );
		expect( getStaticSiteImportStepProgress( copying ) ).toBeCloseTo( 15 / 38 );
	} );

	it( 'reports how far the build is through its own step', () => {
		const building = session( {
			state: 'building',
			progress: { building: { stage: 'compile_pages', current: 6, total: 12 } },
		} );

		expect( getStaticSiteImportOverallProgress( building ) ).toBe( 68 );
		expect( getStaticSiteImportStepProgress( building ) ).toBe( 0.5 );
	} );

	it( 'starts a step with nothing reported near its beginning', () => {
		expect( getStaticSiteImportStepProgress() ).toBe( 0.2 );
		expect( getStaticSiteImportStepProgress( session( { state: 'queued' } ) ) ).toBe( 0 );
	} );

	it( 'says what copying and building are doing', () => {
		expect( getStaticSiteImportCopyActivity( { current_page: '/' } ) ).toBe(
			'Copied your home page'
		);
		expect( getStaticSiteImportCopyActivity( { current_page: '/caf%C3%A9/' } ) ).toBe(
			'Copied /café/'
		);
		expect( getStaticSiteImportCopyActivity( { capture_stage: 'media' } ) ).toBe(
			'Saving your images'
		);
		expect(
			getStaticSiteImportBuildActivity( {
				building: { stage: 'compile_pages', current: 6, total: 12 },
			} )
		).toBe( 'Turning your pages into blocks · 6 of 12' );
	} );

	it( 'counts the pages copied', () => {
		expect( getStaticSiteImportCopyCount( 0, 12 ) ).toBe( 'Working on the first page' );
		expect( getStaticSiteImportCopyCount( 3, 12 ) ).toBe( '3 of 12' );
	} );

	it( 'formats a duration in seconds, then minutes', () => {
		expect( formatStaticSiteImportDuration( 42.9 ) ).toBe( '42s' );
		expect( formatStaticSiteImportDuration( 185 ) ).toBe( '3m 05s' );
	} );

	it( 'leaves a path that can’t be decoded as it is', () => {
		expect( decodeStaticSiteImportPath( '/%E0%A4%A/' ) ).toBe( '/%E0%A4%A/' );
	} );

	it( 'reads the host of an address with or without its scheme', () => {
		expect( getStaticSiteImportHost( 'www.example.com/about' ) ).toBe( 'example.com' );
		expect( getStaticSiteImportHost( 'https://example.com' ) ).toBe( 'example.com' );
		expect( getStaticSiteImportHost( '' ) ).toBe( '' );
	} );
} );
