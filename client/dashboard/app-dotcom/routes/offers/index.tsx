import { __experimentalVStack as VStack } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { useState } from 'react';
import { PageHeader } from '../../../components/page-header';
import PageLayout from '../../../components/page-layout';
import { OfferCard } from '../../../offers/components/offer-card';
import { getCategoryLabels, getOffers } from '../../../offers/data';
import { useExpiredSite } from '../../../offers/hooks/use-offer-status';
import { useOffersPrototype } from '../../../offers/store';
import type { OfferCategory } from '../../../offers/types';

import './style.scss';

/** Surface B. Every offer, discount and promotion in one place, with the featured one on top. */
function Offers() {
	const { featuredOfferId } = useOffersPrototype();
	const [ filter, setFilter ] = useState< OfferCategory | 'all' >( 'all' );
	const expiredSite = useExpiredSite();
	const labels = getCategoryLabels();
	const filters: { value: OfferCategory | 'all'; label: string }[] = [
		{ value: 'all', label: __( 'All' ) },
		{ value: 'limited-time', label: labels[ 'limited-time' ] },
		{ value: 'discount', label: labels.discount },
		{ value: 'promotion', label: labels.promotion },
	];
	const offers = getOffers().filter( ( offer ) => filter === 'all' || offer.category === filter );

	return (
		<PageLayout
			header={
				<PageHeader
					title={ __( 'Offers' ) }
					description={ __( 'Every discount and promotion available to you, in one place.' ) }
				/>
			}
		>
			<VStack spacing={ 6 }>
				<div className="dashboard-offers__bar">
					<div
						className="dashboard-offers__filters"
						role="group"
						aria-label={ __( 'Filter offers' ) }
					>
						{ filters.map( ( { value, label } ) => (
							<button
								key={ value }
								type="button"
								className="dashboard-offers__filter"
								aria-pressed={ filter === value }
								onClick={ () => setFilter( value ) }
							>
								{ label }
							</button>
						) ) }
					</div>
				</div>
				<div className="dashboard-offers__grid">
					{ offers.map( ( offer ) => (
						<OfferCard
							key={ offer.id }
							offerId={ offer.id }
							isFeatured={ offer.id === featuredOfferId }
							site={ offer.creative === 'renew' ? expiredSite : undefined }
						/>
					) ) }
				</div>
			</VStack>
		</PageLayout>
	);
}

export default Offers;
