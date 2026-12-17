import { useTranslate } from 'i18n-calypso';
import { PreviewDomainField } from './preview-domain-field';
import { PreviewPicture } from './preview-picture';
import { SitePicture } from './site-picture';
import type { PreviewSite } from './use-preview-site';
import type { ReactNode } from 'react';

import './style.scss';

/**
 * The preview the buyer is about to keep, at the top of checkout, in a plain
 * browser window. Its address bar is where a domain is picked, so the domain's
 * terms (`children`) are under the window.
 */
export function PreviewSiteCard( {
	site,
	domain,
	hasFreeFirstYear = false,
	children,
}: {
	site: PreviewSite;
	domain?: string;
	/** The plan gives a domain its first year free, and the address bar says so until one is picked. */
	hasFreeFirstYear?: boolean;
	children?: ReactNode;
} ) {
	const translate = useTranslate();
	const hasOffer = hasFreeFirstYear && ! domain;
	return (
		<section className="claim-preview-card" aria-labelledby="claim-preview-card-heading">
			<h2 id="claim-preview-card-heading" className="claim-preview-card__heading">
				{ translate( 'Keep your site' ) }
			</h2>
			<div className="claim-preview-browser">
				<div className="claim-preview-browser__bar">
					<div className="claim-preview-browser__controls">
						<span className="claim-preview-browser__dots" aria-hidden>
							<span />
							<span />
							<span />
						</span>
						<PreviewDomainField
							address={ domain ?? site.address }
							domain={ domain }
							siteTitle={ site.title }
							offer={ hasOffer ? String( translate( 'First year free' ) ) : undefined }
						/>
					</div>
					{ hasOffer && (
						<p className="claim-preview-browser__offer">
							{ translate( 'Pick your own domain. First year is free.' ) }
						</p>
					) }
				</div>
				{ site.screenshotUrl ? (
					<SitePicture screenshotUrl={ site.screenshotUrl } title={ site.title } />
				) : (
					<PreviewPicture blogId={ site.blogId } title={ site.title } />
				) }
			</div>
			{ children }
		</section>
	);
}
