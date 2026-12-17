import { WordPressWordmark } from '@automattic/components';
import { Button } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import { useEffect, useRef } from 'react';
import type { PreviewSite } from './preview-sites-stub';

import './style.scss';

export interface LiveSitePurchase {
	planName?: string;
	/** A domain bought along with the plan. */
	domain?: string;
	email?: string;
}

/** PROTOTYPE: the end of the claim flow, in place of the pending and thank-you pages. */
export function SiteLive( {
	site,
	purchase: { planName, domain, email },
}: {
	site: PreviewSite;
	purchase: LiveSitePurchase;
} ) {
	const translate = useTranslate();
	const headingRef = useRef< HTMLHeadingElement >( null );
	useEffect( () => headingRef.current?.focus(), [] );

	return (
		<main className="claim-preview-live">
			<header className="claim-preview-live__bar">
				<WordPressWordmark color="currentColor" size={ { width: 152, height: 24 } } />
			</header>
			<div className="claim-preview-live__content">
				<h1 className="claim-preview-live__heading" ref={ headingRef } tabIndex={ -1 }>
					{ translate( 'Your site is live' ) }
				</h1>
				<p className="claim-preview-live__intro">
					{ translate( 'Anyone can now visit %(title)s at {{strong}}%(address)s{{/strong}}.', {
						args: { title: site.title, address: domain ?? site.address },
						components: { strong: <strong /> },
					} ) }
				</p>
				<Button
					__next40pxDefaultSize
					variant="primary"
					className="claim-preview-live__visit"
					href={ site.previewUrl }
					target="_blank"
					rel="noreferrer"
				>
					{ translate( 'Visit your site' ) }
				</Button>
				<div className="claim-preview-live__screenshot">
					<img
						src={ site.screenshotUrl }
						alt={ translate( 'The home page of %(title)s', {
							args: { title: site.title },
							textOnly: true,
						} ) }
					/>
				</div>
				{ planName && (
					<p className="claim-preview-live__receipt">
						{ email
							? translate( '%(planName)s plan. Your receipt is on its way to %(email)s.', {
									args: { planName, email },
								} )
							: translate( '%(planName)s plan', { args: { planName } } ) }
					</p>
				) }
			</div>
		</main>
	);
}
