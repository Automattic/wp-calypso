import { WordPressWordmark } from '@automattic/components';
import { Button } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import { useEffect, useRef } from 'react';
import { SitePicture } from './site-picture';

import './style.scss';

export interface LiveSite {
	title: string;
	/** Where anyone can visit it. */
	address: string;
	url?: string;
	screenshotUrl?: string;
	/** False while WordPress.com is still opening it to visitors. */
	isLive: boolean;
	/** A domain bought for it that isn't its address yet. */
	comingDomain?: string;
	manageUrl?: string;
	planName?: string;
	email?: string;
}

/** The end of the claim flow: the site, kept and open to everyone. */
export function SiteLive( {
	title,
	address,
	url,
	screenshotUrl,
	isLive,
	comingDomain,
	manageUrl,
	planName,
	email,
}: LiveSite ) {
	const translate = useTranslate();
	const headingRef = useRef< HTMLHeadingElement >( null );
	useEffect( () => headingRef.current?.focus(), [] );

	return (
		<main className="claim-preview-live">
			<header className="claim-preview-live__bar">
				<WordPressWordmark color="currentColor" size={ { width: 152, height: 24 } } />
			</header>
			<div className="claim-preview-live__content">
				<div role="status">
					<h1 className="claim-preview-live__heading" ref={ headingRef } tabIndex={ -1 }>
						{ isLive ? translate( 'Your site is live' ) : translate( 'Your site is going live' ) }
					</h1>
					<p className="claim-preview-live__intro">
						{ isLive
							? translate( 'Anyone can now visit %(title)s at {{strong}}%(address)s{{/strong}}.', {
									args: { title, address },
									components: { strong: <strong /> },
								} )
							: translate( 'It’s yours, and we’re opening it to visitors now.' ) }
						{ comingDomain && (
							<>
								{ ' ' }
								{ translate( '{{strong}}%(domain)s{{/strong}} will be its address soon.', {
									args: { domain: comingDomain },
									components: { strong: <strong /> },
								} ) }
							</>
						) }
					</p>
				</div>
				<div className="claim-preview-live__actions">
					<Button
						__next40pxDefaultSize
						variant="primary"
						href={ isLive ? url : undefined }
						disabled={ ! isLive }
						isBusy={ ! isLive }
						target="_blank"
						rel="noreferrer"
					>
						{ translate( 'Visit your site' ) }
					</Button>
					{ manageUrl && (
						<Button __next40pxDefaultSize variant="secondary" href={ manageUrl }>
							{ translate( 'Manage your site' ) }
						</Button>
					) }
				</div>
				<div className="claim-preview-live__screenshot">
					<SitePicture
						url={ isLive ? url : undefined }
						screenshotUrl={ screenshotUrl }
						title={ title }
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
