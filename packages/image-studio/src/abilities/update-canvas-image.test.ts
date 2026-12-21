import { registerAbility } from '@wordpress/abilities';
import { dispatch, resolveSelect, select } from '@wordpress/data';
import { vi } from 'vitest';
import { registerUpdateCanvasImageAbility } from './update-canvas-image';

vi.mock( '@wordpress/abilities', () => ( {
	registerAbility: vi.fn(),
	registerAbilityCategory: vi.fn(),
} ) );

vi.mock( '../utils/tracking', () => ( {
	trackImageStudioError: vi.fn(),
	trackImageStudioImageGenerated: vi.fn(),
} ) );

const addNotice = vi.fn();
let callback: ( input: unknown ) => unknown;

async function showNotice( upgradeUrl?: unknown ) {
	await callback( {
		attachmentId: '7',
		url: 'https://example.com/image.png',
		notice: {
			type: 'low_credits_warning',
			message: 'Almost at your limit.',
			upgrade_url: upgradeUrl,
		},
	} );
}

describe( 'update-canvas-image low-credits notice', () => {
	beforeAll( async () => {
		// jsdom loads no images, so the preload would wait for its timeout.
		vi.stubGlobal(
			'Image',
			class {
				onload?: () => void;
				set src( _url: string ) {
					this.onload?.();
				}
			}
		);
		await registerUpdateCanvasImageAbility();
		callback = vi.mocked( registerAbility ).mock.calls[ 0 ][ 0 ].callback as typeof callback;
	} );

	beforeEach( () => {
		addNotice.mockClear();
		vi.mocked( dispatch ).mockReturnValue( {
			addNotice,
			setDraftIds: vi.fn(),
			setHasUpdatedMetadata: vi.fn(),
			setCanvasMetadata: vi.fn(),
			updateImageStudioCanvas: vi.fn(),
			saveEntityRecord: vi.fn(),
			invalidateResolution: vi.fn(),
		} as never );
		vi.mocked( select ).mockReturnValue( {
			getCanvasMetadata: () => ( {} ),
			getDraftIds: () => [],
			getOriginalAttachmentId: () => null,
		} as never );
		vi.mocked( resolveSelect ).mockReturnValue( { getEntityRecord: vi.fn() } as never );
	} );

	afterAll( () => {
		vi.unstubAllGlobals();
	} );

	it.each( [
		'javascript:alert(document.domain)',
		'data:text/html,<script>alert(1)</script>',
		'https://evil.example/',
		'',
		null,
		undefined,
	] )( 'shows the message without an Upgrade button for %j', async ( url ) => {
		await showNotice( url );

		expect( addNotice ).toHaveBeenCalledWith( 'Almost at your limit.', 'warning', undefined, true );
	} );

	// Tool calls reach the callback without schema validation.
	it.each( [ [ [ 'https://wordpress.com/' ] ], [ { href: 'https://wordpress.com/' } ], [ 42 ] ] )(
		'shows no notice for the non-string URL %j',
		async ( url ) => {
			await showNotice( url );

			expect( addNotice ).not.toHaveBeenCalled();
		}
	);

	it.each( [
		'https://wordpress.com/plans/example.com?source=image-studio',
		'https://jetpack.com/redirect/?source=jetpack-ai-yearly-tier-upgrade-nudge',
		`${ window.location.origin }/wp-admin/admin.php?page=my-jetpack#/add-jetpack-ai`,
	] )( 'shows an Upgrade button for %s', async ( url ) => {
		await showNotice( url );

		expect( addNotice ).toHaveBeenCalledWith(
			'Almost at your limit.',
			'warning',
			[ expect.objectContaining( { label: 'Upgrade', url } ) ],
			true
		);
	} );
} );
