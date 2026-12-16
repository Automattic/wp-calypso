import { Button, Modal, Spinner, __experimentalHStack as HStack } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { desktop, external, mobile, tablet } from '@wordpress/icons';
import clsx from 'clsx';
import { useState } from 'react';

import './style.scss';

type Device = 'desktop' | 'tablet' | 'phone';

function getDevices(): { device: Device; label: string; icon: JSX.Element }[] {
	return [
		{ device: 'desktop', label: __( 'Desktop' ), icon: desktop },
		{ device: 'tablet', label: __( 'Tablet' ), icon: tablet },
		{ device: 'phone', label: __( 'Phone' ), icon: mobile },
	];
}

type StarterPreviewModalProps = {
	previewUrl: string;
	title: string;
	onClose: () => void;
};

/**
 * The starter's preview site in a frame that fills most of the screen, at a desktop, tablet or
 * phone width. Forms in the frame can't submit, so visitors don't send entries to the preview site.
 */
export function StarterPreviewModal( { previewUrl, title, onClose }: StarterPreviewModalProps ) {
	const [ device, setDevice ] = useState< Device >( 'desktop' );
	const [ isLoading, setIsLoading ] = useState( true );

	return (
		<Modal
			className="site-starter-preview-modal"
			isFullScreen
			title={ title }
			onRequestClose={ onClose }
			headerActions={
				<HStack spacing={ 4 } expanded={ false }>
					<HStack
						className="site-starter-preview-modal__devices"
						spacing={ 1 }
						expanded={ false }
						role="group"
						aria-label={ __( 'Preview size' ) }
					>
						{ getDevices().map( ( { device: value, label, icon } ) => (
							<Button
								__next40pxDefaultSize
								key={ value }
								size="compact"
								icon={ icon }
								label={ label }
								isPressed={ device === value }
								onClick={ () => setDevice( value ) }
							/>
						) ) }
					</HStack>
					<Button
						__next40pxDefaultSize
						size="compact"
						icon={ external }
						label={ __( 'Open in a new tab' ) }
						href={ previewUrl }
						target="_blank"
						rel="noopener noreferrer"
					/>
				</HStack>
			}
		>
			<div className="site-starter-preview-modal__stage">
				<div className={ clsx( 'site-starter-preview-modal__frame', `is-${ device }` ) }>
					{ isLoading && <Spinner className="site-starter-preview-modal__spinner" /> }
					<iframe
						src={ previewUrl }
						title={ sprintf(
							/* translators: %s is the starter's name. */
							__( 'Preview of %s' ),
							title
						) }
						sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
						onLoad={ () => setIsLoading( false ) }
					/>
				</div>
			</div>
		</Modal>
	);
}
