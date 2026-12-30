import { CompactCard } from '@automattic/components';
import clsx from 'clsx';

const SiteToolsLink = ( { description, href, isWarning, onClick, title } ) => {
	const titleClasses = clsx( 'site-tools__section-title', {
		'is-warning': isWarning,
	} );

	return (
		<CompactCard href={ href } onClick={ onClick } className="site-tools__link">
			<div className="site-tools__content">
				<p className={ titleClasses }>{ title }</p>
				<p className="site-tools__section-desc">{ description }</p>
			</div>
		</CompactCard>
	);
};

export default SiteToolsLink;
