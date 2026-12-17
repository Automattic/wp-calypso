import { useTranslate } from 'i18n-calypso';
import { PreviewDomainField } from './preview-domain-field';
import { PreviewPicture } from './preview-picture';
import { SitePicture } from './site-picture';
import type { PreviewSite } from './use-preview-site';
import type { ReactNode } from 'react';

import './style.scss';

/**
 * The preview the buyer is about to keep, at the top of checkout, laid out like
 * the site in the launch dialog. Its address is where a domain is picked, so
 * the domain's terms (`children`) are here too.
 */
export function PreviewSiteCard( {
	site,
	domain,
	onRemoveDomain,
	children,
}: {
	site: PreviewSite;
	domain?: string;
	onRemoveDomain?: () => void;
	children?: ReactNode;
} ) {
	const translate = useTranslate();
	return (
		<section className="claim-preview-card" aria-labelledby="claim-preview-card-heading">
			<h2 id="claim-preview-card-heading" className="claim-preview-card__heading">
				{ translate( 'Keep your site' ) }
			</h2>
			<div className="claim-preview-card__site">
				<div className="claim-preview-card__picture">
					{ site.screenshotUrl ? (
						<SitePicture screenshotUrl={ site.screenshotUrl } title={ site.title } />
					) : (
						<PreviewPicture blogId={ site.blogId } title={ site.title } />
					) }
				</div>
				<p className="claim-preview-card__title">{ site.title }</p>
				<div className="claim-preview-card__domain">
					<PreviewDomainField
						address={ domain ?? site.address }
						domain={ domain }
						siteTitle={ site.title }
						onRemove={ onRemoveDomain }
					/>
					{ children }
				</div>
			</div>
		</section>
	);
}
