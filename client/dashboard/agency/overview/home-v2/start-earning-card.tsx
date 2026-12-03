import { __ } from '@wordpress/i18n';
import { Card } from '../../../components/card';
import RouterLinkButton from '../../../components/router-link-button';
import { Text } from '../../../components/text';
import { MoneyRow } from './money-card';

/**
 * Approved, nothing earned yet: what the agency can make, with the rates up front. Rates are the
 * program's published ones (automattic.com/for-agencies/program-incentives).
 */
export default function StartEarningCard( {
	referralsHref,
	marketplaceHref,
	canRefer = true,
	canBuy = true,
	onItemClick,
}: {
	referralsHref: string;
	marketplaceHref: string;
	canRefer?: boolean;
	canBuy?: boolean;
	onItemClick?: ( id: string ) => void;
} ) {
	return (
		<Card className="a4a-home-earn">
			<div className="a4a-home-earn__body">
				<div>
					<Text as="h3" size={ 15 } lineHeight="20px" weight={ 500 }>
						{ __( 'Start earning' ) }
					</Text>
					<Text as="p" size={ 13 } lineHeight="20px">
						{ __( 'Refer your clients, and we pay you every quarter.' ) }
					</Text>
				</div>
				<ul className="a4a-home-money__rows">
					{ canRefer && (
						<>
							<MoneyRow
								lead={ __( '50%' ) }
								label={ __( 'Jetpack and Woo' ) }
								detail={ __( 'Recurring commission' ) }
								to={ referralsHref }
								onClick={ () => onItemClick?.( 'earn-products' ) }
							/>
							<MoneyRow
								lead={ __( '20%' ) }
								label={ __( 'Hosting' ) }
								detail={ __( 'Renewals included' ) }
								to={ referralsHref }
								onClick={ () => onItemClick?.( 'earn-hosting' ) }
							/>
						</>
					) }
					{ canBuy && (
						<MoneyRow
							lead={ __( '60+' ) }
							label={ __( 'Products' ) }
							detail={ __( 'At agency prices' ) }
							to={ marketplaceHref }
							onClick={ () => onItemClick?.( 'earn-marketplace' ) }
						/>
					) }
				</ul>
				{ canRefer && (
					<div className="a4a-home-earn__action">
						<RouterLinkButton
							to={ referralsHref }
							variant="primary"
							onClick={ () => onItemClick?.( 'first-referral' ) }
						>
							{ __( 'Refer a client' ) }
						</RouterLinkButton>
					</div>
				) }
			</div>
		</Card>
	);
}
