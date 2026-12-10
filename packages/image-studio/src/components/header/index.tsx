import { cn } from '@automattic/agenttic-ui';
import { Button, DropdownMenu, Icon } from '@wordpress/components';
import { useKeyboardShortcut } from '@wordpress/compose';
import { useDispatch, useSelect } from '@wordpress/data';
import { Fragment, type Ref, useEffect } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import {
	chevronLeft,
	chevronRight,
	close,
	crop,
	external,
	flipHorizontal,
	flipVertical,
	redo,
	rotateLeft,
	rotateRight,
	undo,
} from '@wordpress/icons';
import { isAppleOS } from '@wordpress/keycodes';
import {
	type ImageStudioActions,
	ImageStudioEntryPoint,
	store as imageStudioStore,
} from '../../store';
import { type ImageStudioConfig, ImageStudioMode, ToolbarOption } from '../../types';
import { trackImageStudioToolClick } from '../../utils/tracking';
import { AltIcon } from '../icons/AltIcon';
import { LassoIcon } from '../icons/LassoIcon';
import type { ImageTransform } from '../../utils/image-edit-modifiers';
import './style.scss';

interface HeaderProps {
	leftContent?: React.ReactNode;
	isSaveable?: boolean;
	isSaving?: boolean;
	mode: ImageStudioMode;
	onSave?: () => void;
	onClose: () => void;
	onAnnotationUndo?: () => void;
	onAnnotationRedo?: () => void;
	onTransform?: ( transform: ImageTransform ) => void;
	isTransformSupported?: boolean;
	cropButtonRef?: Ref< HTMLButtonElement >;
	hasPendingAnnotations?: boolean;
	hasUndoneAnnotations?: boolean;
	setActiveToolbarOption: ( toolbarOption: ToolbarOption | null ) => void;
	activeToolbarOption: ToolbarOption | null;
	config: ImageStudioConfig;
	onClassicMediaEditorNavigation?: ( url: string ) => void;
	onNavigatePrevious?: () => void;
	onNavigateNext?: () => void;
	hasPreviousImage?: boolean;
	hasNextImage?: boolean;
}

export const Header = ( {
	leftContent,
	isSaveable = true,
	isSaving = false,
	mode,
	onSave,
	onClose,
	onAnnotationUndo,
	onAnnotationRedo,
	onTransform,
	isTransformSupported = true,
	cropButtonRef,
	setActiveToolbarOption,
	activeToolbarOption,
	config,
	hasPendingAnnotations,
	hasUndoneAnnotations,
	onClassicMediaEditorNavigation,
	onNavigatePrevious,
	onNavigateNext,
	hasPreviousImage = false,
	hasNextImage = false,
}: HeaderProps ) => {
	const {
		isAiProcessing,
		hasUpdatedMetadata,
		isAnnotationMode,
		hasDrafts,
		hasUnsavedChanges,
		entryPoint,
	} = useSelect( ( select ) => {
		const selectors = select(
			imageStudioStore
		) as unknown as import( '../../types/wordpress' ).CurriedImageStudioSelectors;
		return {
			isAiProcessing: selectors.getImageStudioAiProcessing(),
			hasUpdatedMetadata: selectors.getHasUpdatedMetadata(),
			isAnnotationMode: selectors.getIsAnnotationMode(),
			hasDrafts: selectors.getDraftIds().length > 0,
			hasUnsavedChanges: selectors.getHasUnsavedChanges(),
			entryPoint: selectors.getEntryPoint(),
		};
	}, [] );

	const { setAnnotationMode } = useDispatch( imageStudioStore ) as ImageStudioActions;

	const handleToolbarClick = ( toolbarOption: ToolbarOption ) => {
		const newActiveOption = toolbarOption === activeToolbarOption ? null : toolbarOption;

		setActiveToolbarOption( newActiveOption );

		if ( toolbarOption === ToolbarOption.Annotate ) {
			setAnnotationMode( newActiveOption === ToolbarOption.Annotate );
		} else {
			setAnnotationMode( false );
		}
	};

	// Keep the toolbar option in sync with the annotation mode when enabled from elsewhere
	useEffect( () => {
		if ( isAnnotationMode && activeToolbarOption !== ToolbarOption.Annotate ) {
			setActiveToolbarOption( ToolbarOption.Annotate );
		} else if ( ! isAnnotationMode && activeToolbarOption === ToolbarOption.Annotate ) {
			setActiveToolbarOption( null );
		}
	}, [ isAnnotationMode, activeToolbarOption, setActiveToolbarOption ] );

	const showTools = mode === ImageStudioMode.Edit;
	const showTitle = mode === ImageStudioMode.Generate;
	const showNavigationPill =
		mode === ImageStudioMode.Edit && !! config?.imageData?.filename && window.pagenow === 'upload';

	// Generate classic editor URL if we have an attachment ID
	const classicEditorUrl = config?.attachmentId
		? `post.php?post=${ config.attachmentId }&action=edit`
		: null;

	const modKeySymbol = isAppleOS() ? '⌘' : '^';
	const isNavDisabled = hasDrafts || hasUpdatedMetadata || isAiProcessing || isSaving;
	const isMediaLibraryDisabled = hasUnsavedChanges || isAiProcessing || isSaving;
	const isTransformDisabled =
		! isTransformSupported ||
		isAiProcessing ||
		isSaving ||
		isAnnotationMode ||
		activeToolbarOption === ToolbarOption.Crop;
	const transformMenuLabel = __( 'Rotate & flip', __i18n_text_domain__ );
	const transformUnsupportedReason = isTransformSupported
		? undefined
		: __( "This image format can't be rotated or flipped.", __i18n_text_domain__ );
	const isCropDisabled = ! isTransformSupported || isAiProcessing || isSaving;
	const cropLabel = __( 'Crop', __i18n_text_domain__ );
	const cropUnsupportedReason = isTransformSupported
		? undefined
		: __( "This image format can't be cropped.", __i18n_text_domain__ );
	const transformControls = [
		{
			name: 'rotate_left' as const,
			icon: rotateLeft,
			title: __( 'Rotate left', __i18n_text_domain__ ),
			transform: { type: 'rotate', direction: 'left' } as ImageTransform,
		},
		{
			name: 'rotate_right' as const,
			icon: rotateRight,
			title: __( 'Rotate right', __i18n_text_domain__ ),
			transform: { type: 'rotate', direction: 'right' } as ImageTransform,
		},
		{
			name: 'flip_horizontal' as const,
			icon: flipHorizontal,
			title: __( 'Flip horizontally', __i18n_text_domain__ ),
			transform: { type: 'flip', axis: 'horizontal' } as ImageTransform,
		},
		{
			name: 'flip_vertical' as const,
			icon: flipVertical,
			title: __( 'Flip vertically', __i18n_text_domain__ ),
			transform: { type: 'flip', axis: 'vertical' } as ImageTransform,
		},
	].map( ( { name, icon, title, transform } ) => ( {
		icon,
		title,
		isDisabled: isTransformDisabled,
		onClick: () => {
			if ( isTransformDisabled ) {
				return;
			}
			trackImageStudioToolClick( name );
			onTransform?.( transform );
		},
	} ) );

	// Helper function to get save button text based on entry point
	const getSaveButtonText = ( currentEntryPoint: ImageStudioEntryPoint | null ): string => {
		const effectiveEntryPoint = currentEntryPoint || ImageStudioEntryPoint.MediaLibrary;

		switch ( effectiveEntryPoint ) {
			case ImageStudioEntryPoint.EditorBlock:
			case ImageStudioEntryPoint.EditorSidebar:
			case ImageStudioEntryPoint.JetpackExternalMediaBlock:
			case ImageStudioEntryPoint.JetpackExternalMediaFeaturedImage:
			case ImageStudioEntryPoint.JetpackAIFeaturedImage:
				return __( 'Save & Apply', __i18n_text_domain__ );
			case ImageStudioEntryPoint.MediaLibrary:
			default:
				return __( 'Save', __i18n_text_domain__ );
		}
	};

	// Helper function to get save button label based on entry point
	const getSaveButtonLabel = ( currentEntryPoint: ImageStudioEntryPoint | null ): string => {
		const effectiveEntryPoint = currentEntryPoint || ImageStudioEntryPoint.MediaLibrary;

		switch ( effectiveEntryPoint ) {
			case ImageStudioEntryPoint.EditorBlock:
			case ImageStudioEntryPoint.EditorSidebar:
			case ImageStudioEntryPoint.JetpackExternalMediaBlock:
			case ImageStudioEntryPoint.JetpackExternalMediaFeaturedImage:
			case ImageStudioEntryPoint.JetpackAIFeaturedImage:
				return __( 'Save and apply image', __i18n_text_domain__ );
			case ImageStudioEntryPoint.MediaLibrary:
			default:
				return __( 'Save displayed image to Media Library', __i18n_text_domain__ );
		}
	};

	useKeyboardShortcut( 'mod+z', () => onAnnotationUndo?.(), {
		isDisabled: ! isAnnotationMode || ! hasPendingAnnotations,
	} );

	useKeyboardShortcut( 'mod+shift+z', () => onAnnotationRedo?.(), {
		isDisabled: ! isAnnotationMode || ! hasUndoneAnnotations,
	} );

	useKeyboardShortcut(
		'mod+left',
		( event ) => {
			event.preventDefault();
			event.stopPropagation();

			if ( ! hasPreviousImage || isNavDisabled ) {
				return;
			}

			onNavigatePrevious?.();
		},
		{
			bindGlobal: true,
		}
	);

	useKeyboardShortcut(
		'mod+right',
		( event ) => {
			event.preventDefault();
			event.stopPropagation();

			if ( ! hasNextImage || isNavDisabled ) {
				return;
			}

			onNavigateNext?.();
		},
		{
			bindGlobal: true,
		}
	);

	return (
		<div className="image-studio-header">
			<div className="image-studio-header__inner">
				<div className="image-studio-header__left">
					{ leftContent ? (
						leftContent
					) : (
						<h2
							className={ cn( 'components-modal__header-heading', 'image-studio-header__title', {
								'image-studio-sr-only': showTitle,
							} ) }
						>
							{ __( 'Jetpack Image Editor', __i18n_text_domain__ ) }
						</h2>
					) }
				</div>

				{ showNavigationPill && (
					<div className="image-studio-header__center">
						<div className="image-studio-header__navigation-pill">
							<Button
								variant="tertiary"
								icon={ chevronLeft }
								onClick={ onNavigatePrevious }
								disabled={ ! hasPreviousImage || isNavDisabled }
								label={ sprintf(
									/* translators: %s: modifier key (command or control) */
									__( 'Previous image %s←', __i18n_text_domain__ ),
									modKeySymbol
								) }
								showTooltip
								className="image-studio-header__nav-button"
							/>
							<span className="image-studio-header__filename">
								{ config?.imageData?.filename || __( 'Untitled', __i18n_text_domain__ ) }
							</span>
							<Button
								variant="tertiary"
								icon={ chevronRight }
								onClick={ onNavigateNext }
								disabled={ ! hasNextImage || isNavDisabled }
								label={ sprintf(
									/* translators: %s: modifier key (command or control) */
									__( 'Next image %s→', __i18n_text_domain__ ),
									modKeySymbol
								) }
								showTooltip
								className="image-studio-header__nav-button"
							/>
						</div>
					</div>
				) }

				<div className="image-studio-header__right">
					{ showTools && (
						<Fragment>
							{ isAnnotationMode && (
								<div className="image-studio-header__toolbar-group">
									<Button
										variant="tertiary"
										icon={ undo }
										onClick={ () => onAnnotationUndo?.() }
										label={ sprintf(
											/* translators: %s: modifier key (command or control) */
											__( 'Undo %sZ', __i18n_text_domain__ ),
											modKeySymbol
										) }
										disabled={ ! hasPendingAnnotations }
									/>
									<Button
										variant="tertiary"
										icon={ redo }
										onClick={ () => onAnnotationRedo?.() }
										label={ sprintf(
											/* translators: %s: modifier key (command or control) */
											__( 'Redo ⇧%sZ', __i18n_text_domain__ ),
											modKeySymbol
										) }
										disabled={ ! hasUndoneAnnotations }
									/>
								</div>
							) }
							<div className="image-studio-header__toolbar-group">
								<DropdownMenu
									icon={ rotateRight }
									// `label` sets the tooltip text; `toggleProps['aria-label']` keeps the button's name.
									label={ transformUnsupportedReason ?? transformMenuLabel }
									controls={ transformControls }
									toggleProps={ {
										variant: 'tertiary',
										'aria-label': transformMenuLabel,
										description: transformUnsupportedReason,
										showTooltip: true,
										accessibleWhenDisabled: ! isTransformSupported,
										disabled: isTransformDisabled,
										children: (
											<span className="image-studio-header__button-text">
												{ transformMenuLabel }
											</span>
										),
									} }
									menuProps={ {
										'aria-label': transformMenuLabel,
									} }
									popoverProps={ {
										className: 'image-studio-header__transform-popover',
										placement: 'bottom-start',
									} }
								/>
								<Button
									ref={ cropButtonRef }
									variant="tertiary"
									icon={ crop }
									// `label` sets the tooltip text; `aria-label` keeps the button's name.
									label={ cropUnsupportedReason ?? cropLabel }
									aria-label={ cropLabel }
									description={ cropUnsupportedReason }
									showTooltip
									disabled={ isCropDisabled }
									// Stays focusable so focus can return here after cropping.
									accessibleWhenDisabled
									isPressed={ activeToolbarOption === ToolbarOption.Crop }
									onClick={ () => {
										const isCurrentlyOpen = activeToolbarOption === ToolbarOption.Crop;
										trackImageStudioToolClick( 'crop', isCurrentlyOpen ? 'close' : 'open' );
										handleToolbarClick( ToolbarOption.Crop );
									} }
								>
									<span className="image-studio-header__button-text">{ cropLabel }</span>
								</Button>
								{ classicEditorUrl && onClassicMediaEditorNavigation && (
									<Button
										variant="tertiary"
										icon={ external }
										className="image-studio-classic-editor-link"
										label={
											isMediaLibraryDisabled
												? __(
														'Save or discard your changes to edit in the WordPress Media Library',
														__i18n_text_domain__
													)
												: __(
														'Edit this image in the WordPress Media Library (opens in a new tab)',
														__i18n_text_domain__
													)
										}
										showTooltip
										accessibleWhenDisabled
										disabled={ isMediaLibraryDisabled }
										onClick={ () => {
											// accessibleWhenDisabled keeps the button clickable, so guard here too.
											if ( isMediaLibraryDisabled ) {
												return;
											}
											trackImageStudioToolClick( 'media_library' );
											onClassicMediaEditorNavigation( classicEditorUrl );
										} }
									>
										<span className="image-studio-header__button-text">
											{ __( 'Media Library', __i18n_text_domain__ ) }
										</span>
									</Button>
								) }
								<Button
									variant="tertiary"
									icon={ <Icon icon={ LassoIcon } /> }
									label={ __( 'Select an area of the image to edit', __i18n_text_domain__ ) }
									onClick={ () => {
										trackImageStudioToolClick( 'annotate' );
										handleToolbarClick( ToolbarOption.Annotate );
									} }
									disabled={ isAiProcessing }
									isPressed={ activeToolbarOption === ToolbarOption.Annotate }
								>
									<span className="image-studio-header__button-text">
										{ __( 'Select', __i18n_text_domain__ ) }
									</span>
								</Button>
								<Button
									variant="tertiary"
									className={ cn( {
										'image-studio-toolbar-alt-button': hasUpdatedMetadata,
									} ) }
									icon={ <Icon icon={ AltIcon } /> }
									label={ __( 'View or edit information about the image', __i18n_text_domain__ ) }
									onClick={ () => {
										// Track whether we're opening or closing
										const isCurrentlyOpen = activeToolbarOption === ToolbarOption.AltText;
										trackImageStudioToolClick( 'alt_text', isCurrentlyOpen ? 'close' : 'open' );
										handleToolbarClick( ToolbarOption.AltText );
									} }
									disabled={ isAiProcessing }
									isPressed={ activeToolbarOption === ToolbarOption.AltText }
								>
									<span className="image-studio-header__button-text">
										{ __( 'Image Info', __i18n_text_domain__ ) }
									</span>
								</Button>
							</div>
							<Button
								variant="primary"
								disabled={ ! isSaveable || isSaving }
								isBusy={ isSaving }
								onClick={ onSave }
								label={ getSaveButtonLabel( entryPoint ) }
								text={
									isSaving ? __( 'Saving…', __i18n_text_domain__ ) : getSaveButtonText( entryPoint )
								}
							/>
						</Fragment>
					) }
					<Button
						icon={ <Icon icon={ close } /> }
						label={ __( 'Close image editor', __i18n_text_domain__ ) }
						onClick={ () => onClose() }
						disabled={ isSaving }
					/>
				</div>
			</div>
		</div>
	);
};
