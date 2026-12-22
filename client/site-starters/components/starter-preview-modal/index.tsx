import { useWindowDimensions } from '@automattic/viewport';
import { Button, Modal, Notice, Spinner } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { arrowLeft } from '@wordpress/icons';
import { useState } from 'react';
import { StarterActions } from 'calypso/site-starters/components/starter-actions';
import { PREVIEW_SANDBOX } from 'calypso/site-starters/components/starter-preview';
import {
	PreviewDeviceToggle,
	StarterPreviewDock,
	type PreviewDevice,
} from 'calypso/site-starters/components/starter-preview-dock';
import {
	StarterPrompt,
	type StarterPromptSource,
} from 'calypso/site-starters/components/starter-prompt';

import './style.scss';

type StarterPreviewModalProps = {
	slug: string;
	title: string;
	src: string;
	promptSource: StarterPromptSource;
	answers: string[];
	device: PreviewDevice;
	onDeviceChange: ( device: PreviewDevice ) => void;
	onClose: () => void;
	onCustomize?: () => void;
	/**
	 * A store's address to open in its own tab. Browsers keep the store's cart cookies out of a
	 * frame on another site, so once the visitor browses the store, the preview points there.
	 */
	storeUrl?: string;
};

/**
 * The preview site filling the window, to browse like the real thing. A small bar in the corner goes
 * back, hands the prompt to your AI, or starts.
 */
export function StarterPreviewModal( {
	slug,
	title,
	src,
	promptSource,
	answers,
	device,
	onDeviceChange,
	onClose,
	onCustomize,
	storeUrl,
}: StarterPreviewModalProps ) {
	const { width } = useWindowDimensions();
	const [ isLoading, setIsLoading ] = useState( true );
	// Adding to the cart or opening it loads another page in the frame.
	const [ hasBrowsed, setHasBrowsed ] = useState( false );
	const [ isStoreNoticeDismissed, setIsStoreNoticeDismissed ] = useState( false );
	// On a narrow screen a full-width iframe would still render the mobile layout.
	const minWidth = 1024;
	const scale = device === 'desktop' && width > 0 ? Math.min( 1, width / minWidth ) : 1;

	// Modal traps focus, returns it on close, closes on Escape (unless a dropdown inside took it) and
	// stops the page behind from scrolling.
	return (
		<Modal
			className="site-starter-preview-modal"
			overlayClassName="site-starter-preview-modal__overlay"
			__experimentalHideHeader
			isFullScreen
			shouldCloseOnClickOutside={ false }
			contentLabel={ sprintf(
				/* translators: %s is the starter's name, e.g. "Design studio". */
				__( 'Full preview of %s' ),
				title
			) }
			onRequestClose={ onClose }
		>
			<div className="site-starter-preview-modal__viewport" data-device={ device }>
				{ isLoading && <Spinner className="site-starter-preview-modal__spinner" /> }
				<iframe
					sandbox={ PREVIEW_SANDBOX }
					onLoad={ () => {
						if ( isLoading ) {
							setIsLoading( false );
						} else {
							setHasBrowsed( true );
						}
					} }
					className="site-starter-preview-modal__frame"
					style={
						scale < 1
							? { width: minWidth, height: `${ 100 / scale }%`, transform: `scale(${ scale })` }
							: undefined
					}
					src={ src }
					title={ sprintf(
						/* translators: %s is the starter's name, e.g. "Design studio". */
						__( 'Preview of %s' ),
						title
					) }
				/>
			</div>

			{ storeUrl && hasBrowsed && ! isStoreNoticeDismissed && (
				<Notice
					className="site-starter-preview-modal__store-notice"
					status="info"
					onRemove={ () => setIsStoreNoticeDismissed( true ) }
					actions={ [
						{
							label: __( 'Open in a new tab' ),
							onClick: () => window.open( storeUrl, '_blank', 'noopener,noreferrer' ),
						},
					] }
				>
					{ __(
						'The cart isn’t available in this preview yet. To try it, open the store in a new tab.'
					) }
				</Notice>
			) }

			<StarterPreviewDock className="site-starter-preview-modal__dock">
				<div className="site-starter-preview-modal__bar">
					<Button
						__next40pxDefaultSize
						icon={ arrowLeft }
						label={ sprintf(
							/* translators: %s is the starter's name, e.g. "Design studio". */
							__( 'Back to %s' ),
							title
						) }
						showTooltip
						onClick={ onClose }
					/>
					<div className="site-starter-preview-modal__tools">
						<PreviewDeviceToggle device={ device } onChange={ onDeviceChange } />
					</div>
					<StarterPrompt className="site-starter-preview-modal__ask" { ...promptSource } />
					<StarterActions
						className="site-starter-preview-modal__start"
						slug={ slug }
						source="full_preview"
						answers={ answers }
						onCustomize={ onCustomize }
					/>
				</div>
			</StarterPreviewDock>
		</Modal>
	);
}
