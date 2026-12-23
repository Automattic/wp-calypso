/**
 * Applies deterministic image edits (rotate, flip, crop) with WordPress core's
 * `POST /wp/v2/media/<id>/edit` route and shows the new attachment as a draft, with no model call.
 */
import apiFetch from '@wordpress/api-fetch';
import { store as coreStore } from '@wordpress/core-data';
import { select, useDispatch } from '@wordpress/data';
import { useCallback, useEffect, useRef } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { store as imageStudioStore } from '../store';
import { ImageStudioMode } from '../types';
import { trackImageStudioError, trackImageStudioTransformApplied } from '../utils/tracking';
import type { ImageStudioActions } from '../store';
import type { CurriedImageStudioSelectors } from '../types/wordpress';
import type { ImageEditModifier } from '../utils/image-edit-modifiers';

interface EditedAttachmentResponse {
	id: number;
	source_url: string;
}

const getSelectors = () => select( imageStudioStore ) as unknown as CurriedImageStudioSelectors;

export function useTransform() {
	const isTransformingRef = useRef( false );
	// The modal unmounts on close, so this instance belongs to one open session.
	const isMountedRef = useRef( true );
	useEffect( () => {
		isMountedRef.current = true;
		return () => {
			isMountedRef.current = false;
		};
	}, [] );

	const {
		addNotice,
		setDraftIds,
		addTransformedAttachmentId,
		updateImageStudioCanvas,
		setImageStudioOriginalImageUrl,
		setImageStudioAiProcessing,
	} = useDispatch( imageStudioStore ) as ImageStudioActions;
	const { deleteEntityRecord } = useDispatch( coreStore ) as {
		deleteEntityRecord: (
			kind: string,
			name: string,
			id: number,
			query?: Record< string, unknown >,
			options?: { throwOnError?: boolean }
		) => Promise< void >;
	};

	const applyImageTransform = useCallback(
		async ( modifiers: ImageEditModifier[] ): Promise< boolean > => {
			if ( isTransformingRef.current || modifiers.length === 0 ) {
				return false;
			}

			// Read at call time so a click right after another edit uses the latest image.
			const selectors = getSelectors();
			const attachmentId =
				selectors.getImageStudioAttachmentId() ?? selectors.getOriginalAttachmentId();
			const imageUrl =
				selectors.getImageStudioCurrentImageUrl() ?? selectors.getImageStudioOriginalImageUrl();

			if ( ! attachmentId || ! imageUrl ) {
				addNotice(
					__( 'Could not edit the image. Please try again.', __i18n_text_domain__ ),
					'error'
				);
				return false;
			}

			// An empty title would blank the new attachment's title, so it is only sent when set.
			const canvasMetadata = selectors.getCanvasMetadata();
			const metadata = canvasMetadata
				? {
						...( canvasMetadata.title ? { title: canvasMetadata.title } : {} ),
						caption: canvasMetadata.caption ?? '',
						description: canvasMetadata.description ?? '',
						alt_text: canvasMetadata.alt_text ?? '',
					}
				: {};

			const fileId = selectors.getOriginalAttachmentId();
			// Image Studio is closing, was closed or moved to another file while the request ran.
			const isSessionOver = () =>
				! isMountedRef.current ||
				getSelectors().getIsExitConfirmed() ||
				getSelectors().getOriginalAttachmentId() !== fileId;

			isTransformingRef.current = true;
			setImageStudioAiProcessing( { source: 'transform', value: true } );
			try {
				const media = await apiFetch< EditedAttachmentResponse >( {
					path: `/wp/v2/media/${ attachmentId }/edit`,
					method: 'POST',
					data: {
						src: imageUrl,
						modifiers,
						...metadata,
					},
				} );

				if ( ! media?.id || ! media?.source_url ) {
					throw new Error( 'Image edit succeeded but returned no image.' );
				}

				// Exit cleanup or the file switch has already reset the drafts, so nothing else would delete this.
				if ( isSessionOver() ) {
					try {
						await deleteEntityRecord(
							'postType',
							'attachment',
							media.id,
							{ force: true },
							{ throwOnError: true }
						);
					} catch ( error ) {
						window.console?.error?.( '[Image Studio] Failed to delete edited image:', error );
						trackImageStudioError( {
							mode: ImageStudioMode.Edit,
							errorType: 'draft_cleanup_failed',
							attachmentId: media.id,
						} );
					}
					return false;
				}

				await setDraftIds( [ ...new Set( [ ...getSelectors().getDraftIds(), media.id ] ) ] );
				await addTransformedAttachmentId( media.id );
				await updateImageStudioCanvas( media.source_url, media.id, false );
				await setImageStudioOriginalImageUrl( media.source_url );
				trackImageStudioTransformApplied( modifiers );
				return true;
			} catch ( error ) {
				window.console?.error?.( error );
				trackImageStudioError( {
					mode: ImageStudioMode.Edit,
					errorType: 'transform_failed',
					attachmentId,
				} );
				if ( ! isSessionOver() ) {
					const errorCode = ( error as { code?: string } )?.code;
					// Core accepts the flip modifier from WordPress 6.9.
					const isFlipUnsupported =
						modifiers.some( ( modifier ) => modifier.type === 'flip' ) &&
						errorCode === 'rest_invalid_param';
					// Core returns the second code for any file its image editor can't load, not only unsupported formats.
					const isFormatUnsupported =
						errorCode === 'rest_cannot_edit_file_type' ||
						errorCode === 'rest_unknown_image_file_type';
					let message: string = __(
						'Could not edit the image. Please try again.',
						__i18n_text_domain__
					);
					if ( isFlipUnsupported ) {
						message = __(
							"This site's WordPress version can't flip images. Update WordPress to flip.",
							__i18n_text_domain__
						);
					} else if ( isFormatUnsupported ) {
						message = __( "This image format can't be edited.", __i18n_text_domain__ );
					}
					addNotice( message, 'error' );
				}
				return false;
			} finally {
				isTransformingRef.current = false;
				// After a close or file switch, the store may belong to a newer session with its own processing state.
				if ( ! isSessionOver() ) {
					setImageStudioAiProcessing( { source: 'transform', value: false } );
				}
			}
		},
		[
			addNotice,
			addTransformedAttachmentId,
			deleteEntityRecord,
			setDraftIds,
			setImageStudioAiProcessing,
			setImageStudioOriginalImageUrl,
			updateImageStudioCanvas,
		]
	);

	return { applyImageTransform };
}
