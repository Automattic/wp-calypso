import { cn } from '@automattic/agenttic-ui';
import {
	__unstableAnimatePresence as AnimatePresence,
	__unstableMotion as motion,
} from '@wordpress/components';
import { useEffect, useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Canvas } from '../canvas';
import type { ReactNode } from 'react';
import './style.scss';

interface EditLayoutProps {
	image: ReactNode;
	overlay?: ReactNode;
	isAiProcessing: boolean;
	isTransforming?: boolean;
	isAiProcessed: boolean;
	isAnnotationSaving?: boolean;
	showProcessingOverlay?: boolean;
	canvasControls?: ReactNode;
	imageUrl?: string | null;
	isRenderedImageLoaded?: boolean;
	attachmentId?: number | null;
	isCurrentAttachmentAnnotated?: boolean;
	isCurrentAttachmentTransformed?: boolean;
	originalAttachmentId?: number | null;
}

export const EditLayout = ( {
	image,
	overlay,
	isAiProcessing,
	isTransforming = false,
	isAiProcessed,
	isAnnotationSaving = false,
	showProcessingOverlay = false,
	canvasControls,
	isRenderedImageLoaded = false,
	attachmentId,
	isCurrentAttachmentAnnotated,
	isCurrentAttachmentTransformed = false,
	originalAttachmentId,
	imageUrl,
}: EditLayoutProps ) => {
	const [ imageKey, setImageKey ] = useState< number | null >( originalAttachmentId ?? null );

	// Track the last loaded image URL for the placeholder
	const [ placeholderUrl, setPlaceholderUrl ] = useState< string | null >( null );
	// Tracks whether enter animation has started (exit animation completed)
	const [ exitTransitionComplete, setExitTransitionComplete ] = useState( false );

	const prevAttachmentId = useRef< typeof attachmentId >( null );

	// The image the last rotate, flip or revert started on, so a failed one announces nothing.
	const [ transformStartId, setTransformStartId ] = useState< number | null | undefined >();
	const wasTransformingRef = useRef( false );
	useEffect( () => {
		if ( isTransforming && ! wasTransformingRef.current ) {
			setTransformStartId( attachmentId ?? null );
		} else if ( isAiProcessing && ! isTransforming ) {
			setTransformStartId( undefined );
		}
		wasTransformingRef.current = isTransforming;
	}, [ isTransforming, isAiProcessing, attachmentId ] );
	const isLastEditTransform = transformStartId !== undefined;
	const didTransformChangeImage =
		isLastEditTransform && ( attachmentId ?? null ) !== transformStartId;

	const isAnnotatedImage = isCurrentAttachmentAnnotated || isAnnotationSaving;
	const isOriginalImage = attachmentId != null && attachmentId === originalAttachmentId;

	// Use attachmentId as key for non-annotated images to trigger cross fade between images
	// Use stable imageKey for annotated images to prevent fade during annotation flow
	const effectiveImageKey = isAnnotatedImage ? imageKey : attachmentId;

	useEffect( () => {
		// Only update the image key when the attachmentId changes, skipping annotated images
		const hasAttachmentChanged = !! attachmentId && prevAttachmentId.current !== attachmentId;

		if ( hasAttachmentChanged && ! isAnnotatedImage ) {
			setImageKey( attachmentId );
		}

		// Track the previous attachmentId
		prevAttachmentId.current = attachmentId;
	}, [ attachmentId, isCurrentAttachmentAnnotated, isAnnotationSaving ] );

	// Reset when image key changes (new transition begins)
	useEffect( () => {
		setExitTransitionComplete( false );
	}, [ effectiveImageKey ] );

	// Update placeholder when url is available and:
	// - Initial load or
	// - Exit animation has completed
	useEffect( () => {
		if ( ! imageUrl ) {
			return;
		}

		if ( ! placeholderUrl || exitTransitionComplete ) {
			setPlaceholderUrl( imageUrl );
		}
	}, [ imageUrl, placeholderUrl, exitTransitionComplete ] );

	// For annotated images, never show loading so that the transition from blob -> uploaded annotation is seamless
	const shouldShowLoading = ! isAnnotatedImage && ! isRenderedImageLoaded;

	return (
		<div className="image-studio-edit-layout">
			<div role="status" aria-live="polite" aria-atomic="true" className="image-studio-sr-only">
				{ isAnnotationSaving && __( 'Saving your annotation…', __i18n_text_domain__ ) }
				{ ! isAnnotationSaving &&
					isTransforming &&
					__( 'Updating your image…', __i18n_text_domain__ ) }
				{ ! isAnnotationSaving &&
					isAiProcessing &&
					! isTransforming &&
					__( 'AI is currently editing your image. Please wait.', __i18n_text_domain__ ) }
				{ ! isAnnotationSaving &&
					! isAiProcessing &&
					isCurrentAttachmentTransformed &&
					didTransformChangeImage &&
					__( 'Your image has been updated.', __i18n_text_domain__ ) }
				{ ! isAnnotationSaving &&
					! isAiProcessing &&
					isAiProcessed &&
					! isCurrentAttachmentTransformed &&
					! isLastEditTransform &&
					! isOriginalImage &&
					__( 'AI has finished editing your image.', __i18n_text_domain__ ) }
			</div>

			<Canvas fit="contain" overlay={ overlay } loading={ shouldShowLoading || isTransforming }>
				{ /* Hidden placeholder image to maintain layout dimensions during transitions */ }
				{ placeholderUrl && (
					<img
						src={ placeholderUrl }
						alt=""
						aria-hidden="true"
						className="image-studio-placeholder-image"
					/>
				) }
				<AnimatePresence mode="wait" onExitComplete={ () => setExitTransitionComplete( true ) }>
					<motion.div
						key={ effectiveImageKey }
						className={ cn( 'image-studio-image-container', {
							'image-studio-image-processing': showProcessingOverlay,
						} ) }
						initial={ { opacity: 0 } }
						animate={ {
							opacity: shouldShowLoading ? 0 : 1,
						} }
						exit={ { opacity: 0 } }
						transition={ { duration: 0.3 } }
					>
						{ image }
					</motion.div>
				</AnimatePresence>
				{ canvasControls }
			</Canvas>
		</div>
	);
};
