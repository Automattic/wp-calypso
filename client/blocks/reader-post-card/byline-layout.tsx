import { Children, Fragment, type ReactNode, type Ref } from 'react';

interface BylineLayoutProps {
	icon: ReactNode;
	site: ReactNode;
	children: ReactNode;
	options?: ReactNode;
	secondaryRef?: Ref< HTMLSpanElement >;
}

export function BylineLayout( { icon, site, children, options, secondaryRef }: BylineLayoutProps ) {
	const items = Children.toArray( children );
	return (
		<div className="reader-post-card__byline ignore-click">
			{ icon }
			<div className="reader-post-card__byline-details">
				{ site && <div className="reader-post-card__byline-site">{ site }</div> }
				{ items.length > 0 && (
					<div className="reader-post-card__author-and-timestamp">
						<span className="reader-post-card__byline-secondary" ref={ secondaryRef }>
							{ items.map( ( item, index ) => (
								<Fragment key={ index }>
									{ index > 0 && (
										<span className="reader-post-card__byline-secondary-bullet-wrapper">
											<span className="reader-post-card__byline-secondary-bullet">·</span>
										</span>
									) }
									{ item }
								</Fragment>
							) ) }
						</span>
					</div>
				) }
			</div>
			{ options }
		</div>
	);
}
