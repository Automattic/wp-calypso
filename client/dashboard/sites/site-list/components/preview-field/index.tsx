import { useResizeObserver } from '@wordpress/compose';
import SiteIcon from '../../../../components/site-icon';
import { useSiteIsPreview } from '../../../../hooks/use-site-is-preview';
import SitePreview from '../../../components/site-preview';
import type { Site } from '@automattic/api-core';

export function Preview( { site }: { site: Site } ) {
	const [ resizeListener, { width } ] = useResizeObserver();
	const { isLoading: isLoadingPreview, shareUrl } = useSiteIsPreview( site );
	const { is_deleted, is_private } = site;
	const url = shareUrl ?? site.URL;
	// If the site is a private A8C site, X-Frame-Options is set to same
	// origin.
	const iframeDisabled = is_deleted || ( site.is_a8c && is_private );
	return (
		<div
			style={ {
				display: 'block',
				height: '100%',
				width: '100%',
				borderRadius: 'inherit',
				overflow: 'hidden',
			} }
		>
			{ resizeListener }
			{ iframeDisabled && (
				<div
					style={ {
						fontSize: '24px',
						display: 'flex',
						alignItems: 'center',
						justifyContent: 'center',
						height: '100%',
					} }
				>
					<SiteIcon site={ site } />
				</div>
			) }
			{ width && ! iframeDisabled && ! isLoadingPreview && (
				<SitePreview url={ url } scale={ width / 1200 } height={ 1200 } />
			) }
		</div>
	);
}
