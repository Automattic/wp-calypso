import { act, renderHook, waitFor } from '@testing-library/react';
import { sendMessage } from '../../standalone/messaging';
import useIframeClipping from '../use-iframe-clipping';

vi.mock( '../../standalone/messaging', () => ( {
	sendMessage: vi.fn(),
	receiveMessage: () => () => {},
} ) );

test( 'reports asynchronously mounted content even when animation frames are throttled', async () => {
	vi.spyOn( window, 'requestAnimationFrame' ).mockReturnValue( 1 );
	vi.spyOn( Element.prototype, 'getBoundingClientRect' ).mockReturnValue( {
		left: 500,
		top: 20,
		right: 900,
		bottom: 700,
	} as DOMRect );
	const { unmount } = renderHook( () => useIframeClipping( true, true ) );
	try {
		act( () => {
			const app = document.createElement( 'div' );
			app.className = 'wpnc-app';
			app.innerHTML = '<div class="wpnc-app__list-pane"></div>';
			document.body.append( app );
		} );
		await waitFor( () =>
			expect( sendMessage ).toHaveBeenCalledWith( {
				action: 'panelInsets',
				top: 12,
				left: 492,
				right: innerWidth - 908,
				bottom: innerHeight - 708,
			} )
		);
	} finally {
		unmount();
		document.querySelector( '.wpnc-app' )?.remove();
		vi.restoreAllMocks();
	}
} );
