/**
 * @vitest-environment jsdom
 */
import { renderHook, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { useOpenPreviewWhenReady } from '../use-open-preview-when-ready';
import type { StaticSiteImportSession } from '@automattic/api-core';
import type { StaticSiteImport as StaticSiteImportState } from '@automattic/api-queries';

describe( 'useOpenPreviewWhenReady', () => {
	const shareUrl = 'https://busybears.wpcomstaging.com/?share=code';

	const moving: StaticSiteImportState = {
		status: 'moving',
		session: { state: 'capturing' } as StaticSiteImportSession,
	};
	const unread: StaticSiteImportState = { status: 'moving' };
	const finishedPreview: StaticSiteImportState = {
		status: 'finished',
		isPreview: true,
		previewUrl: shareUrl,
	};

	test.each( [
		{ name: 'opens a preview whose move finishes here', first: moving, opens: true },
		{
			name: 'stays on a preview that had already finished',
			first: finishedPreview,
			opens: false,
		},
		{
			name: 'stays on a finished preview whose session wasn’t read at first',
			first: unread,
			opens: false,
		},
	] )( '$name', async ( { first, opens } ) => {
		const assign = vi.fn();
		const originalLocation = window.location;
		Object.defineProperty( window, 'location', { value: { ...originalLocation, assign } } );

		const { rerender } = renderHook( ( siteImport ) => useOpenPreviewWhenReady( siteImport ), {
			initialProps: first,
		} );
		rerender( finishedPreview );

		await waitFor( () => expect( assign.mock.calls ).toEqual( opens ? [ [ shareUrl ] ] : [] ) );
		Object.defineProperty( window, 'location', { value: originalLocation } );
	} );
	test.each( [
		{
			name: 'keeps the progress up while a finished move looks up its preview',
			last: { status: 'finished', isLookingUpPreview: true },
			willOpen: true,
		},
		{
			name: 'keeps the progress up while the preview opens',
			last: finishedPreview,
			willOpen: true,
		},
		{
			name: 'shows the Overview once a finished move turns out not to be a preview',
			last: { status: 'finished', isPreview: false },
			willOpen: false,
		},
	] as { name: string; last: StaticSiteImportState; willOpen: boolean }[] )(
		'$name',
		( { last, willOpen } ) => {
			const assign = vi.fn();
			const originalLocation = window.location;
			Object.defineProperty( window, 'location', { value: { ...originalLocation, assign } } );

			const { result, rerender } = renderHook(
				( siteImport ) => useOpenPreviewWhenReady( siteImport ),
				{ initialProps: moving }
			);
			rerender( last );

			expect( result.current ).toBe( willOpen );
			Object.defineProperty( window, 'location', { value: originalLocation } );
		}
	);
} );
