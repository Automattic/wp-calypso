import { render, screen } from '@testing-library/react';
import { InteractiveUiSurfaces } from '../surfaces';
import type { InteractiveUiPresentation } from '../use-interactive-ui';
import type { ReactNode } from 'react';

/** A message with one surface, which the renderer can't show. */
function renderFailedSurface( surfaceId: string ): void {
	const presentation = {
		runtime: { getSurfaceIds: () => [ surfaceId ], getSurface: () => ( {} ) },
		renderer: {
			InteractiveUiSurface: ( { fallback }: { fallback: ReactNode } ) => fallback,
		},
		staleSurfaceIds: new Set(),
		rejectedMessageIds: new Set(),
		restoredMessageIds: new Set(),
	} as unknown as InteractiveUiPresentation;

	render( <InteractiveUiSurfaces messageId="message-1" presentation={ presentation } /> );
}

describe( 'InteractiveUiSurfaces', () => {
	it.each( [
		[ 'to ask again', 'card-1', 'Couldn’t show this. Try asking again.' ],
		[
			'that a change was saved, not to ask for it again',
			'site-changes-1',
			'The change was saved, but its details can’t be shown.',
		],
	] )( 'says %s when a surface can’t be shown', ( _case, surfaceId, notice ) => {
		renderFailedSurface( surfaceId );

		expect( screen.getByRole( 'status' ) ).toHaveTextContent( notice );
	} );
} );
