import { useWindowDimensions } from '@automattic/viewport';
import { Button, Modal, Spinner } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { arrowLeft, external } from '@wordpress/icons';
import { useState, type ReactNode } from 'react';
import { StarterActions } from 'calypso/site-starters/components/starter-actions';
import { PREVIEW_SANDBOX } from 'calypso/site-starters/components/starter-preview';
import {
	PreviewDeviceToggle,
	StarterPreviewDock,
	type PreviewDevice,
} from 'calypso/site-starters/components/starter-preview-dock';
import { StarterPrompt } from 'calypso/site-starters/components/starter-prompt';
import type { SiteStarterQuestion } from '@automattic/api-core';

import './style.scss';

type StarterPreviewModalProps = {
	title: string;
	src: string;
	previewUrl: string;
	device: PreviewDevice;
	onDeviceChange: ( device: PreviewDevice ) => void;
	onClose: () => void;
	onCustomize?: () => void;
} & (
	| { slug: string; questions: SiteStarterQuestion[]; actions?: never }
	| {
			/** In place of Build with AI and the start button, e.g. on a theme page. */
			actions: ReactNode;
			slug?: never;
			questions?: never;
	  }
);

/**
 * The preview site filling the window, to browse like the real thing. A small bar in the corner goes
 * back, hands the prompt to your AI, or starts.
 */
export function StarterPreviewModal( {
	slug,
	title,
	src,
	previewUrl,
	questions,
	device,
	onDeviceChange,
	onClose,
	onCustomize,
	actions,
}: StarterPreviewModalProps ) {
	const { width } = useWindowDimensions();
	const [ isLoading, setIsLoading ] = useState( true );
	// On a narrow screen a full-width iframe would still render the mobile layout.
	const minWidth = device === 'tablet' ? 768 : 1024;
	const scale = device !== 'mobile' && width > 0 ? Math.min( 1, width / minWidth ) : 1;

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
					onLoad={ () => setIsLoading( false ) }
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
						<Button
							__next40pxDefaultSize
							size="compact"
							icon={ external }
							iconSize={ 18 }
							label={ __( 'Open in a new tab' ) }
							showTooltip
							href={ previewUrl }
							target="_blank"
							rel="noopener noreferrer"
						/>
					</div>
					{ actions ??
						( slug !== undefined && questions && (
							<>
								<StarterPrompt
									className="site-starter-preview-modal__ask"
									slug={ slug }
									questions={ questions }
								/>
								<StarterActions
									className="site-starter-preview-modal__start"
									slug={ slug }
									onCustomize={ onCustomize }
								/>
							</>
						) ) }
				</div>
			</StarterPreviewDock>
		</Modal>
	);
}
