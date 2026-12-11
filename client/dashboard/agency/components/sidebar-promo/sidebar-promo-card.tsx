import {
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { Badge } from '@wordpress/ui';
import clsx from 'clsx';
import { useRef } from 'react';
import { Text } from '../../../components/text';
import { useRecordViewWhenVisible } from '../../lib/use-record-view-once';
import NewTabLabel from '../new-tab-label';
import type { ReactNode } from 'react';

import './style.scss';

const noop = () => {};

export type SidebarPromoTone = 'light' | 'dark';

export interface SidebarPromoCardProps {
	/** Stable per promo; the view is recorded once per page load for each. */
	id: string;
	/** Themes the card through its `--a4a-sidebar-promo-*` custom properties. */
	className?: string;
	/** The sidebar behind the card, so a promo can adjust colors that would vanish on it. */
	tone?: SidebarPromoTone;
	/** Shown in a 32px tile, sized to hold a 20px icon. Without one, no tile is rendered. */
	icon?: ReactNode;
	/** Full-width artwork above the text. Gives the card a gray surface of its own. */
	media?: ReactNode;
	title: string;
	/** A short label beside the title, such as "New". */
	badge?: string;
	description: string;
	/** The whole card links here; a full URL opens in a new tab, a path in the same one. */
	cta: {
		label: string;
		href: string;
	};
	/** Called the first time the card is on screen in the page load. */
	onView?: () => void;
	onClick?: () => void;
}

/**
 * A compact promo card for the bottom of the agency sidebar, in both the
 * dashboard and a8c-for-agencies. `SidebarPromo` picks which one shows.
 */
export default function SidebarPromoCard( {
	id,
	className,
	tone = 'light',
	icon,
	media,
	title,
	badge,
	description,
	cta,
	onView,
	onClick,
}: SidebarPromoCardProps ) {
	const ref = useRef< HTMLAnchorElement >( null );
	useRecordViewWhenVisible( `sidebar-promo:${ id }`, ref, onView ?? noop );
	const isExternal = /^https?:\/\//.test( cta.href );
	const label = <span className="a4a-sidebar-promo-card__link-label">{ cta.label }</span>;

	return (
		<a
			ref={ ref }
			className={ clsx( 'a4a-sidebar-promo-card', className, {
				'is-tone-dark': tone === 'dark',
				'is-card': !! media,
			} ) }
			href={ cta.href }
			{ ...( isExternal && { target: '_blank', rel: 'noreferrer' } ) }
			onClick={ onClick }
		>
			{ media && <span className="a4a-sidebar-promo-card__media">{ media }</span> }
			<HStack as="span" spacing={ 3 } alignment="topLeft">
				{ icon && <span className="a4a-sidebar-promo-card__icon">{ icon }</span> }
				<VStack as="span" spacing={ 1 }>
					<HStack as="span" spacing={ 2 } justify="flex-start">
						<Text color="inherit" size={ 13 } weight={ 500 } lineHeight="20px">
							{ title }
						</Text>
						{ badge && (
							<Badge intent="stable" className="a4a-sidebar-promo-card__badge">
								{ badge }
							</Badge>
						) }
					</HStack>
					<Text
						variant="muted"
						size={ 12 }
						lineHeight="16px"
						className="a4a-sidebar-promo-card__description"
					>
						{ description }
					</Text>
					<Text color="inherit" size={ 12 } weight={ 500 } lineHeight="16px">
						{ isExternal ? <NewTabLabel justify="flex-start">{ label }</NewTabLabel> : label }
					</Text>
				</VStack>
			</HStack>
		</a>
	);
}
