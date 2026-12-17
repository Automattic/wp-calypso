import { select } from '@wordpress/data';
import { type Mock, vi } from 'vitest';
import { getEditorStateCallback } from '../callback';

vi.mock( '@wordpress/data', () => ( { select: vi.fn() } ) );

const mockedSelect = select as Mock;

function mockStores(
	postId: number | undefined,
	postType = 'page',
	attributes: Record< string, unknown > = { title: 'About' }
) {
	const stores: Record< string, unknown > = {
		'core/editor': {
			getCurrentPostId: () => postId,
			getCurrentPostType: () => postType,
			getEditedPostAttribute: ( attribute: string ) => attributes[ attribute ],
			getCurrentPostAttribute: ( attribute: string ) =>
				attribute === 'status' ? 'publish' : undefined,
		},
		core: {
			__experimentalGetDirtyEntityRecords: () => [
				{ kind: 'postType', name: 'page', key: 12, title: 'About' },
				{ kind: 'postType', name: 'wp_template_part', key: 'theme//header', title: 'Header' },
				{ kind: 'root', name: 'site', title: 'Site' },
			],
		},
	};

	mockedSelect.mockImplementation( ( store: string ) => stores[ store ] );
}

describe( 'getEditorStateCallback', () => {
	beforeEach( () => {
		vi.clearAllMocks();
	} );

	it( 'returns the open post with its saved status, and every unsaved record', () => {
		mockStores( 12 );

		// Strict: a field the post type lacks is left out, not set to `undefined`.
		expect( getEditorStateCallback() ).toStrictEqual( {
			result: {
				success: true,
				message: 'Read the editor state.',
				details: {
					open: { id: 12, type: 'page', title: 'About', status: 'publish' },
					unsavedChanges: [
						{ type: 'page', id: 12, title: 'About' },
						{ type: 'wp_template_part', id: 'theme//header', title: 'Header' },
						{ type: 'site', id: undefined, title: 'Site' },
					],
				},
			},
			returnToAgent: true,
		} );
	} );

	it( "includes a post's featured image, categories and tags as edited", () => {
		mockStores( 7, 'post', { title: 'News', featured_media: 12, categories: [ 3 ], tags: [] } );

		expect( getEditorStateCallback().result.details?.open ).toEqual( {
			id: 7,
			type: 'post',
			title: 'News',
			status: 'publish',
			featured_media: 12,
			categories: [ 3 ],
			tags: [],
		} );
	} );

	it( 'still lists the unsaved records when the editor has nothing open', () => {
		mockStores( undefined );

		expect( getEditorStateCallback().result.details ).toEqual( {
			open: null,
			unsavedChanges: expect.arrayContaining( [ { type: 'page', id: 12, title: 'About' } ] ),
		} );
	} );
} );
