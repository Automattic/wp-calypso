import { Button } from '@wordpress/components';
import { Icon, arrowRight, close } from '@wordpress/icons';
import { useI18n } from '@wordpress/react-i18n';
import type { ReactNode } from 'react';
import './style.scss';

interface PromoBannerProps {
	children: ReactNode;
	onClick: () => void;
	onDismiss?: () => void;
}

/**
 * A full-width announcement bar, matching the one on WordPress.com's marketing pages.
 */
export default function PromoBanner( { children, onClick, onDismiss }: PromoBannerProps ) {
	const { __ } = useI18n();
	return (
		<div className="promo-banner">
			<button type="button" className="promo-banner__action" onClick={ onClick }>
				{ children }
				<Icon icon={ arrowRight } size={ 16 } className="promo-banner__arrow" />
			</button>
			{ onDismiss && (
				<Button
					className="promo-banner__dismiss"
					icon={ close }
					label={ __( 'Dismiss' ) }
					onClick={ onDismiss }
				/>
			) }
		</div>
	);
}
