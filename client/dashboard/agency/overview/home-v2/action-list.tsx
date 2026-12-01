import { Button, Icon } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { Fragment } from 'react';
import { ButtonStack } from '../../../components/button-stack';
import { Card, CardBody, CardDivider, CardHeader } from '../../../components/card';
import { IconListItem } from '../../../components/icon-list/icon-list-item';
import { SectionHeader } from '../../../components/section-header';
import NewTabLabel from '../../components/new-tab-label';
import OverviewLinkButton from '../overview-link-button';
import type { ReactNode } from 'react';

export interface ActionItem {
	id: string;
	icon: JSX.Element;
	title: ReactNode;
	description: string;
	actionLabel: string;
	/** A link, or a callback for in-app actions such as booking a call. */
	href?: string;
	onClick?: () => void;
	isExternal?: boolean;
	isPrimary?: boolean;
	isBusy?: boolean;
}

/**
 * A titled card of action rows, each with an icon, a line of context, and one button.
 * Rows look the same as the Growth card's, so Home reads as one list style throughout.
 */
export default function ActionList( {
	title,
	items,
	shouldUseRouterLink,
	onItemClick,
}: {
	title: string;
	items: ActionItem[];
	shouldUseRouterLink?: boolean;
	onItemClick?: ( id: string ) => void;
} ) {
	const isSmallViewport = useViewportMatch( 'medium', '<' );

	if ( ! items.length ) {
		return null;
	}

	return (
		<Card>
			<CardHeader>
				<SectionHeader level={ 3 } title={ title } />
			</CardHeader>
			{ items.map( ( item, index ) => {
				const variant = item.isPrimary ? 'primary' : 'secondary';
				const handleClick = () => {
					onItemClick?.( item.id );
					item.onClick?.();
				};
				let button;
				if ( ! item.href ) {
					button = (
						<Button
							size="compact"
							variant={ variant }
							isBusy={ item.isBusy }
							onClick={ handleClick }
						>
							{ item.actionLabel }
						</Button>
					);
				} else if ( item.isExternal ) {
					button = (
						<Button
							size="compact"
							variant={ variant }
							href={ item.href }
							target="_blank"
							rel="noreferrer"
							onClick={ handleClick }
						>
							<NewTabLabel>{ item.actionLabel }</NewTabLabel>
						</Button>
					);
				} else {
					button = (
						<OverviewLinkButton
							size="compact"
							variant={ variant }
							href={ item.href }
							shouldUseRouterLink={ shouldUseRouterLink }
							onClick={ handleClick }
						>
							{ item.actionLabel }
						</OverviewLinkButton>
					);
				}

				return (
					<Fragment key={ item.id }>
						{ index > 0 && <CardDivider style={ { borderColor: 'var(--color-gray-100)' } } /> }
						<CardBody>
							<IconListItem
								title={ item.title }
								description={ item.description }
								decoration={
									! isSmallViewport && (
										<div aria-hidden="true" className="a4a-home-action-icon">
											<Icon icon={ item.icon } size={ 28 } />
										</div>
									)
								}
								layout={ isSmallViewport ? 'stacked' : 'inline' }
								suffix={
									<ButtonStack
										justify={ isSmallViewport ? 'flex-start' : 'flex-end' }
										expanded={ isSmallViewport }
										className={
											isSmallViewport
												? 'a4a-home-action-button'
												: 'a4a-home-action-button a4a-home-action-button--inline'
										}
										as="span"
									>
										{ button }
									</ButtonStack>
								}
							/>
						</CardBody>
					</Fragment>
				);
			} ) }
		</Card>
	);
}
