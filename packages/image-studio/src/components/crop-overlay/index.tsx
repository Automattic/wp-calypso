import { Button, RangeControl } from '@wordpress/components';
import { useEffect, useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { flipHorizontal, flipVertical, rotateLeft, rotateRight } from '@wordpress/icons';
import { createImageEditorState, ImageEditorCanvas, useImageEditor } from '@wordpress/image-editor';
import { trackImageStudioToolClick } from '../../utils/tracking';
import { getImageEditModifiers } from './modifiers';
import type { ImageEditModifier } from '../../utils/image-edit-modifiers';
import './style.scss';

export interface CropOverlayProps {
	imageUrl: string;
	disabled?: boolean;
	onApply: ( modifiers: ImageEditModifier[] ) => void;
	onCancel: () => void;
	onImageError?: () => void;
}

const FULL_CROP_RECT = { x: 0, y: 0, width: 1, height: 1 };

export function CropOverlay( {
	imageUrl,
	disabled = false,
	onApply,
	onCancel,
	onImageError,
}: CropOverlayProps ) {
	const rootRef = useRef< HTMLDivElement >( null );
	const [ state, setState ] = useState( () => createImageEditorState() );
	const controller = useImageEditor( {
		state,
		onChange: ( next ) => setState( next ),
	} );
	const [ aspectRatioSlug, setAspectRatioSlug ] = useState( 'original' );

	const aspectRatios = [
		{ slug: 'original', label: __( 'Original', __i18n_text_domain__ ), value: undefined },
		{ slug: '1:1', label: __( 'Square', __i18n_text_domain__ ), value: 1 },
		{ slug: '4:3', label: '4:3', value: 4 / 3 },
		{ slug: '16:9', label: '16:9', value: 16 / 9 },
	];

	const transformButtons = [
		{
			name: 'rotate_left' as const,
			icon: rotateLeft,
			label: __( 'Rotate left', __i18n_text_domain__ ),
			onClick: () => controller.snapRotate90( -1 ),
		},
		{
			name: 'rotate_right' as const,
			icon: rotateRight,
			label: __( 'Rotate right', __i18n_text_domain__ ),
			onClick: () => controller.snapRotate90( 1 ),
		},
		{
			name: 'flip_horizontal' as const,
			icon: flipHorizontal,
			label: __( 'Flip horizontally', __i18n_text_domain__ ),
			isPressed: controller.state.flip.horizontal,
			onClick: () => controller.toggleFlip( 'horizontal' ),
		},
		{
			name: 'flip_vertical' as const,
			icon: flipVertical,
			label: __( 'Flip vertically', __i18n_text_domain__ ),
			isPressed: controller.state.flip.vertical,
			onClick: () => controller.toggleFlip( 'vertical' ),
		},
	];

	const modifiers = getImageEditModifiers( controller.state );
	const canApply = modifiers.length > 0;

	// Escape also closes the modal or opens the unsaved-changes prompt from a document
	// capture listener. Capturing on window runs first, so Escape only leaves crop mode.
	useEffect( () => {
		const handleKeyDown = ( event: KeyboardEvent ) => {
			if ( event.key !== 'Escape' || event.defaultPrevented || event.isComposing ) {
				return;
			}
			// A dialog opened over Image Studio (e.g. the unsaved-changes prompt) handles its own Escape.
			const targetModal =
				event.target instanceof Element
					? event.target.closest( '.components-modal__screen-overlay' )
					: null;
			if ( targetModal && ! targetModal.contains( rootRef.current ) ) {
				return;
			}
			// Popovers (e.g. dropdown menus) close themselves on Escape.
			if ( event.target instanceof Element && event.target.closest( '.components-popover' ) ) {
				return;
			}
			event.preventDefault();
			event.stopImmediatePropagation();
			onCancel();
		};
		window.addEventListener( 'keydown', handleKeyDown, true );
		return () => window.removeEventListener( 'keydown', handleKeyDown, true );
	}, [ onCancel ] );

	return (
		<div
			ref={ rootRef }
			className="image-studio-crop"
			role="group"
			aria-label={ __( 'Crop and rotate image', __i18n_text_domain__ ) }
		>
			<div className="image-studio-crop__cropper">
				<ImageEditorCanvas
					src={ imageUrl }
					controller={ controller }
					freeformCrop={ false }
					disabled={ disabled }
					onImageError={ onImageError }
				/>
			</div>
			<div className="image-studio-crop__controls">
				<div className="image-studio-crop__aspect-ratios">
					{ aspectRatios.map( ( aspectRatio ) => (
						<Button
							key={ aspectRatio.slug }
							variant="tertiary"
							size="compact"
							disabled={ disabled }
							isPressed={ aspectRatioSlug === aspectRatio.slug }
							onClick={ () => {
								setAspectRatioSlug( aspectRatio.slug );
								controller.setAspectRatio( aspectRatio.value );
								if ( aspectRatio.value === undefined ) {
									controller.setCropRect( FULL_CROP_RECT );
								}
							} }
						>
							{ aspectRatio.label }
						</Button>
					) ) }
				</div>
				<div className="image-studio-crop__transforms">
					{ transformButtons.map( ( button ) => (
						<Button
							key={ button.name }
							variant="tertiary"
							size="compact"
							icon={ button.icon }
							label={ button.label }
							showTooltip
							disabled={ disabled }
							isPressed={ button.isPressed }
							onClick={ () => {
								trackImageStudioToolClick( button.name );
								button.onClick();
							} }
						/>
					) ) }
				</div>
				<RangeControl
					className="image-studio-crop__zoom"
					__next40pxDefaultSize
					__nextHasNoMarginBottom
					label={ __( 'Zoom', __i18n_text_domain__ ) }
					hideLabelFromVision
					withInputField={ false }
					disabled={ disabled }
					min={ controller.minZoom }
					max={ controller.maxZoom }
					step={ 0.1 }
					value={ controller.state.zoom }
					onChange={ ( value ) => controller.setZoom( value ?? controller.minZoom ) }
				/>
				<div className="image-studio-crop__actions">
					<Button variant="tertiary" size="compact" onClick={ onCancel }>
						{ __( 'Cancel', __i18n_text_domain__ ) }
					</Button>
					<Button
						variant="primary"
						size="compact"
						disabled={ disabled || ! canApply }
						accessibleWhenDisabled
						onClick={ () => {
							if ( ! disabled && canApply ) {
								onApply( modifiers );
							}
						} }
					>
						{ __( 'Apply', __i18n_text_domain__ ) }
					</Button>
				</div>
			</div>
		</div>
	);
}
