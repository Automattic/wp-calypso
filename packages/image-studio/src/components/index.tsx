import { CreditsMeter, useAgentTraceIds } from '@automattic/agents-manager';
import { getAgentManager, useAgentChat, UseAgentChatConfig } from '@automattic/agenttic-client';
import { AgentUI, cn, ThinkingMessage } from '@automattic/agenttic-ui';
import {
	__unstableAnimatePresence as AnimatePresence,
	Modal,
	__unstableMotion as motion,
	VisuallyHidden,
} from '@wordpress/components';
import { useMediaQuery, withInstanceId } from '@wordpress/compose';
import { store as coreStore } from '@wordpress/core-data';
import { useDispatch, useSelect } from '@wordpress/data';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { useAgentConfig } from '../hooks/use-agent-config';
import { useAiCredits, type AiCreditsState } from '../hooks/use-ai-credits';
import { useAnnotation } from '../hooks/use-annotation';
import { useBeforeUnload } from '../hooks/use-beforeunload';
import { useDeletePermanently } from '../hooks/use-delete-permanently';
import { useDraftCleanup } from '../hooks/use-draft-cleanup';
import { useErrorNotice } from '../hooks/use-error-notice';
import { useImageLoaded } from '../hooks/use-image-loaded';
import { useImageStudioAgentSync } from '../hooks/use-image-studio-agent-sync';
import { useImageStudioErrorTracking } from '../hooks/use-image-studio-error-tracking';
import { useImageStudioFeedback } from '../hooks/use-image-studio-feedback';
import { useImageStudioMessageDisplay } from '../hooks/use-image-studio-message-display';
import { useImageStudioSuggestions } from '../hooks/use-image-studio-suggestions';
import { useImageUrl } from '../hooks/use-image-url';
import { useRevertToOriginal } from '../hooks/use-revert-to-original';
import { useSaveShortcut } from '../hooks/use-save-shortcut';
import { useTransform } from '../hooks/use-transform';
import { useUnsavedChangesConfirmation } from '../hooks/use-unsaved-changes-confirmation';
import { type ImageStudioActions, store as imageStudioStore } from '../store';
import {
	ImageStudioMode,
	type ImageStudioProps,
	type MediaAttachment,
	ToolbarOption,
} from '../types';
import { defaultAgentConfigFactory } from '../utils/agent-config';
import { canEditImageMimeType } from '../utils/image-edit-modifiers';
import { trackImageStudioError, trackImageStudioPromptSent } from '../utils/tracking';
import AnnotationCanvas from './annotation-canvas';
import { AspectRatioPicker } from './aspect-ratio-picker';
import { CanvasControls } from './canvas-controls';
import { ConfirmationDialog } from './confirmation-dialog';
import { LazyCropOverlay } from './crop-overlay/lazy';
import { EditLayout } from './edit-layout';
import { Footer } from './footer';
import { GenerateLayout } from './generate-layout';
import { Header } from './header';
import LoadingSpinner from './loading-spinner';
import { ImageStudioNotice } from './notice';
import { ImageStudioAltTextSidebar } from './sidebar';
import { StylePicker } from './style-picker';
import type { ImageEditModifier } from '../utils/image-edit-modifiers';
import './style.scss';

// Revert also edits the canvas without the agent, so it gets the same non-AI loading state.
const selectIsTransforming = ( selectors: {
	getIsImageStudioAiProcessingSource: ( source: string ) => boolean;
} ) =>
	selectors.getIsImageStudioAiProcessingSource( 'transform' ) ||
	selectors.getIsImageStudioAiProcessingSource( 'revert' );

function ImageStudioAgentChat( {
	agentConfig: agentConfigProp,
	attachmentId,
	mode,
	onChatSubmit,
	credits,
	hideSuggestions = false,
}: {
	agentConfig: UseAgentChatConfig;
	attachmentId?: number;
	mode: ImageStudioMode;
	onChatSubmit?: () => Promise< void > | void;
	credits: AiCreditsState;
	hideSuggestions?: boolean;
} ) {
	const {
		notice: creditsNotice,
		announcement: creditsAnnouncement,
		isLimitReached,
		isLoading: isCheckingCredits,
		meter: creditsMeter,
		onTaskUpdate: onCreditsTaskUpdate,
		beforeSubmit: creditsBeforeSubmit,
	} = credits;
	const agentChatProps = useAgentChat( {
		...agentConfigProp,
		onTaskUpdate: ( update ) => {
			onCreditsTaskUpdate( update );
			return agentConfigProp.onTaskUpdate?.( update );
		},
	} );
	const { addNotice } = useDispatch( imageStudioStore );
	// Storing the input value for detecting when it is cleared
	const [ inputValue, setInputValue ] = useState( '' );

	const isAnnotationSaving = useSelect( ( select ) => {
		return select( imageStudioStore ).getIsAnnotationSaving();
	}, [] );

	const isAiProcessing = useSelect( ( select ) => {
		return select( imageStudioStore ).getImageStudioAiProcessing();
	}, [] );

	const isTransforming = useSelect( ( select ) => {
		return selectIsTransforming( select( imageStudioStore ) );
	}, [] );

	useEffect( () => {
		return () => {
			// When the component unmounts, abort any ongoing requests
			// If the modal is opened and closed quickly, it may be unmounted before the agent initialization completes.
			const agentManager = getAgentManager();
			if ( agentManager.hasAgent( agentConfigProp.agentId ) ) {
				agentChatProps?.abortCurrentRequest?.();
			}
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps -- We only want to run this effect on mount, and clear on unmount. Hence we must keep the dependencies empty.
	}, [] );

	useImageStudioAgentSync( agentChatProps );

	const displayMessages = useImageStudioMessageDisplay( agentChatProps?.messages );

	let placeholder: string;
	if ( mode === ImageStudioMode.Edit ) {
		placeholder = __( 'Describe what you want to add, remove, or replace…', __i18n_text_domain__ );
	} else {
		placeholder = __( 'Describe your image', __i18n_text_domain__ );
	}

	const { handleSuggestionClick, isLoadingSuggestions, abortSuggestionsLoading } =
		useImageStudioSuggestions( {
			registerSuggestions: agentChatProps.registerSuggestions,
			clearSuggestions: agentChatProps.clearSuggestions,
			messages: displayMessages,
			mode,
			inputValue,
			disabled: isLimitReached,
		} );

	const handleSubmit = useCallback(
		async ( message: string ) => {
			if ( isLoadingSuggestions ) {
				abortSuggestionsLoading();
			}

			try {
				await onChatSubmit?.();
			} catch ( error ) {
				trackImageStudioError( {
					mode,
					errorType: 'preparation_failed',
					attachmentId,
				} );

				addNotice( __( 'Failed to send message.', __i18n_text_domain__ ), 'error' );

				// Abort if onChatSubmit errors
				return;
			}

			trackImageStudioPromptSent( {
				mode,
				messageLength: message?.length || 0,
			} );

			await agentChatProps.onSubmit?.( message );
		},
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[ agentChatProps, onChatSubmit, mode ]
	);

	const { error: agentError, ...agentUiProps } = agentChatProps;

	useImageStudioErrorTracking( agentError, mode, attachmentId );
	useErrorNotice( agentError, addNotice, mode );

	const isProcessing = agentChatProps.isProcessing || isAnnotationSaving || isAiProcessing;
	// A rotate or flip shows the canvas spinner instead of "Thinking…"; the input stays disabled below.
	const isChatProcessing =
		agentChatProps.isProcessing || isAnnotationSaving || ( isAiProcessing && ! isTransforming );

	const progressPhase = ( agentChatProps as unknown as { progressPhase?: string } ).progressPhase;
	const isFinalizingPhase = progressPhase === 'uploading';

	const isStopDisabled = isFinalizingPhase || isAnnotationSaving || isTransforming;

	const suggestionsComponent = isLoadingSuggestions ? (
		<div className="image-studio-suggestions-loading">
			<ThinkingMessage content={ __( 'Generating suggestions…', __i18n_text_domain__ ) } />
		</div>
	) : (
		<AgentUI.Suggestions />
	);

	return (
		<>
			{ /* Mounted empty: a live region announces what changes after it is in the page. */ }
			<VisuallyHidden role="status">{ creditsAnnouncement }</VisuallyHidden>
			<AgentUI.Container
				{ ...agentUiProps }
				messages={ displayMessages as any }
				variant="embedded"
				placeholder={ placeholder }
				className="image-studio-agent agenttic dark"
				onSubmit={ handleSubmit }
				onStop={ agentChatProps.abortCurrentRequest }
				isProcessing={ isChatProcessing }
				thinkingMessage={ agentChatProps.progressMessage ?? undefined }
				inputValue={ inputValue }
				onInputChange={ setInputValue }
				onSuggestionClick={ handleSuggestionClick }
				maxInputLength={ 1000 }
				notice={ creditsNotice }
				beforeSubmit={ () => ! isTransforming && creditsBeforeSubmit() }
				trailingActions={
					creditsMeter && (
						<CreditsMeter
							status={ creditsMeter.status }
							action={ creditsMeter.action }
							secondaryAction={ creditsMeter.secondaryAction }
							purchaseHint={ creditsMeter.purchaseHint }
							isOpen={ creditsMeter.isOpen }
							onToggle={ creditsMeter.onToggle }
						/>
					)
				}
			>
				<AgentUI.ConversationView showHeader={ false }>
					<AgentUI.Messages />
					<AgentUI.Footer>
						{ /* Suggestions load during the credits check but wait for it to show, so they never flash and vanish. */ }
						{ ! hideSuggestions && ! isLimitReached && ! isCheckingCredits && suggestionsComponent }
						<AgentUI.Notice />
						{ /* Stacked puts the pickers on the same row as the credits meter and send button. */ }
						<AgentUI.Input
							layout="stacked"
							disabled={ isStopDisabled ? true : undefined }
							leadingActions={
								<>
									{ mode === ImageStudioMode.Generate && (
										<AspectRatioPicker disabled={ isProcessing } mode={ mode } />
									) }
									<StylePicker disabled={ isProcessing } mode={ mode } />
								</>
							}
						/>
					</AgentUI.Footer>
				</AgentUI.ConversationView>
			</AgentUI.Container>
		</>
	);
}

const ImageStudioAgentUIComponent = ( {
	agentConfig,
	attachmentId,
	modalOpenKey,
	onChatSubmit,
	mode,
	credits,
	hideSuggestions,
}: {
	agentConfig: UseAgentChatConfig;
	attachmentId?: number;
	modalOpenKey?: number;
	onChatSubmit?: () => void;
	mode: ImageStudioMode;
	credits: AiCreditsState;
	hideSuggestions?: boolean;
} ) => {
	return (
		<ImageStudioAgentChat
			key={ `agentchat-${ modalOpenKey || 'default' }` }
			agentConfig={ agentConfig }
			attachmentId={ attachmentId }
			mode={ mode }
			onChatSubmit={ onChatSubmit }
			credits={ credits }
			hideSuggestions={ hideSuggestions }
		/>
	);
};

const ImageStudioAgentUI = memo( ImageStudioAgentUIComponent );

const ImageStudioContent = withInstanceId(
	( {
		onSave,
		onDiscard,
		onExit,
		onClassicMediaEditorNavigation,
		onNavigatePrevious,
		onNavigateNext,
		hasPreviousImage,
		hasNextImage,
		className,
		config,
		modalOpenKey,
		agentConfigFactory = defaultAgentConfigFactory,
	}: Omit< ImageStudioProps, 'image' > & {
		instanceId: string | number;
		modalOpenKey?: number;
	} ) => {
		const {
			isAiProcessing,
			isTransforming,
			isAnnotationSaving,
			displayImageUrl,
			originalImageUrl,
			isAnnotationMode,
			attachmentId,
			isCurrentAttachmentAnnotated,
			isCurrentAttachmentTransformed,
			isTransformSupported,
			hasUnsavedChanges,
			originalAttachmentId,
			isSidebarOpen,
		} = useSelect( ( select ) => {
			const selectors = select( imageStudioStore );
			const currentAttachmentId = selectors.getImageStudioAttachmentId();
			const annotatedAttachmentIds = selectors.getAnnotatedAttachmentIds();
			const transformedAttachmentIds = selectors.getTransformedAttachmentIds();
			const editableAttachmentId = currentAttachmentId ?? selectors.getOriginalAttachmentId();
			const editableAttachment = editableAttachmentId
				? ( select( coreStore ).getEntityRecord(
						'postType',
						'attachment',
						editableAttachmentId
					) as MediaAttachment | undefined )
				: undefined;
			return {
				isAiProcessing: selectors.getImageStudioAiProcessing(),
				isTransforming: selectIsTransforming( selectors ),
				displayImageUrl: selectors.getImageStudioCurrentImageUrl(),
				originalImageUrl: selectors.getImageStudioOriginalImageUrl(),
				isAnnotationMode: selectors.getIsAnnotationMode(),
				attachmentId: currentAttachmentId,
				isAnnotationSaving: selectors.getIsAnnotationSaving(),
				isCurrentAttachmentAnnotated:
					currentAttachmentId !== null && annotatedAttachmentIds.includes( currentAttachmentId ),
				isCurrentAttachmentTransformed:
					currentAttachmentId !== null && transformedAttachmentIds.includes( currentAttachmentId ),
				isTransformSupported: canEditImageMimeType( editableAttachment?.mime_type ),
				hasUnsavedChanges: selectors.getHasUnsavedChanges(),
				originalAttachmentId: selectors.getOriginalAttachmentId(),
				isSidebarOpen: selectors.getIsSidebarOpen(),
			};
		}, [] );

		const { addNotice, setIsSidebarOpen } = useDispatch( imageStudioStore ) as ImageStudioActions;

		const {
			handleAnnotationDone,
			hasAnnotations,
			hasUndoneAnnotations,
			handleAnnotationUndo,
			handleAnnotationRedo,
		} = useAnnotation( {
			originalImageUrl,
		} );

		const { applyImageTransform } = useTransform();

		const agentConfigState = useAgentConfig( agentConfigFactory, modalOpenKey );
		// One balance for the chat and the sidebar's Regenerate buttons, which run their own turns.
		const credits = useAiCredits( {
			mode: config?.attachmentId ? ImageStudioMode.Edit : ImageStudioMode.Generate,
			authProvider: agentConfigState?.authProvider,
		} );

		const [ isPromptSent, setIsPromptSent ] = useState( false );
		const [ activeToolbarOption, setActiveToolbarOption ] = useState< ToolbarOption | null >(
			null
		);
		const [ isSaving, setIsSaving ] = useState( false );
		const getTraceIdForMessage = useAgentTraceIds( agentConfigState );
		const { handleFeedback, handleSubmitFeedbackText } = useImageStudioFeedback( {
			getTraceIdForMessage,
			authProvider: agentConfigState?.authProvider,
			sessionId: agentConfigState?.sessionId,
			displayImageUrl,
			mode: config?.attachmentId ? ImageStudioMode.Edit : ImageStudioMode.Generate,
		} );

		// Track the last modal key to detect when modal reopens
		const lastModalOpenKey = useRef< number | undefined >( undefined );
		// Track attachment ID to detect navigation
		const prevAttachmentIdRef = useRef< number | null >( null );
		// Track activeToolbarOption to detect user interaction (vs. programmatic changes)
		const prevActiveToolbarOptionRef = useRef< ToolbarOption | null >( activeToolbarOption );

		const handleChatSubmit = useCallback( async () => {
			if ( hasAnnotations ) {
				await handleAnnotationDone();
			}

			setIsPromptSent( true );
		}, [ hasAnnotations, handleAnnotationDone ] );

		// Sync store state to component state when modal opens or navigating between images
		useEffect( () => {
			const hasModalOpened = lastModalOpenKey.current !== modalOpenKey;
			const hasNavigated =
				prevAttachmentIdRef.current !== null && prevAttachmentIdRef.current !== attachmentId;

			// Sync on modal open or navigation
			if ( hasModalOpened || hasNavigated ) {
				const shouldBeOpen = isSidebarOpen;
				const isCurrentlyOpen = activeToolbarOption === ToolbarOption.AltText;

				if ( shouldBeOpen && ! isCurrentlyOpen ) {
					setActiveToolbarOption( ToolbarOption.AltText );
				} else if ( ! shouldBeOpen && isCurrentlyOpen ) {
					setActiveToolbarOption( null );
				} else if ( hasNavigated && activeToolbarOption === ToolbarOption.Crop ) {
					setActiveToolbarOption( null );
				}
			}

			// Update refs
			lastModalOpenKey.current = modalOpenKey;
			prevAttachmentIdRef.current = attachmentId;
		}, [ modalOpenKey, attachmentId, isSidebarOpen, activeToolbarOption ] );

		// Sync activeToolbarOption changes to store for persistence
		// Only sync when user actually changed the toolbar option (not programmatic changes during navigation)
		useEffect( () => {
			const hasToolbarOptionChanged = prevActiveToolbarOptionRef.current !== activeToolbarOption;

			if ( hasToolbarOptionChanged ) {
				const isImageInfoActiveSidebar = activeToolbarOption === ToolbarOption.AltText;
				if ( isImageInfoActiveSidebar !== isSidebarOpen ) {
					setIsSidebarOpen( isImageInfoActiveSidebar );
				}

				prevActiveToolbarOptionRef.current = activeToolbarOption;
			}
			// eslint-disable-next-line react-hooks/exhaustive-deps
		}, [ activeToolbarOption ] );

		// Wrapped save handler that shows a success notification
		const handleSave = useCallback( async () => {
			setIsSaving( true );
			try {
				await onSave();
				addNotice( __( 'Image saved to Media Library', __i18n_text_domain__ ), 'success' );
			} finally {
				setIsSaving( false );
			}
		}, [ onSave, addNotice ] );

		const memoizedConfig = useMemo( () => config, [ config ] );
		const isMediumUp = useMediaQuery( '(min-width: 768px)' );

		const imageAltText =
			config?.imageData?.alt ||
			config?.imageData?.title ||
			__( 'Image being edited', __i18n_text_domain__ );

		const imageUrl = useImageUrl( originalImageUrl );
		const finalDisplayUrl = displayImageUrl || imageUrl;
		const showProcessingOverlay = isAiProcessing && ! isTransforming;
		const isAiProcessed = ! isAnnotationSaving && ! isAiProcessing && !! displayImageUrl;

		const mode: ImageStudioMode = memoizedConfig?.attachmentId
			? ImageStudioMode.Edit
			: ImageStudioMode.Generate;

		const isCropMode =
			mode === ImageStudioMode.Edit &&
			activeToolbarOption === ToolbarOption.Crop &&
			!! finalDisplayUrl;

		// Enable save keyboard shortcut (Cmd+S / Ctrl+S)
		// Only enabled when: not processing, image has been edited by AI, crop preview not open
		const isSaveEnabled = ! isAiProcessing && hasUnsavedChanges && ! isCropMode;

		const handleSaveShortcut = useCallback( () => {
			handleSave();
		}, [ handleSave ] );

		useSaveShortcut( handleSaveShortcut, isSaveEnabled );
		useBeforeUnload();

		const {
			isConfirmDialogOpen,
			isExiting,
			setIsExiting,
			handleRequestClose,
			handleConfirmSave,
			handleConfirmDiscard,
			handleConfirmCancel,
		} = useUnsavedChangesConfirmation( {
			onSave,
			onDiscard,
			onExit,
		} );

		// Revert to original functionality
		const { deleteDraftsExcept } = useDraftCleanup();
		const { handleRevertToOriginal, canRevert } = useRevertToOriginal( {
			deleteDraftsExcept,
		} );

		// Delete permanently functionality
		const { handleDeletePermanently, canDeletePermanently } = useDeletePermanently( {
			onExit,
			setIsExiting,
		} );

		const modalClasses = cn(
			'image-studio-modal',
			{
				'image-studio-modal--generate': mode === ImageStudioMode.Generate,
				'image-studio-modal--edit': mode === ImageStudioMode.Edit,
			},
			className
		);

		const {
			isLoaded: isRenderedImageLoaded,
			handleLoad,
			handleError,
			imageRef,
			refCallback,
		} = useImageLoaded( finalDisplayUrl );

		const imageNode = finalDisplayUrl ? (
			<img
				ref={ refCallback }
				className="image-studio-image"
				src={ finalDisplayUrl }
				alt={ imageAltText }
				onLoad={ handleLoad }
				onError={ handleError }
			/>
		) : null;

		const annotationOverlay = isAnnotationMode ? (
			<AnnotationCanvas imageUrl={ finalDisplayUrl } imageElement={ imageRef.current } />
		) : null;

		const cropButtonRef = useRef< HTMLButtonElement >( null );

		const leaveCropMode = useCallback( () => {
			setActiveToolbarOption( null );
			cropButtonRef.current?.focus();
		}, [] );

		// Drop the crop preview first so the unsaved-changes prompt shows the image it would save.
		const handleCloseRequest = useCallback( () => {
			if ( isCropMode ) {
				setActiveToolbarOption( null );
			}
			handleRequestClose();
		}, [ isCropMode, handleRequestClose ] );

		// The cropper would hide the processing state of a chat request, and can't edit unsupported formats.
		useEffect( () => {
			if ( isCropMode && ( ( isAiProcessing && ! isTransforming ) || ! isTransformSupported ) ) {
				setActiveToolbarOption( null );
			}
		}, [ isCropMode, isAiProcessing, isTransforming, isTransformSupported ] );

		const handleCropLoadError = useCallback( () => {
			leaveCropMode();
			addNotice(
				__( 'Could not open the crop tool. Please try again.', __i18n_text_domain__ ),
				'error'
			);
		}, [ addNotice, leaveCropMode ] );

		const handleCropApply = useCallback(
			async ( modifiers: ImageEditModifier[] ) => {
				if ( await applyImageTransform( modifiers ) ) {
					const { activeElement } = document;
					const isFocusInCrop =
						activeElement === document.body || !! activeElement?.closest( '.image-studio-crop' );
					setActiveToolbarOption( null );
					if ( isFocusInCrop ) {
						cropButtonRef.current?.focus();
					}
				}
			},
			[ applyImageTransform ]
		);

		const cropOverlay = isCropMode ? (
			<LazyCropOverlay
				imageUrl={ finalDisplayUrl }
				disabled={ isAiProcessing || isSaving }
				onApply={ handleCropApply }
				onCancel={ leaveCropMode }
				onLoadError={ handleCropLoadError }
			/>
		) : null;

		// Show feedback buttons only for AI-generated/edited images — never for the
		// original attachment — and not while annotating (suggestions differ there).
		const isOriginalImage = attachmentId !== null && attachmentId === originalAttachmentId;
		const showFeedbackButtons =
			! isCurrentAttachmentAnnotated &&
			! isCurrentAttachmentTransformed &&
			!! isAiProcessed &&
			!! finalDisplayUrl &&
			! isOriginalImage;

		// Show actions menu only in Edit mode after AI has made changes.
		// canRevert already checks: originalAttachmentId exists, image changed, not processing
		const showImageActionsMenu = mode === ImageStudioMode.Edit && canRevert;

		const showCanvasControls =
			!! finalDisplayUrl && isRenderedImageLoaded && !! isAiProcessed && ! isCropMode;

		const canvasControls = showCanvasControls ? (
			<CanvasControls
				imageUrl={ finalDisplayUrl }
				attachmentId={ attachmentId }
				mode={ mode }
				showFeedbackButtons={ showFeedbackButtons }
				showImageActionsMenu={ showImageActionsMenu }
				onSave={ handleSave }
				onRevertToOriginal={ handleRevertToOriginal }
				onFeedback={ handleFeedback }
				onSubmitFeedbackText={ handleSubmitFeedbackText }
			/>
		) : null;

		return (
			<>
				<Modal
					bodyOpenClassName="is-image-studio-open"
					overlayClassName="image-studio-overlay"
					className={ modalClasses }
					__experimentalHideHeader
					onRequestClose={ handleCloseRequest }
					aria-label={ __( 'Image Studio', __i18n_text_domain__ ) }
				>
					<div className="image-studio-modal__content">
						<Header
							config={ config }
							mode={ mode }
							isSaveable={ isSaveEnabled }
							isSaving={ isSaving }
							onSave={ handleSave }
							setActiveToolbarOption={ setActiveToolbarOption }
							activeToolbarOption={ activeToolbarOption }
							onAnnotationUndo={ handleAnnotationUndo }
							onAnnotationRedo={ handleAnnotationRedo }
							isTransformSupported={ isTransformSupported }
							cropButtonRef={ cropButtonRef }
							// Any close from Header flows into the same confirmation logic
							onClose={ handleCloseRequest }
							hasPendingAnnotations={ hasAnnotations }
							hasUndoneAnnotations={ hasUndoneAnnotations }
							onClassicMediaEditorNavigation={ onClassicMediaEditorNavigation }
							onNavigatePrevious={ onNavigatePrevious }
							onNavigateNext={ onNavigateNext }
							hasPreviousImage={ hasPreviousImage }
							hasNextImage={ hasNextImage }
						/>

						{ mode === ImageStudioMode.Edit ? (
							<EditLayout
								isRenderedImageLoaded={ isRenderedImageLoaded }
								imageUrl={ finalDisplayUrl }
								image={ imageNode }
								isAiProcessing={ isAiProcessing }
								isTransforming={ isTransforming }
								isAnnotationSaving={ isAnnotationSaving }
								isAiProcessed={ isAiProcessed }
								overlay={ cropOverlay ?? annotationOverlay }
								showProcessingOverlay={ showProcessingOverlay }
								canvasControls={ canvasControls }
								attachmentId={ attachmentId }
								isCurrentAttachmentAnnotated={ isCurrentAttachmentAnnotated }
								isCurrentAttachmentTransformed={ isCurrentAttachmentTransformed }
								originalAttachmentId={ originalAttachmentId }
							/>
						) : (
							<GenerateLayout isAiProcessing={ isAiProcessing } isPromptSent={ isPromptSent } />
						) }

						<Footer
							chatComponent={
								agentConfigState ? (
									<ImageStudioAgentUI
										agentConfig={ agentConfigState }
										attachmentId={ attachmentId ?? undefined }
										modalOpenKey={ modalOpenKey }
										onChatSubmit={ handleChatSubmit }
										mode={ mode }
										credits={ credits }
										hideSuggestions={ isCropMode }
									/>
								) : (
									<div className="image-studio-agent-loading">
										{ __( 'Loading WordPress Agent…', __i18n_text_domain__ ) }
									</div>
								)
							}
						></Footer>
					</div>

					<div className="image-studio-modal__sidebar">
						<AnimatePresence>
							{ activeToolbarOption === ToolbarOption.AltText && mode === ImageStudioMode.Edit && (
								<motion.div
									initial={ { width: 0 } }
									animate={ {
										width: isMediumUp ? 300 : undefined,
									} }
									exit={ { width: 0 } }
									className="image-studio-modal__sidebar-inner"
								>
									<ImageStudioAltTextSidebar
										credits={ credits }
										onClose={ () => setActiveToolbarOption( null ) }
										onDeletePermanently={ handleDeletePermanently }
										canDeletePermanently={ canDeletePermanently }
									/>
								</motion.div>
							) }
						</AnimatePresence>
					</div>
					<div className="image-studio-modal__notices">
						<ImageStudioNotice />
					</div>
				</Modal>

				{ isExiting && (
					<div className="image-studio-exit-overlay">
						<LoadingSpinner aria-live="polite" role="status" />
					</div>
				) }

				{ isConfirmDialogOpen && (
					<ConfirmationDialog
						isOpen={ isConfirmDialogOpen }
						title={ __( 'Unsaved changes', __i18n_text_domain__ ) }
						actions={ [
							{
								text: __( 'Discard', __i18n_text_domain__ ),
								onClick: handleConfirmDiscard,
								variant: 'secondary',
								isDestructive: true,
							},
							{
								text: __( 'Save', __i18n_text_domain__ ),
								onClick: handleConfirmSave,
								variant: 'primary',
							},
						] }
						onClose={ handleConfirmCancel }
					>
						{ __( 'Do you want to save this image?', __i18n_text_domain__ ) }
					</ConfirmationDialog>
				) }
			</>
		);
	}
);

const ImageStudio = ( {
	image,
	onSave,
	onDiscard,
	onExit,
	onClassicMediaEditorNavigation,
	onNavigatePrevious,
	onNavigateNext,
	hasPreviousImage,
	hasNextImage,
	className,
	config,
	agentConfigFactory = defaultAgentConfigFactory,
}: ImageStudioProps ) => {
	const { setImageStudioOriginalImageUrl } = useDispatch( imageStudioStore ) as ImageStudioActions;

	const modalOpenKey = useMemo( () => Date.now(), [] );

	useEffect( () => {
		if ( typeof image === 'string' ) {
			setImageStudioOriginalImageUrl( image );
		} else if ( image instanceof File ) {
			setImageStudioOriginalImageUrl( image as any );
		}
	}, [ image, setImageStudioOriginalImageUrl ] );

	return (
		<ImageStudioContent
			onSave={ onSave }
			onDiscard={ onDiscard }
			onExit={ onExit }
			onClassicMediaEditorNavigation={ onClassicMediaEditorNavigation }
			onNavigatePrevious={ onNavigatePrevious }
			onNavigateNext={ onNavigateNext }
			hasPreviousImage={ hasPreviousImage }
			hasNextImage={ hasNextImage }
			className={ className }
			config={ config }
			modalOpenKey={ modalOpenKey }
			agentConfigFactory={ agentConfigFactory }
		/>
	);
};

export default ImageStudio;
