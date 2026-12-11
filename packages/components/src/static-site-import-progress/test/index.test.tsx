/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import { StaticSiteImportPreviewWindow, StaticSiteImportStageProgress } from '..';
import type { StaticSiteImportSession } from '@automattic/api-core';

const session = ( partial: Partial< StaticSiteImportSession > ) =>
	partial as StaticSiteImportSession;

const getFills = () =>
	Array.from(
		document.querySelectorAll< HTMLElement >( '.static-site-import-stage-progress__fill' )
	).map( ( fill ) => fill.style.inlineSize );

describe( 'StaticSiteImportStageProgress', () => {
	test( 'shows every stage before the move has started', () => {
		render( <StaticSiteImportStageProgress isPreview /> );

		expect( screen.getAllByRole( 'listitem' ) ).toHaveLength( 4 );
		expect( screen.getByText( 'Finding your pages' ) ).toBeVisible();
		expect( screen.getByText( 'Preparing your preview' ) ).toBeVisible();
	} );

	test( 'never rewinds the bar, and fills it once the move is finished', () => {
		const building = session( {
			state: 'building',
			progress: { building: { stage: 'compile_pages', current: 6, total: 12 } },
		} );
		const { rerender } = render(
			<StaticSiteImportStageProgress session={ building } isPreview={ false } />
		);
		expect( getFills() ).toEqual( [ '100%', '100%', '50%', '0%' ] );

		rerender(
			<StaticSiteImportStageProgress
				session={ session( { state: 'capturing' } ) }
				isPreview={ false }
			/>
		);
		expect( getFills() ).toEqual( [ '100%', '100%', '50%', '0%' ] );

		rerender(
			<StaticSiteImportStageProgress
				session={ session( { state: 'finished' } ) }
				isFinished
				isPreview={ false }
			/>
		);
		expect( getFills() ).toEqual( [ '100%', '100%', '100%', '100%' ] );
		expect( screen.getByText( 'Ready' ) ).toBeVisible();
	} );
} );

describe( 'StaticSiteImportPreviewWindow', () => {
	test( 'shows the new site’s address once it is being built', () => {
		const siteUrl = 'https://new.example.com';
		const { rerender } = render(
			<StaticSiteImportPreviewWindow
				session={ session( { state: 'capturing', site_url: siteUrl } ) }
				sourceUrl="www.old.example.com"
			/>
		);
		expect( screen.getByText( 'old.example.com' ) ).toBeVisible();

		rerender(
			<StaticSiteImportPreviewWindow
				session={ session( { state: 'building', site_url: siteUrl } ) }
				sourceUrl="www.old.example.com"
			/>
		);
		expect( screen.getByText( 'new.example.com' ) ).toBeVisible();
	} );
} );
