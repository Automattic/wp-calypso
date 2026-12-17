import { useTranslate } from 'i18n-calypso';
import { PreviewDomainField } from './preview-domain-field';
import type { PreviewSite } from './preview-sites-stub';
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
	children,
}: {
	site: PreviewSite;
	domain?: string;
	children?: ReactNode;
} ) {
	const translate = useTranslate();
	return (
		<section className="claim-preview-card" aria-labelledby="claim-preview-card-heading">
			<h2 id="claim-preview-card-heading" className="claim-preview-card__heading">
				{ translate( 'Keep your site' ) }
			</h2>
			<div className="claim-preview-card__site">
				<img className="claim-preview-card__screenshot" src={ site.screenshotUrl } alt="" />
				<p className="claim-preview-card__title">{ site.title }</p>
				<div className="claim-preview-card__domain">
					<PreviewDomainField
						address={ domain ?? site.address }
						domain={ domain }
						siteTitle={ site.title }
					/>
					{ children }
				</div>
			</div>
		</section>
	);
}
