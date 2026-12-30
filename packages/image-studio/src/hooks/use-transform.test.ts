import { renderHook } from '@testing-library/react';
import apiFetch from '@wordpress/api-fetch';
import { type Mock, vi } from 'vitest';
import { trackImageStudioError, trackImageStudioTransformApplied } from '../utils/tracking';
import { useTransform } from './use-transform';
import type { ImageEditModifier } from '../utils/image-edit-modifiers';

let mockSelectorState: {
	isExitConfirmed: boolean;
	attachmentId: number | null;
	originalAttachmentId: number | null;
	currentImageUrl: string | null;
	originalImageUrl: string | null;
	draftIds: number[];
	canvasMetadata: Record< string, string | null > | null;
};

const mockAddNotice = vi.fn();
const mockSetDraftIds = vi.fn();
const mockAddTransformedAttachmentId = vi.fn();
const mockUpdateImageStudioCanvas = vi.fn();
const mockSetImageStudioOriginalImageUrl = vi.fn();
const mockSetImageStudioAiProcessing = vi.fn();
const mockDeleteEntityRecord = vi.fn();

vi.mock( '@wordpress/api-fetch', () => ( { default: vi.fn() } ) );

vi.mock( '@wordpress/data', () => ( {
	select: vi.fn( ( store ) =>
		store === 'core'
			? {}
			: {
					getIsExitConfirmed: () => mockSelectorState.isExitConfirmed,
					getImageStudioAttachmentId: () => mockSelectorState.attachmentId,
					getOriginalAttachmentId: () => mockSelectorState.originalAttachmentId,
					getImageStudioCurrentImageUrl: () => mockSelectorState.currentImageUrl,
					getImageStudioOriginalImageUrl: () => mockSelectorState.originalImageUrl,
					getDraftIds: () => mockSelectorState.draftIds,
					getCanvasMetadata: () => mockSelectorState.canvasMetadata,
				}
	),
	useDispatch: vi.fn( ( store ) => ( {
		deleteEntityRecord: store === 'core' ? mockDeleteEntityRecord : undefined,
		addNotice: mockAddNotice,
		setDraftIds: mockSetDraftIds,
		addTransformedAttachmentId: mockAddTransformedAttachmentId,
		updateImageStudioCanvas: mockUpdateImageStudioCanvas,
		setImageStudioOriginalImageUrl: mockSetImageStudioOriginalImageUrl,
		setImageStudioAiProcessing: mockSetImageStudioAiProcessing,
	} ) ),
} ) );

vi.mock( '@wordpress/core-data', () => ( {
	store: 'core',
} ) );

vi.mock( '../utils/tracking', () => ( {
	trackImageStudioError: vi.fn(),
	trackImageStudioTransformApplied: vi.fn(),
} ) );

vi.mock( '@wordpress/i18n', () => ( {
	__: ( str: string ) => str,
} ) );

vi.mock( '../store', () => ( {
	store: 'image-studio',
} ) );

const mockApiFetch = apiFetch as unknown as Mock;
const mockTrackImageStudioError = trackImageStudioError as Mock;

const ROTATE_RIGHT: ImageEditModifier[] = [ { type: 'rotate', args: { angle: 90 } } ];
const FLIP_HORIZONTAL: ImageEditModifier[] = [
	{ type: 'flip', args: { flip: { horizontal: true, vertical: false } } },
];

describe( 'useTransform', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		vi.spyOn( window.console, 'error' ).mockImplementation( () => {} );
		mockSelectorState = {
			isExitConfirmed: false,
			attachmentId: 42,
			originalAttachmentId: 10,
			currentImageUrl: 'https://example.com/current.png',
			originalImageUrl: 'https://example.com/original.png',
			draftIds: [ 41 ],
			canvasMetadata: { title: 'Title', caption: '', description: null, alt_text: 'Alt' },
		};
	} );

	it( 'sends combined modifiers unchanged in one request and shows the new draft', async () => {
		mockApiFetch.mockResolvedValue( { id: 99, source_url: 'https://example.com/edited.png' } );
		const modifiers: ImageEditModifier[] = [
			{ type: 'flip', args: { flip: { horizontal: true, vertical: false } } },
			{ type: 'rotate', args: { angle: 270 } },
			{ type: 'crop', args: { left: 10, top: 20, width: 50, height: 40 } },
		];

		const { result } = renderHook( () => useTransform() );
		const succeeded = await result.current.applyImageTransform( modifiers );

		expect( succeeded ).toBe( true );

		expect( mockApiFetch ).toHaveBeenCalledTimes( 1 );
		expect( mockApiFetch ).toHaveBeenCalledWith( {
			path: '/wp/v2/media/42/edit',
			method: 'POST',
			data: {
				src: 'https://example.com/current.png',
				modifiers,
				title: 'Title',
				caption: '',
				description: '',
				alt_text: 'Alt',
			},
		} );
		expect( mockSetDraftIds ).toHaveBeenCalledWith( [ 41, 99 ] );
		expect( mockAddTransformedAttachmentId ).toHaveBeenCalledWith( 99 );
		expect( mockUpdateImageStudioCanvas ).toHaveBeenCalledWith(
			'https://example.com/edited.png',
			99,
			false
		);
		expect( mockSetImageStudioOriginalImageUrl ).toHaveBeenCalledWith(
			'https://example.com/edited.png'
		);
		expect( trackImageStudioTransformApplied ).toHaveBeenCalledWith( modifiers );
		expect( mockSetImageStudioAiProcessing ).toHaveBeenNthCalledWith( 1, {
			source: 'transform',
			value: true,
		} );
		expect( mockSetImageStudioAiProcessing ).toHaveBeenLastCalledWith( {
			source: 'transform',
			value: false,
		} );
		expect( mockAddNotice ).not.toHaveBeenCalled();
	} );

	it( 'does nothing when given an empty modifier list', async () => {
		const { result } = renderHook( () => useTransform() );
		await result.current.applyImageTransform( [] );

		expect( mockApiFetch ).not.toHaveBeenCalled();
		expect( mockSetImageStudioAiProcessing ).not.toHaveBeenCalled();
		expect( mockAddNotice ).not.toHaveBeenCalled();
	} );

	it( 'falls back to the original attachment before the first edit', async () => {
		mockSelectorState.attachmentId = null;
		mockSelectorState.currentImageUrl = null;
		mockApiFetch.mockResolvedValue( { id: 99, source_url: 'https://example.com/edited.png' } );

		const { result } = renderHook( () => useTransform() );
		await result.current.applyImageTransform( FLIP_HORIZONTAL );

		expect( mockApiFetch ).toHaveBeenCalledWith(
			expect.objectContaining( {
				path: '/wp/v2/media/10/edit',
				data: expect.objectContaining( { src: 'https://example.com/original.png' } ),
			} )
		);
	} );

	it( 'shows an error notice, tracks the failure and keeps the canvas when the request fails', async () => {
		mockApiFetch.mockRejectedValue( { code: 'rest_image_rotation_failed' } );

		const { result } = renderHook( () => useTransform() );
		const succeeded = await result.current.applyImageTransform( ROTATE_RIGHT );

		expect( succeeded ).toBe( false );

		expect( mockAddNotice ).toHaveBeenCalledWith(
			'Could not edit the image. Please try again.',
			'error'
		);
		expect( mockTrackImageStudioError ).toHaveBeenCalledWith( {
			mode: 'edit',
			errorType: 'transform_failed',
			attachmentId: 42,
		} );
		expect( trackImageStudioTransformApplied ).not.toHaveBeenCalled();
		expect( mockSetDraftIds ).not.toHaveBeenCalled();
		expect( mockAddTransformedAttachmentId ).not.toHaveBeenCalled();
		expect( mockUpdateImageStudioCanvas ).not.toHaveBeenCalled();
		expect( mockSetImageStudioAiProcessing ).toHaveBeenLastCalledWith( {
			source: 'transform',
			value: false,
		} );
	} );

	it( 'ignores a second edit while one is in flight', async () => {
		let resolveRequest: ( value: unknown ) => void = () => {};
		mockApiFetch.mockReturnValue( new Promise( ( resolve ) => ( resolveRequest = resolve ) ) );

		const { result } = renderHook( () => useTransform() );
		const first = result.current.applyImageTransform( ROTATE_RIGHT );
		await result.current.applyImageTransform( ROTATE_RIGHT );

		expect( mockApiFetch ).toHaveBeenCalledTimes( 1 );

		resolveRequest( { id: 99, source_url: 'https://example.com/edited.png' } );
		await first;

		mockApiFetch.mockResolvedValue( { id: 100, source_url: 'https://example.com/edited-2.png' } );
		await result.current.applyImageTransform( FLIP_HORIZONTAL );

		expect( mockApiFetch ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'deletes the new attachment when exit starts during the request', async () => {
		mockApiFetch.mockImplementation( async () => {
			mockSelectorState.isExitConfirmed = true;
			return { id: 99, source_url: 'https://example.com/edited.png' };
		} );

		const { result } = renderHook( () => useTransform() );
		await result.current.applyImageTransform( ROTATE_RIGHT );

		expect( mockDeleteEntityRecord ).toHaveBeenCalledWith(
			'postType',
			'attachment',
			99,
			{ force: true },
			{ throwOnError: true }
		);
		expect( mockSetDraftIds ).not.toHaveBeenCalled();
		expect( mockAddTransformedAttachmentId ).not.toHaveBeenCalled();
		expect( mockUpdateImageStudioCanvas ).not.toHaveBeenCalled();
		expect( mockAddNotice ).not.toHaveBeenCalled();
		expect( mockSetImageStudioAiProcessing ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'deletes the new attachment when navigation switches files during the request', async () => {
		mockApiFetch.mockImplementation( async () => {
			mockSelectorState.originalAttachmentId = 20;
			return { id: 99, source_url: 'https://example.com/edited.png' };
		} );

		const { result } = renderHook( () => useTransform() );
		await result.current.applyImageTransform( ROTATE_RIGHT );

		expect( mockDeleteEntityRecord ).toHaveBeenCalledWith(
			'postType',
			'attachment',
			99,
			{ force: true },
			{ throwOnError: true }
		);
		expect( mockSetDraftIds ).not.toHaveBeenCalled();
		expect( mockUpdateImageStudioCanvas ).not.toHaveBeenCalled();
		expect( trackImageStudioTransformApplied ).not.toHaveBeenCalled();
		expect( mockSetImageStudioAiProcessing ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'leaves a reopened session alone and deletes the new attachment', async () => {
		let resolveRequest: ( value: unknown ) => void = () => {};
		mockApiFetch.mockReturnValue( new Promise( ( resolve ) => ( resolveRequest = resolve ) ) );

		const { result, unmount } = renderHook( () => useTransform() );
		const pending = result.current.applyImageTransform( ROTATE_RIGHT );
		unmount();
		renderHook( () => useTransform() );

		resolveRequest( { id: 99, source_url: 'https://example.com/edited.png' } );
		await pending;

		expect( mockDeleteEntityRecord ).toHaveBeenCalledWith(
			'postType',
			'attachment',
			99,
			{ force: true },
			{ throwOnError: true }
		);
		expect( mockSetDraftIds ).not.toHaveBeenCalled();
		expect( mockUpdateImageStudioCanvas ).not.toHaveBeenCalled();
		expect( mockSetImageStudioAiProcessing ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'explains that flipping needs a newer WordPress when core rejects a flip modifier', async () => {
		mockApiFetch.mockRejectedValue( { code: 'rest_invalid_param' } );

		const { result } = renderHook( () => useTransform() );
		await result.current.applyImageTransform( FLIP_HORIZONTAL );

		expect( mockAddNotice ).toHaveBeenCalledWith(
			"This site's WordPress version can't flip images. Update WordPress to flip.",
			'error'
		);
	} );

	it( 'shows the generic error for rest_invalid_param when no flip modifier was sent', async () => {
		mockApiFetch.mockRejectedValue( { code: 'rest_invalid_param' } );

		const { result } = renderHook( () => useTransform() );
		await result.current.applyImageTransform( ROTATE_RIGHT );

		expect( mockAddNotice ).toHaveBeenCalledWith(
			'Could not edit the image. Please try again.',
			'error'
		);
	} );

	it.each( [ 'rest_cannot_edit_file_type', 'rest_unknown_image_file_type' ] )(
		'explains that the format is unsupported when core returns %s',
		async ( code ) => {
			mockApiFetch.mockRejectedValue( { code } );

			const { result } = renderHook( () => useTransform() );
			await result.current.applyImageTransform( ROTATE_RIGHT );

			expect( mockAddNotice ).toHaveBeenCalledWith( "This image format can't be edited.", 'error' );
		}
	);

	it( 'shows an error notice when there is no attachment to edit', async () => {
		mockSelectorState.attachmentId = null;
		mockSelectorState.originalAttachmentId = null;

		const { result } = renderHook( () => useTransform() );
		await result.current.applyImageTransform( ROTATE_RIGHT );

		expect( mockApiFetch ).not.toHaveBeenCalled();
		expect( mockAddNotice ).toHaveBeenCalledWith(
			'Could not edit the image. Please try again.',
			'error'
		);
	} );
} );
